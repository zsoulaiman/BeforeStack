"""
Design Center Integration Module

Bridges the Designer Canvas architecture to GCP App Design Center for
Terraform generation. Converts canvas shapes/connections to ADC components
and retrieves auto-generated Terraform files.
"""

import asyncio
import json
import os
import re
import time
import uuid
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Tuple

from google.auth.transport.requests import AuthorizedSession
from google.cloud import storage
from google.oauth2 import service_account

API_BASE = "https://designcenter.googleapis.com/v1alpha"
CLOUD_PLATFORM_SCOPE = "https://www.googleapis.com/auth/cloud-platform"


class DesignCenterError(Exception):
    """Design Center API error."""

    pass


# Mapping from canvas service keys to ADC shared template URIs
CANVAS_TO_ADC_TEMPLATES = {
    # Compute
    "compute_engine": "projects/gcpdesigncenter/locations/us-central1/spaces/googlespace/sharedTemplates/3725b760-5727-4cb3-a08d-581b5cd55399/revisions/r-13",
    "gke": "projects/gcpdesigncenter/locations/us-central1/spaces/googlespace/sharedTemplates/bbf95a53-65a8-484b-b85a-e268478ad2c6/revisions/7e2cc16c-ecfa-4f28-9e49-dd55a8fab5fa",
    "cloud_run": "projects/gcpdesigncenter/locations/us-central1/spaces/googlespace/sharedTemplates/1b5e09c8-780f-484e-b8ed-c7178f4e4342/revisions/r-4",
    "app_engine": "projects/gcpdesigncenter/locations/us-central1/spaces/googlespace/sharedTemplates/1b5e09c8-780f-484e-b8ed-c7178f4e4342/revisions/r-4",
    "cloud_functions": "projects/gcpdesigncenter/locations/us-central1/spaces/googlespace/sharedTemplates/1b5e09c8-780f-484e-b8ed-c7178f4e4342/revisions/r-4",
    # Databases
    "cloud_sql": "projects/gcpdesigncenter/locations/us-central1/spaces/googlespace/sharedTemplates/45be1bc2-89bc-477b-9b5d-64c41ff3b146/revisions/r-4",
    "firestore": "projects/gcpdesigncenter/locations/us-central1/spaces/googlespace/sharedTemplates/19fab523-f5fd-4b7f-85f5-525b7d1c0db2/revisions/r-4",
    "bigtable": "projects/gcpdesigncenter/locations/us-central1/spaces/googlespace/sharedTemplates/969d4719-29d0-4343-adc0-c814989ac5bf/revisions/r-4",
    "spanner": "projects/gcpdesigncenter/locations/us-central1/spaces/googlespace/sharedTemplates/26cbe967-63f4-419c-b71d-f8b768c0bc61/revisions/r-4",
    "alloydb": "projects/gcpdesigncenter/locations/us-central1/spaces/googlespace/sharedTemplates/8334461a-111c-43c3-969f-53db88364962/revisions/r-4",
    # Storage & Cache
    "cloud_storage": "projects/gcpdesigncenter/locations/us-central1/spaces/googlespace/sharedTemplates/4091786e-4547-4ab9-b510-b17834685912/revisions/r-4",
    "memorystore": "projects/gcpdesigncenter/locations/us-central1/spaces/googlespace/sharedTemplates/f034589d-3105-49ca-9398-e22415e96df4/revisions/r-4",
    # Messaging
    "pub_sub": "projects/gcpdesigncenter/locations/us-central1/spaces/googlespace/sharedTemplates/2e7ea6a3-c235-4179-9f66-d1f33bdcf554/revisions/r-4",
    # AI/ML
    "vertex_ai": "projects/gcpdesigncenter/locations/us-central1/spaces/googlespace/sharedTemplates/bb2398d9-999e-4a43-bc25-56c857e2ec18/revisions/r-4",
    # Analytics
    "bigquery": "projects/gcpdesigncenter/locations/us-central1/spaces/googlespace/sharedTemplates/19fab523-f5fd-4b7f-85f5-525b7d1c0db2/revisions/r-4",
    # Security
    "secret_manager": "projects/gcpdesigncenter/locations/us-central1/spaces/googlespace/sharedTemplates/33bdf948-a847-4f9d-b514-0b3ad17eefff/revisions/r-4",
    "iam": "projects/gcpdesigncenter/locations/us-central1/spaces/googlespace/sharedTemplates/64f28f7c-92c7-4c8f-aa77-b0cab03fd6a5/revisions/r-4",
}


