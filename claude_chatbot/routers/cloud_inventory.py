"""GCP cloud-resource inventory endpoint.

Extracted verbatim from ``main.py`` during the architecture overhaul.
Self-contained: resolves the per-project service account from the uploads
directory and talks to Google Cloud Asset Inventory / Billing (plus a
per-service API fallback).  No dependency on ``db`` or the Diana ``agent``.
"""

from __future__ import annotations

import json
from datetime import datetime

from fastapi import APIRouter, HTTPException

from logging_config import get_logger

logger = get_logger(__name__)

router = APIRouter(tags=["cloud-inventory"])


@router.get("/api/projects/{project_id}/cloud-services")
async def get_cloud_services(project_id: int):
    """
    Ultimate GCP Fetcher - Uses Cloud Asset Inventory to detect ALL resources automatically
    Combined with Cloud Billing API for billing info
    """
    import glob
    import os
    from collections import defaultdict

    from google.cloud import asset_v1
    from google.cloud.billing_v1 import CloudBillingClient
    from google.oauth2 import service_account

    try:
        # Find the service account file
        sa_pattern = f"/app/uploads/service_accounts/sa_{project_id}_*.json"
        sa_files = glob.glob(sa_pattern)

        if not sa_files:
            raise HTTPException(
                status_code=404, detail="Service account not found for this project"
            )

        sa_files.sort(key=os.path.getmtime, reverse=True)
        sa_file = sa_files[0]
        logger.info(f"🔍 Using service account: {sa_file}")

        with open(sa_file, "r") as f:
            sa_info = json.load(f)

        gcp_project_id = sa_info.get("project_id")
        if not gcp_project_id:
            raise HTTPException(
                status_code=400, detail="Invalid service account: missing project_id"
            )

        logger.info(f"🔍 GCP Project ID: {gcp_project_id}")

        credentials = service_account.Credentials.from_service_account_file(
            sa_file, scopes=["https://www.googleapis.com/auth/cloud-platform"]
        )

        services_list = []
        total_cost = 0
        services_summary = defaultdict(int)

        # Step 1: Get billing account info
        billing_enabled = False
        billing_account = None
        try:
            billing_client = CloudBillingClient(credentials=credentials)
            project_name = f"projects/{gcp_project_id}"
            billing_info = billing_client.get_project_billing_info(name=project_name)
            billing_enabled = billing_info.billing_enabled
            billing_account = (
                billing_info.billing_account_name.split("/")[-1]
                if billing_info.billing_account_name
                else None
            )
            logger.info(
                f"✅ Billing enabled: {billing_enabled}, Account: {billing_account}"
            )
        except Exception as e:
            logger.warning(f"⚠️ Could not get billing info: {e}")

        # Step 2: Use Cloud Asset Inventory to detect ALL resources
        logger.info("🔍 Fetching ALL resources via Cloud Asset Inventory...")
        try:
            asset_client = asset_v1.AssetServiceClient(credentials=credentials)
            scope = f"projects/{gcp_project_id}"

            request = asset_v1.SearchAllResourcesRequest(scope=scope, page_size=500)

            # Cost estimates by service type
            cost_estimates = {
                "Compute Engine": 50.0,
                "Cloud Storage": 5.0,
                "BigQuery": 10.0,
                "Cloud SQL": 50.0,
                "GKE": 75.0,
                "Cloud Run": 10.0,
                "Cloud Functions": 5.0,
                "Pub/Sub": 5.0,
                "Memorystore": 30.0,
                "Filestore": 20.0,
                "Vertex AI": 100.0,
                "Artifact Registry": 5.0,
                "Cloud KMS": 3.0,
                "Secret Manager": 2.0,
                "Cloud DNS": 5.0,
                "Persistent Disk": 10.0,
            }

            page_result = asset_client.search_all_resources(request=request)

            for resource in page_result:
                asset_type = resource.asset_type

                # Skip infrastructure resources
                if not _should_include_resource(asset_type):
                    continue

                service_name = _extract_service_name(asset_type)

                # Estimate cost based on service type
                monthly_cost = cost_estimates.get(service_name, 5.0)
                total_cost += monthly_cost
                services_summary[service_name] += 1

                # Determine resource type category
                resource_type = "other"
                if any(
                    x in service_name.lower() for x in ["compute", "vm", "instance"]
                ):
                    resource_type = "compute"
                elif any(
                    x in service_name.lower() for x in ["storage", "bucket", "disk"]
                ):
                    resource_type = "storage"
                elif any(
                    x in service_name.lower()
                    for x in ["sql", "database", "bigquery", "spanner"]
                ):
                    resource_type = "database"
                elif any(
                    x in service_name.lower()
                    for x in ["function", "run", "gke", "kubernetes"]
                ):
                    resource_type = "serverless"
                elif any(x in service_name.lower() for x in ["network", "dns", "vpc"]):
                    resource_type = "networking"

                services_list.append(
                    {
                        "id": (
                            resource.name.split("/")[-1]
                            if resource.name
                            else str(len(services_list))
                        ),
                        "name": (
                            resource.display_name or resource.name.split("/")[-1]
                            if resource.name
                            else "Unknown"
                        ),
                        "type": resource_type,
                        "region": resource.location or "global",
                        "status": (
                            "running" if resource.state != "DELETED" else "stopped"
                        ),
                        "monthlyCost": round(monthly_cost, 2),
                        "serviceType": service_name,
                        "resources": {
                            "assetType": asset_type,
                            "project": resource.project,
                            "labels": dict(resource.labels) if resource.labels else {},
                        },
                    }
                )

            logger.info(
                f"✅ Found {len(services_list)} total resources across {len(services_summary)} services"
            )
            for svc, count in sorted(services_summary.items()):
                logger.info(f"   • {svc}: {count} resources")

        except Exception as e:
            logger.warning(f"⚠️ Error fetching from Cloud Asset Inventory: {e}")
            # If Asset Inventory fails, try fallback to individual APIs
            import traceback

            traceback.print_exc()

            # Fallback: Use individual service APIs
            logger.info("🔄 Trying fallback: Individual service APIs...")
            try:
                from googleapiclient.discovery import build

                # Try Compute Engine API
                try:
                    compute = build("compute", "v1", credentials=credentials)

                    # Get all instances across all zones
                    zones_result = (
                        compute.zones().list(project=gcp_project_id).execute()
                    )
                    for zone in zones_result.get("items", []):
                        zone_name = zone["name"]
                        instances_result = (
                            compute.instances()
                            .list(project=gcp_project_id, zone=zone_name)
                            .execute()
                        )
                        for instance in instances_result.get("items", []):
                            services_list.append(
                                {
                                    "id": instance["id"],
                                    "name": instance["name"],
                                    "type": "compute",
                                    "region": zone_name,
                                    "status": instance["status"].lower(),
                                    "monthlyCost": 50.0,
                                    "serviceType": "Compute Engine",
                                    "resources": {
                                        "machineType": instance.get(
                                            "machineType", ""
                                        ).split("/")[-1],
                                        "labels": instance.get("labels", {}),
                                    },
                                }
                            )
                            total_cost += 50.0
                            services_summary["Compute Engine"] += 1
                    logger.info(
                        f"   ✅ Found {services_summary.get('Compute Engine', 0)} Compute Engine instances"
                    )
                except Exception as ce:
                    logger.warning(f"   ⚠️ Compute Engine API error: {ce}")

                # Try Cloud Storage API
                try:
                    storage = build("storage", "v1", credentials=credentials)
                    buckets_result = (
                        storage.buckets().list(project=gcp_project_id).execute()
                    )
                    for bucket in buckets_result.get("items", []):
                        services_list.append(
                            {
                                "id": bucket["id"],
                                "name": bucket["name"],
                                "type": "storage",
                                "region": bucket.get("location", "global"),
                                "status": "running",
                                "monthlyCost": 5.0,
                                "serviceType": "Cloud Storage",
                                "resources": {
                                    "storageClass": bucket.get(
                                        "storageClass", "STANDARD"
                                    ),
                                    "labels": bucket.get("labels", {}),
                                },
                            }
                        )
                        total_cost += 5.0
                        services_summary["Cloud Storage"] += 1
                    logger.info(
                        f"   ✅ Found {services_summary.get('Cloud Storage', 0)} Cloud Storage buckets"
                    )
                except Exception as se:
                    logger.warning(f"   ⚠️ Cloud Storage API error: {se}")

                # Try Cloud SQL API
                try:
                    sqladmin = build("sqladmin", "v1", credentials=credentials)
                    sql_result = (
                        sqladmin.instances().list(project=gcp_project_id).execute()
                    )
                    for instance in sql_result.get("items", []):
                        services_list.append(
                            {
                                "id": instance["name"],
                                "name": instance["name"],
                                "type": "database",
                                "region": instance.get("region", "global"),
                                "status": instance.get("state", "RUNNABLE").lower(),
                                "monthlyCost": 50.0,
                                "serviceType": "Cloud SQL",
                                "resources": {
                                    "databaseVersion": instance.get(
                                        "databaseVersion", ""
                                    ),
                                    "tier": instance.get("settings", {}).get(
                                        "tier", ""
                                    ),
                                },
                            }
                        )
                        total_cost += 50.0
                        services_summary["Cloud SQL"] += 1
                    logger.info(
                        f"   ✅ Found {services_summary.get('Cloud SQL', 0)} Cloud SQL instances"
                    )
                except Exception as sqle:
                    logger.warning(f"   ⚠️ Cloud SQL API error: {sqle}")

                # Try Cloud Run API
                try:
                    run = build("run", "v2", credentials=credentials)
                    parent = f"projects/{gcp_project_id}/locations/-"
                    run_result = (
                        run.projects()
                        .locations()
                        .services()
                        .list(parent=parent)
                        .execute()
                    )
                    for service in run_result.get("services", []):
                        services_list.append(
                            {
                                "id": service["name"].split("/")[-1],
                                "name": service["name"].split("/")[-1],
                                "type": "serverless",
                                "region": service["name"].split("/")[3],
                                "status": "running",
                                "monthlyCost": 10.0,
                                "serviceType": "Cloud Run",
                                "resources": {},
                            }
                        )
                        total_cost += 10.0
                        services_summary["Cloud Run"] += 1
                    logger.info(
                        f"   ✅ Found {services_summary.get('Cloud Run', 0)} Cloud Run services"
                    )
                except Exception as re:
                    logger.warning(f"   ⚠️ Cloud Run API error: {re}")

                # Try GKE API
                try:
                    container = build("container", "v1", credentials=credentials)
                    parent = f"projects/{gcp_project_id}/locations/-"
                    gke_result = (
                        container.projects()
                        .locations()
                        .clusters()
                        .list(parent=parent)
                        .execute()
                    )
                    for cluster in gke_result.get("clusters", []):
                        services_list.append(
                            {
                                "id": cluster["name"],
                                "name": cluster["name"],
                                "type": "serverless",
                                "region": cluster.get("location", "global"),
                                "status": cluster.get("status", "RUNNING").lower(),
                                "monthlyCost": 75.0,
                                "serviceType": "GKE",
                                "resources": {
                                    "nodeCount": cluster.get("currentNodeCount", 0)
                                },
                            }
                        )
                        total_cost += 75.0
                        services_summary["GKE"] += 1
                    logger.info(
                        f"   ✅ Found {services_summary.get('GKE', 0)} GKE clusters"
                    )
                except Exception as gkee:
                    logger.warning(f"   ⚠️ GKE API error: {gkee}")

                logger.info(f"✅ Fallback found {len(services_list)} total resources")

            except Exception as fallback_error:
                logger.error(f"❌ Fallback also failed: {fallback_error}")
                traceback.print_exc()

        return {
            "services": services_list,
            "totalMonthlyCost": round(total_cost, 2),
            "lastSynced": datetime.now().isoformat(),
            "gcpProjectId": gcp_project_id,
            "billingEnabled": billing_enabled,
            "billingAccount": billing_account,
            "servicesSummary": dict(services_summary),
        }

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"❌ Error: {e}")
        import traceback

        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