@dataclass
class TerraformFile:
    """Represents a Terraform file."""

    path: str
    name: str
    content: str
    language: str = "hcl"

    def to_dict(self) -> Dict[str, Any]:
        return {
            "path": self.path,
            "name": self.name,
            "content": self.content,
            "language": self.language,
        }


@dataclass
class TerraformProject:
    """Collection of Terraform files."""

    files: List[TerraformFile] = field(default_factory=list)
    root_path: str = ""

    def to_dict(self) -> Dict[str, Any]:
        return {
            "rootPath": self.root_path,
            "files": [f.to_dict() for f in self.files],
            "fileTree": self._build_tree(),
        }

    def _build_tree(self) -> List[Dict[str, Any]]:
        """Build a hierarchical file tree structure."""
        tree: Dict[str, Any] = {}

        for f in self.files:
            parts = f.path.split("/")
            current = tree

            for i, part in enumerate(parts[:-1]):
                if part not in current:
                    current[part] = {"__type": "folder", "__children": {}}
                current = current[part]["__children"]

            filename = parts[-1]
            current[filename] = {
                "__type": "file",
                "__path": f.path,
                "__name": f.name,
                "__language": f.language,
            }

        def convert_to_list(node: Dict, path: str = "") -> List[Dict[str, Any]]:
            result = []
            for name, value in sorted(node.items()):
                if name.startswith("__"):
                    continue

                full_path = f"{path}/{name}" if path else name

                if value.get("__type") == "folder":
                    result.append(
                        {
                            "type": "folder",
                            "name": name,
                            "path": full_path,
                            "children": convert_to_list(value["__children"], full_path),
                        }
                    )
                else:
                    result.append(
                        {
                            "type": "file",
                            "name": name,
                            "path": value["__path"],
                            "language": value.get("__language", "hcl"),
                        }
                    )
            return result

        return convert_to_list(tree)