def _extract_service_name(asset_type: str) -> str:
    """Extract human-readable service name from asset type"""
    # More specific mapping based on full asset type
    specific_map = {
        # Compute - only actual VMs
        "compute.googleapis.com/Instance": "Compute Engine",
        "compute.googleapis.com/Disk": "Persistent Disk",
        # Networking resources - separate category
        "compute.googleapis.com/Network": "VPC Network",
        "compute.googleapis.com/Subnetwork": "VPC Subnet",
        "compute.googleapis.com/Route": "VPC Route",
        "compute.googleapis.com/Firewall": "Firewall Rule",
        "compute.googleapis.com/Address": "IP Address",
        "compute.googleapis.com/Router": "Cloud Router",
        # Storage
        "storage.googleapis.com/Bucket": "Cloud Storage",
        # BigQuery
        "bigquery.googleapis.com/Dataset": "BigQuery Dataset",
        "bigquery.googleapis.com/Table": "BigQuery Table",
        # Cloud SQL
        "sqladmin.googleapis.com/Instance": "Cloud SQL",
        # GKE
        "container.googleapis.com/Cluster": "GKE Cluster",
        "container.googleapis.com/NodePool": "GKE Node Pool",
        # Cloud Run
        "run.googleapis.com/Service": "Cloud Run",
        # Cloud Functions
        "cloudfunctions.googleapis.com/Function": "Cloud Functions",
        # Pub/Sub
        "pubsub.googleapis.com/Topic": "Pub/Sub Topic",
        "pubsub.googleapis.com/Subscription": "Pub/Sub Subscription",
        # Others
        "redis.googleapis.com/Instance": "Memorystore",
        "file.googleapis.com/Instance": "Filestore",
        "aiplatform.googleapis.com/Model": "Vertex AI",
        "artifactregistry.googleapis.com/Repository": "Artifact Registry",
        "cloudkms.googleapis.com/KeyRing": "Cloud KMS",
        "secretmanager.googleapis.com/Secret": "Secret Manager",
        "dns.googleapis.com/ManagedZone": "Cloud DNS",
        "dataflow.googleapis.com/Job": "Dataflow",
    }

    # Check specific mapping first
    for key, value in specific_map.items():
        if key in asset_type:
            return value

    # Fallback: extract from asset type
    if "/" in asset_type:
        parts = asset_type.split("/")
        service = parts[0].replace(".googleapis.com", "").replace(".", " ").title()
        resource = parts[1] if len(parts) > 1 else ""
        return f"{service} {resource}".strip()

    return asset_type


def _should_include_resource(asset_type: str) -> bool:
    """Filter out infrastructure-level resources that aren't user-created services"""
    # Skip these infrastructure resources
    skip_patterns = [
        "compute.googleapis.com/Route",
        "compute.googleapis.com/Subnetwork",
        "compute.googleapis.com/Network",
        "compute.googleapis.com/Firewall",
        "compute.googleapis.com/Address",
        "compute.googleapis.com/Router",
        "compute.googleapis.com/HealthCheck",
        "compute.googleapis.com/BackendService",
        "compute.googleapis.com/UrlMap",
        "compute.googleapis.com/TargetHttpProxy",
        "compute.googleapis.com/ForwardingRule",
        "iam.googleapis.com/ServiceAccount",
        "iam.googleapis.com/Role",
        "cloudresourcemanager.googleapis.com/Project",
        "serviceusage.googleapis.com/Service",
    ]

    for pattern in skip_patterns:
        if pattern in asset_type:
            return False
    return True