class DesignCenterClient:
    """Client for GCP Application Design Center API."""

    def __init__(
        self,
        service_account_json: Optional[str] = None,
        project: Optional[str] = None,
    ):
        self.service_account_json = service_account_json or os.getenv(
            "GOOGLE_APPLICATION_CREDENTIALS"
        )
        self.project = project or os.getenv("GCP_PROJECT_ID")
        self._session: Optional[AuthorizedSession] = None
        self._storage_client: Optional[storage.Client] = None
        self._credentials = None

    @property
    def session(self) -> AuthorizedSession:
        if self._session is None:
            if not self.service_account_json:
                raise DesignCenterError("Service account JSON path not configured")
            self._credentials = service_account.Credentials.from_service_account_file(
                self.service_account_json,
                scopes=[CLOUD_PLATFORM_SCOPE],
            )
            self._session = AuthorizedSession(self._credentials)
        return self._session

    @property
    def storage_client(self) -> storage.Client:
        if self._storage_client is None:
            if self.service_account_json:
                self._storage_client = storage.Client.from_service_account_json(
                    self.service_account_json
                )
            else:
                self._storage_client = storage.Client()
        return self._storage_client

    def _api_request(
        self,
        method: str,
        path: str,
        params: Optional[Dict[str, Any]] = None,
        body: Optional[Dict[str, Any]] = None,
        timeout_s: int = 60,
    ) -> Optional[Dict[str, Any]]:
        if not path.startswith("/"):
            path = f"/{path}"

        url = f"{API_BASE}{path}"
        resp = self.session.request(
            method, url, params=params, json=body, timeout=timeout_s
        )

        if resp.status_code >= 400:
            raise DesignCenterError(
                f"{method} {url} failed: {resp.status_code} {resp.text}"
            )

        if not resp.content:
            return None

        content_type = resp.headers.get("content-type", "")
        if "application/json" not in content_type:
            raise DesignCenterError(f"Unexpected content-type: {content_type}")

        return resp.json()

    def _wait_operation(
        self,
        operation_name: str,
        poll_interval_s: float = 3.0,
        timeout_s: int = 600,
    ) -> Dict[str, Any]:
        if operation_name.startswith("/"):
            operation_name = operation_name[1:]

        deadline = time.time() + timeout_s

        while True:
            op = self._api_request("GET", f"/{operation_name}")
            if not op:
                raise DesignCenterError(
                    f"Operation GET returned empty: {operation_name}"
                )

            if op.get("done") is True:
                if "error" in op:
                    raise DesignCenterError(
                        f"Operation failed: {json.dumps(op['error'], indent=2)}"
                    )
                return op

            if time.time() > deadline:
                raise TimeoutError(f"Timed out waiting for operation: {operation_name}")

            time.sleep(poll_interval_s)

    def create_template(
        self,
        location: str,
        space: str,
        template_id: str,
        display_name: str,
        description: str = "",
    ) -> Dict[str, Any]:
        body = {
            "displayName": display_name,
            "description": description,
        }
        return self._api_request(
            "POST",
            f"/projects/{self.project}/locations/{location}/spaces/{space}/applicationTemplates",
            params={"applicationTemplateId": template_id},
            body=body,
        )

    def add_component(
        self,
        location: str,
        space: str,
        template_id: str,
        component_id: str,
        display_name: str,
        shared_template_revision_uri: str,
        parameters: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        body: Dict[str, Any] = {
            "sharedTemplateRevisionUri": shared_template_revision_uri,
            "displayName": display_name,
        }
        if parameters:
            body["parameters"] = [{"key": k, "value": v} for k, v in parameters.items()]

        return self._api_request(
            "POST",
            f"/projects/{self.project}/locations/{location}/spaces/{space}/applicationTemplates/{template_id}/components",
            params={"componentId": component_id},
            body=body,
        )

    def add_connection(
        self,
        location: str,
        space: str,
        template_id: str,
        source_component_id: str,
        connection_id: str,
        destination_component_uri: str,
    ) -> Dict[str, Any]:
        body = {"destinationComponentUri": destination_component_uri}
        return self._api_request(
            "POST",
            f"/projects/{self.project}/locations/{location}/spaces/{space}/applicationTemplates/{template_id}/components/{source_component_id}/connections",
            params={"connectionId": connection_id},
            body=body,
        )

    def commit_template(
        self, location: str, space: str, template_id: str
    ) -> Dict[str, Any]:
        return self._api_request(
            "POST",
            f"/projects/{self.project}/locations/{location}/spaces/{space}/applicationTemplates/{template_id}:commit",
        )

    def generate_terraform(
        self,
        location: str,
        space: str,
        template_id: str,
        gcs_uri: Optional[str] = None,
    ) -> Dict[str, Any]:
        body: Dict[str, Any] = {"iacFormat": "TERRAFORM"}
        if gcs_uri:
            body["artifactLocation"] = {"gcsUri": gcs_uri}

        return self._api_request(
            "POST",
            f"/projects/{self.project}/locations/{location}/spaces/{space}/applicationTemplates/{template_id}:generate",
            body=body,
        )

    def create_application(
        self,
        location: str,
        space: str,
        application_id: str,
        display_name: str,
        description: str,
        template_revision: str,
        service_account: str,
        deployment_project: str,
        deployment_region: str,
        scope_type: str = "GLOBAL",
    ) -> Dict[str, Any]:
        body = {
            "displayName": display_name,
            "description": description,
            "source": {"applicationTemplateRevision": template_revision},
            "serviceAccount": service_account,
            "scope": {"type": scope_type},
            "deploymentRegion": deployment_region,
            "deploymentProject": deployment_project,
        }
        return self._api_request(
            "POST",
            f"/projects/{self.project}/locations/{location}/spaces/{space}/applications",
            params={"applicationId": application_id},
            body=body,
        )

    def preview_application(
        self,
        location: str,
        space: str,
        application_id: str,
        timeout_s: int = 600,
    ) -> Dict[str, Any]:
        data = self._api_request(
            "POST",
            f"/projects/{self.project}/locations/{location}/spaces/{space}/applications/{application_id}:preview",
            body={},
        )
        if data and "name" in data:
            return self._wait_operation(data["name"], timeout_s=timeout_s)
        return data

    def get_application(
        self, location: str, space: str, application_id: str
    ) -> Dict[str, Any]:
        return self._api_request(
            "GET",
            f"/projects/{self.project}/locations/{location}/spaces/{space}/applications/{application_id}",
        )

    def download_terraform_from_gcs(self, gcs_uri: str) -> TerraformProject:
        """Download Terraform files from GCS and return as TerraformProject."""
        if not gcs_uri.startswith("gs://"):
            raise ValueError(f"Invalid GCS URI: {gcs_uri}")

        parts = gcs_uri[5:].split("/", 1)
        bucket_name = parts[0]
        prefix = parts[1] if len(parts) > 1 else ""

        bucket = self.storage_client.bucket(bucket_name)
        blobs = list(bucket.list_blobs(prefix=prefix))

        files = []
        for blob in blobs:
            if blob.name.endswith("/"):
                continue

            relative_path = blob.name
            if prefix:
                relative_path = blob.name[len(prefix) :].lstrip("/")

            content = blob.download_as_text()
            name = relative_path.split("/")[-1]

            # Determine language
            language = "hcl"
            if name.endswith(".json"):
                language = "json"
            elif name.endswith(".yaml") or name.endswith(".yml"):
                language = "yaml"
            elif name.endswith(".md"):
                language = "markdown"

            files.append(
                TerraformFile(
                    path=relative_path,
                    name=name,
                    content=content,
                    language=language,
                )
            )

        return TerraformProject(files=files, root_path=gcs_uri)


def _normalize_service_key(key: str) -> str:
    """Normalize service key to match ADC template mapping."""
    key = key.lower().replace("-", "_").replace(" ", "_")

    # Common aliases
    aliases = {
        "gcs": "cloud_storage",
        "sql": "cloud_sql",
        "cloudsql": "cloud_sql",
        "redis": "memorystore",
        "pubsub": "pub_sub",
        "vertexai": "vertex_ai",
        "bq": "bigquery",
        "gce": "compute_engine",
        "vm": "compute_engine",
        "kubernetes": "gke",
        "k8s": "gke",
        "functions": "cloud_functions",
        "gcf": "cloud_functions",
        "run": "cloud_run",
        "secrets": "secret_manager",
    }

    return aliases.get(key, key)


def convert_canvas_to_adc(
    architecture: Dict[str, Any],
    template_id: str,
    application_id: str,
    display_name: str,
    description: str = "",
    location: str = "us-central1",
    space: str = "default-space",
) -> Dict[str, Any]:
    """
    Convert canvas architecture to ADC deployment config.

    Args:
        architecture: Canvas architecture with shapes and connections
        template_id: ID for the ADC template
        application_id: ID for the ADC application
        display_name: Display name for the template
        description: Description
        location: GCP location
        space: ADC space

    Returns:
        ADC deployment configuration
    """
    shapes = architecture.get("shapes", [])
    connections = architecture.get("connections", [])

    # Build component list from shapes
    components = []
    shape_to_component: Dict[str, str] = {}

    for shape in shapes:
        if shape.get("type") != "cloud-icon":
            continue

        cloud_icon = shape.get("cloudIcon", {})
        service_key = _normalize_service_key(cloud_icon.get("name", ""))

        # Skip if not a supported ADC template
        if service_key not in CANVAS_TO_ADC_TEMPLATES:
            continue

        shape_id = shape.get("id", "")
        component_id = f"comp-{service_key}-{uuid.uuid4().hex[:6]}"
        shape_to_component[shape_id] = component_id

        components.append(
            {
                "component_id": component_id,
                "display_name": shape.get(
                    "text", service_key.replace("_", " ").title()
                ),
                "shared_template_revision_uri": CANVAS_TO_ADC_TEMPLATES[service_key],
                "parameters": {},
            }
        )

    # Build connection list
    adc_connections = []
    for conn in connections:
        from_id = conn.get("from") or conn.get("source", "")
        to_id = conn.get("to") or conn.get("target", "")

        from_component = shape_to_component.get(from_id)
        to_component = shape_to_component.get(to_id)

        if from_component and to_component:
            adc_connections.append(
                {
                    "source_component_id": from_component,
                    "connection_id": f"conn-{uuid.uuid4().hex[:6]}",
                    "destination_component_id": to_component,
                }
            )

    return {
        "template_id": template_id,
        "template_display_name": display_name,
        "template_description": description,
        "application_id": application_id,
        "application_display_name": f"App: {display_name}",
        "application_description": description,
        "location": location,
        "space": space,
        "components": components,
        "connections": adc_connections,
    }


async def deploy_and_generate_terraform(
    client: DesignCenterClient,
    architecture: Dict[str, Any],
    template_name: str,
    service_account_email: str,
    deployment_project: str,
    deployment_region: str = "us-central1",
    location: str = "us-central1",
    space: str = "default-space",
) -> Tuple[Dict[str, Any], TerraformProject]:
    """
    Full workflow: deploy architecture to ADC and retrieve generated Terraform.

    Returns:
        Tuple of (deployment_result, terraform_project)
    """
    # Generate unique IDs
    timestamp = int(time.time())
    template_id = f"tpl-{template_name}-{timestamp}"
    application_id = f"app-{template_name}-{timestamp}"

    # Convert canvas to ADC config
    config = convert_canvas_to_adc(
        architecture=architecture,
        template_id=template_id,
        application_id=application_id,
        display_name=template_name,
        location=location,
        space=space,
    )

    result = {
        "template_id": template_id,
        "application_id": application_id,
        "status": "pending",
        "steps": [],
    }

    try:
        # 1. Create template
        result["steps"].append({"step": "create_template", "status": "running"})
        template_result = await asyncio.to_thread(
            client.create_template,
            location=location,
            space=space,
            template_id=template_id,
            display_name=config["template_display_name"],
            description=config["template_description"],
        )
        result["steps"][-1]["status"] = "completed"
        result["steps"][-1]["result"] = template_result

        # 2. Add components
        for comp in config["components"]:
            result["steps"].append(
                {"step": f"add_component:{comp['component_id']}", "status": "running"}
            )
            await asyncio.to_thread(
                client.add_component,
                location=location,
                space=space,
                template_id=template_id,
                component_id=comp["component_id"],
                display_name=comp["display_name"],
                shared_template_revision_uri=comp["shared_template_revision_uri"],
                parameters=comp.get("parameters"),
            )
            result["steps"][-1]["status"] = "completed"

        # 3. Add connections
        for conn in config["connections"]:
            result["steps"].append(
                {"step": f"add_connection:{conn['connection_id']}", "status": "running"}
            )
            dest_uri = f"projects/{client.project}/locations/{location}/spaces/{space}/applicationTemplates/{template_id}/components/{conn['destination_component_id']}"
            await asyncio.to_thread(
                client.add_connection,
                location=location,
                space=space,
                template_id=template_id,
                source_component_id=conn["source_component_id"],
                connection_id=conn["connection_id"],
                destination_component_uri=dest_uri,
            )
            result["steps"][-1]["status"] = "completed"

        # 4. Commit template
        result["steps"].append({"step": "commit_template", "status": "running"})
        await asyncio.to_thread(
            client.commit_template,
            location=location,
            space=space,
            template_id=template_id,
        )
        result["steps"][-1]["status"] = "completed"

        # 5. Generate Terraform
        result["steps"].append({"step": "generate_terraform", "status": "running"})
        gen_result = await asyncio.to_thread(
            client.generate_terraform,
            location=location,
            space=space,
            template_id=template_id,
        )
        result["steps"][-1]["status"] = "completed"
        result["steps"][-1]["result"] = gen_result

        # 6. Create application
        result["steps"].append({"step": "create_application", "status": "running"})
        template_revision = f"projects/{client.project}/locations/{location}/spaces/{space}/applicationTemplates/{template_id}/revisions/r-1"
        service_account_uri = (
            f"projects/{client.project}/serviceAccounts/{service_account_email}"
        )

        await asyncio.to_thread(
            client.create_application,
            location=location,
            space=space,
            application_id=application_id,
            display_name=config["application_display_name"],
            description=config["application_description"],
            template_revision=template_revision,
            service_account=service_account_uri,
            deployment_project=deployment_project,
            deployment_region=deployment_region,
        )
        result["steps"][-1]["status"] = "completed"

        # 7. Preview to get Terraform location
        result["steps"].append({"step": "preview_application", "status": "running"})
        preview_result = await asyncio.to_thread(
            client.preview_application,
            location=location,
            space=space,
            application_id=application_id,
        )
        result["steps"][-1]["status"] = "completed"
        result["steps"][-1]["result"] = preview_result

        # 8. Extract Terraform files
        result["steps"].append({"step": "download_terraform", "status": "running"})
        terraform_project = TerraformProject(files=[], root_path="")

        preview_response = preview_result.get("response", {})
        preview_data = preview_response.get("preview", {})
        tf_blueprint = preview_data.get("terraformBlueprint", {})
        gcs_source = tf_blueprint.get("gcsSource", "")

        if gcs_source:
            terraform_project = await asyncio.to_thread(
                client.download_terraform_from_gcs,
                gcs_source,
            )

        result["steps"][-1]["status"] = "completed"
        result["status"] = "completed"
        result["terraform_gcs_uri"] = gcs_source

        return result, terraform_project

    except Exception as e:
        result["status"] = "failed"
        result["error"] = str(e)
        if result["steps"]:
            result["steps"][-1]["status"] = "failed"
            result["steps"][-1]["error"] = str(e)
        raise DesignCenterError(f"Deployment failed: {str(e)}") from e


def generate_mock_terraform(
    architecture: Dict[str, Any], name: str = "architecture"
) -> TerraformProject:
    """
    Generate mock Terraform files for demo/testing when ADC is not available.
    This creates realistic Terraform based on the canvas architecture.
    """
    shapes = architecture.get("shapes", [])

    files = []

    # main.tf - Provider and locals
    main_tf = """# Generated by PiSales Design Center Integration
# Architecture: {name}

terraform {{
  required_version = ">= 1.0"
  required_providers {{
    google = {{
      source  = "hashicorp/google"
      version = "~> 5.0"
    }}
    google-beta = {{
      source  = "hashicorp/google-beta"
      version = "~> 5.0"
    }}
  }}
}}

provider "google" {{
  project = var.project_id
  region  = var.region
}}

provider "google-beta" {{
  project = var.project_id
  region  = var.region
}}

locals {{
  environment = var.environment
  labels = {{
    environment = var.environment
    managed_by  = "terraform"
    created_by  = "pisales-design-center"
  }}
}}
""".format(name=name)

    files.append(TerraformFile(path="main.tf", name="main.tf", content=main_tf))

    # variables.tf
    variables_tf = """# Input Variables

variable "project_id" {
  description = "GCP Project ID"
  type        = string
}

variable "region" {
  description = "GCP Region"
  type        = string
  default     = "us-central1"
}

variable "environment" {
  description = "Environment name"
  type        = string
  default     = "dev"
}

variable "network_name" {
  description = "VPC Network name"
  type        = string
  default     = "main-vpc"
}
"""
    files.append(
        TerraformFile(path="variables.tf", name="variables.tf", content=variables_tf)
    )

    # Generate resource files based on shapes
    resources_content = "# Generated Resources\n\n"
    outputs_content = "# Outputs\n\n"

    for shape in shapes:
        if shape.get("type") != "cloud-icon":
            continue

        cloud_icon = shape.get("cloudIcon", {})
        service_key = _normalize_service_key(cloud_icon.get("name", ""))
        display_name = shape.get("text", service_key)
        safe_name = re.sub(r"[^a-z0-9_]", "_", display_name.lower())

        if service_key == "cloud_sql":
            resources_content += f"""
# Cloud SQL Instance: {display_name}
resource "google_sql_database_instance" "{safe_name}" {{
  name             = "{safe_name}-${{var.environment}}"
  database_version = "POSTGRES_15"
  region           = var.region
  
  settings {{
    tier = "db-f1-micro"
    
    ip_configuration {{
      ipv4_enabled    = false
      private_network = google_compute_network.{safe_name}_network.id
    }}
    
    backup_configuration {{
      enabled            = true
      binary_log_enabled = false
    }}
  }}
  
  deletion_protection = false
  
  labels = local.labels
}}

resource "google_sql_database" "{safe_name}_db" {{
  name     = "{safe_name}"
  instance = google_sql_database_instance.{safe_name}.name
}}
"""
            outputs_content += f"""
output "{safe_name}_connection_name" {{
  value       = google_sql_database_instance.{safe_name}.connection_name
  description = "Cloud SQL connection name for {display_name}"
}}
"""
        elif service_key == "cloud_run":
            resources_content += f"""
# Cloud Run Service: {display_name}
resource "google_cloud_run_v2_service" "{safe_name}" {{
  name     = "{safe_name}"
  location = var.region
  
  template {{
    containers {{
      image = "gcr.io/cloudrun/hello"
      
      resources {{
        limits = {{
          cpu    = "1"
          memory = "512Mi"
        }}
      }}
    }}
    
    scaling {{
      min_instance_count = 0
      max_instance_count = 10
    }}
  }}
  
  labels = local.labels
}}

resource "google_cloud_run_service_iam_member" "{safe_name}_invoker" {{
  location = google_cloud_run_v2_service.{safe_name}.location
  service  = google_cloud_run_v2_service.{safe_name}.name
  role     = "roles/run.invoker"
  member   = "allUsers"
}}
"""
            outputs_content += f"""
output "{safe_name}_url" {{
  value       = google_cloud_run_v2_service.{safe_name}.uri
  description = "Cloud Run URL for {display_name}"
}}
"""
        elif service_key == "cloud_storage":
            resources_content += f"""
# Cloud Storage Bucket: {display_name}
resource "google_storage_bucket" "{safe_name}" {{
  name     = "${{var.project_id}}-{safe_name}-${{var.environment}}"
  location = var.region
  
  uniform_bucket_level_access = true
  
  versioning {{
    enabled = true
  }}
  
  lifecycle_rule {{
    condition {{
      age = 30
    }}
    action {{
      type = "Delete"
    }}
  }}
  
  labels = local.labels
}}
"""
            outputs_content += f"""
output "{safe_name}_bucket_name" {{
  value       = google_storage_bucket.{safe_name}.name
  description = "Bucket name for {display_name}"
}}
"""
        elif service_key == "pub_sub":
            resources_content += f"""
# Pub/Sub Topic: {display_name}
resource "google_pubsub_topic" "{safe_name}" {{
  name = "{safe_name}"
  
  labels = local.labels
}}

resource "google_pubsub_subscription" "{safe_name}_sub" {{
  name  = "{safe_name}-subscription"
  topic = google_pubsub_topic.{safe_name}.name
  
  ack_deadline_seconds = 20
  
  labels = local.labels
}}
"""
        elif service_key == "memorystore":
            resources_content += f"""
# Memorystore Redis: {display_name}
resource "google_redis_instance" "{safe_name}" {{
  name           = "{safe_name}"
  tier           = "BASIC"
  memory_size_gb = 1
  region         = var.region
  
  redis_version = "REDIS_7_0"
  
  labels = local.labels
}}
"""
            outputs_content += f"""
output "{safe_name}_host" {{
  value       = google_redis_instance.{safe_name}.host
  description = "Redis host for {display_name}"
}}
"""
        elif service_key in ("gke", "kubernetes"):
            resources_content += f"""
# GKE Cluster: {display_name}
resource "google_container_cluster" "{safe_name}" {{
  name     = "{safe_name}"
  location = var.region
  
  initial_node_count       = 1
  remove_default_node_pool = true
  
  workload_identity_config {{
    workload_pool = "${{var.project_id}}.svc.id.goog"
  }}
  
  resource_labels = local.labels
}}

resource "google_container_node_pool" "{safe_name}_nodes" {{
  name       = "{safe_name}-node-pool"
  cluster    = google_container_cluster.{safe_name}.name
  location   = var.region
  node_count = 1
  
  node_config {{
    machine_type = "e2-medium"
    
    oauth_scopes = [
      "https://www.googleapis.com/auth/cloud-platform"
    ]
    
    labels = local.labels
  }}
}}
"""
        elif service_key == "bigquery":
            resources_content += f"""
# BigQuery Dataset: {display_name}
resource "google_bigquery_dataset" "{safe_name}" {{
  dataset_id = "{safe_name}"
  location   = var.region
  
  labels = local.labels
}}
"""
        elif service_key == "secret_manager":
            resources_content += f"""
# Secret Manager: {display_name}
resource "google_secret_manager_secret" "{safe_name}" {{
  secret_id = "{safe_name}"
  
  replication {{
    auto {{}}
  }}
  
  labels = local.labels
}}
"""
        elif service_key == "load_balancer":
            resources_content += f"""
# Load Balancer: {display_name}
resource "google_compute_global_address" "{safe_name}_ip" {{
  name = "{safe_name}-ip"
}}

resource "google_compute_url_map" "{safe_name}" {{
  name            = "{safe_name}"
  default_service = google_compute_backend_service.{safe_name}_backend.id
}}

resource "google_compute_backend_service" "{safe_name}_backend" {{
  name        = "{safe_name}-backend"
  port_name   = "http"
  protocol    = "HTTP"
  timeout_sec = 30
  
  health_checks = [google_compute_health_check.{safe_name}_health.id]
}}

resource "google_compute_health_check" "{safe_name}_health" {{
  name = "{safe_name}-health-check"
  
  http_health_check {{
    port = 80
  }}
}}
"""
        elif service_key == "vpc":
            resources_content += f"""
# VPC Network: {display_name}
resource "google_compute_network" "{safe_name}" {{
  name                    = "{safe_name}"
  auto_create_subnetworks = false
}}

resource "google_compute_subnetwork" "{safe_name}_subnet" {{
  name          = "{safe_name}-subnet"
  ip_cidr_range = "10.0.0.0/24"
  region        = var.region
  network       = google_compute_network.{safe_name}.id
}}
"""

    if resources_content.strip() != "# Generated Resources":
        files.append(
            TerraformFile(
                path="resources.tf", name="resources.tf", content=resources_content
            )
        )

    if outputs_content.strip() != "# Outputs":
        files.append(
            TerraformFile(path="outputs.tf", name="outputs.tf", content=outputs_content)
        )

    # terraform.tfvars.example
    tfvars = """# Example terraform.tfvars
# Copy this file to terraform.tfvars and fill in your values

project_id  = "your-project-id"
region      = "us-central1"
environment = "dev"
"""
    files.append(
        TerraformFile(
            path="terraform.tfvars.example",
            name="terraform.tfvars.example",
            content=tfvars,
        )
    )

    # README.md
    readme = f"""# {name} - Terraform Configuration

Generated by PiSales Design Center Integration.

## Prerequisites

- Terraform >= 1.0
- Google Cloud SDK
- GCP Project with billing enabled

## Usage

1. Copy `terraform.tfvars.example` to `terraform.tfvars`
2. Fill in your project details
3. Run:

```bash
terraform init
terraform plan
terraform apply
```

## Resources

This configuration creates the following resources:

{chr(10).join(f"- {shape.get('text', 'Unknown')}" for shape in shapes if shape.get('type') == 'cloud-icon')}

## Cleanup

```bash
terraform destroy
```
"""
    files.append(
        TerraformFile(
            path="README.md", name="README.md", content=readme, language="markdown"
        )
    )

    return TerraformProject(files=files, root_path="generated-terraform")
