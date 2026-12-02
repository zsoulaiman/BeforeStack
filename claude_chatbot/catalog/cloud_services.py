"""Cloud service registries used for architecture generation.

Pure data, moved verbatim out of ``main.py``.  Each registry maps a service
key to display metadata (``name``, ``category``, ``icon`` and optionally
``provider`` / ``external``).  ``ALL_SERVICES`` is the merged view.
"""

from __future__ import annotations

# GCP service mapping for architecture generation
GCP_SERVICES = {
    # GCP Compute
    "compute": {
        "name": "Compute Engine",
        "category": "Compute",
        "icon": "compute_engine.svg",
    },
    "gke": {
        "name": "Google Kubernetes Engine",
        "category": "Containers",
        "icon": "google_kubernetes_engine.svg",
    },
    "cloud_run": {
        "name": "Cloud Run",
        "category": "Serverless",
        "icon": "cloud_run.svg",
    },
    "cloud_functions": {
        "name": "Cloud Functions",
        "category": "Serverless",
        "icon": "cloud_functions.svg",
    },
    "app_engine": {
        "name": "App Engine",
        "category": "Compute",
        "icon": "app_engine.svg",
    },
    # GCP Databases
    "cloud_sql": {
        "name": "Cloud SQL",
        "category": "Databases",
        "icon": "cloud_sql.svg",
    },
    "firestore": {
        "name": "Firestore",
        "category": "Databases",
        "icon": "firestore.svg",
    },
    "bigtable": {"name": "Bigtable", "category": "Databases", "icon": "bigtable.svg"},
    "spanner": {
        "name": "Cloud Spanner",
        "category": "Databases",
        "icon": "cloud_spanner.svg",
    },
    "alloydb": {"name": "AlloyDB", "category": "Databases", "icon": "AlloyDB.svg"},
    "memorystore": {
        "name": "Memorystore",
        "category": "Databases",
        "icon": "memorystore.svg",
    },
    # GCP Storage
    "cloud_storage": {
        "name": "Cloud Storage",
        "category": "Storage",
        "icon": "cloud_storage.svg",
    },
    # GCP Messaging
    "pubsub": {"name": "Pub/Sub", "category": "Messaging", "icon": "pubsub.svg"},
    # GCP Networking
    "load_balancer": {
        "name": "Cloud Load Balancing",
        "category": "Networking",
        "icon": "cloud_load_balancing.svg",
    },
    "vpc": {
        "name": "Virtual Private Cloud",
        "category": "Networking",
        "icon": "virtual_private_cloud.svg",
    },
    "cloud_cdn": {
        "name": "Cloud CDN",
        "category": "Networking",
        "icon": "cloud_cdn.svg",
    },
    "cloud_vpn": {
        "name": "Cloud VPN",
        "category": "Networking",
        "icon": "cloud_vpn.svg",
    },
    "cloud_interconnect": {
        "name": "Cloud Interconnect",
        "category": "Networking",
        "icon": "cloud_interconnect.svg",
    },
    # GCP Security
    "cloud_armor": {
        "name": "Cloud Armor",
        "category": "Security",
        "icon": "cloud_armor.svg",
    },
    "iam": {
        "name": "Identity and Access Management",
        "category": "Security",
        "icon": "identity_and_access_management.svg",
    },
    "secret_manager": {
        "name": "Secret Manager",
        "category": "Security",
        "icon": "secret_manager.svg",
    },
    "cloud_kms": {
        "name": "Cloud KMS",
        "category": "Security",
        "icon": "key_management_service.svg",
    },
    # GCP Operations
    "cloud_monitoring": {
        "name": "Cloud Monitoring",
        "category": "Operations",
        "icon": "cloud_monitoring.svg",
    },
    "cloud_logging": {
        "name": "Cloud Logging",
        "category": "Operations",
        "icon": "cloud_logging.svg",
    },
    # GCP Analytics
    "bigquery": {"name": "BigQuery", "category": "Analytics", "icon": "bigquery.svg"},
    "dataflow": {"name": "Dataflow", "category": "Analytics", "icon": "dataflow.svg"},
    "looker": {"name": "Looker", "category": "Analytics", "icon": "Looker.svg"},
    # GCP AI/ML
    "vertex_ai": {"name": "Vertex AI", "category": "AI/ML", "icon": "vertex_ai.svg"},
    # GCP DevOps
    "cloud_build": {
        "name": "Cloud Build",
        "category": "DevOps",
        "icon": "cloud_build.svg",
    },
    "artifact_registry": {
        "name": "Artifact Registry",
        "category": "DevOps",
        "icon": "artifact_registry.svg",
    },
    # GCP API
    "api_gateway": {
        "name": "API Gateway",
        "category": "API",
        "icon": "cloud_api_gateway.svg",
    },
    "apigee": {"name": "Apigee", "category": "API", "icon": "Apigee.svg"},
    # GCP Migration
    "database_migration": {
        "name": "Database Migration Service",
        "category": "Migration",
        "icon": "database_migration_service.svg",
    },
    "storage_transfer": {
        "name": "Storage Transfer Service",
        "category": "Migration",
        "icon": "storage_transfer_service.svg",
    },
    "bare_metal": {
        "name": "Bare Metal Solution",
        "category": "Migration",
        "icon": "bare_metal_solution.svg",
    },
}

# External services (non-GCP) - can be used as sources, destinations, or middleware
# Icons are in /logo-cloud/logos/ folder
EXTERNAL_SERVICES = {
    # ERP Systems
    "sap": {
        "name": "SAP",
        "category": "ERP",
        "icon": "logos/sap.svg",
        "external": True,
    },
    "sap_hana": {
        "name": "SAP HANA",
        "category": "ERP",
        "icon": "logos/sap.svg",
        "external": True,
    },
    "oracle": {
        "name": "Oracle Database",
        "category": "Database",
        "icon": "logos/oracle.svg",
        "external": True,
    },
    "oracle_ebs": {
        "name": "Oracle E-Business Suite",
        "category": "ERP",
        "icon": "logos/oracle.svg",
        "external": True,
    },
    # CRM
    "salesforce": {
        "name": "Salesforce",
        "category": "CRM",
        "icon": "logos/salesforce.svg",
        "external": True,
    },
    "hubspot": {
        "name": "HubSpot",
        "category": "CRM",
        "icon": "logos/hubspot.svg",
        "external": True,
    },
    # Databases
    "postgresql": {
        "name": "PostgreSQL",
        "category": "Database",
        "icon": "logos/postgresql.svg",
        "external": True,
    },
    "mysql": {
        "name": "MySQL",
        "category": "Database",
        "icon": "logos/mysql-icon.svg",
        "external": True,
    },
    "mongodb": {
        "name": "MongoDB",
        "category": "Database",
        "icon": "logos/mongodb-icon.svg",
        "external": True,
    },
    "redis": {
        "name": "Redis",
        "category": "Database",
        "icon": "logos/redis.svg",
        "external": True,
    },
    "elasticsearch": {
        "name": "Elasticsearch",
        "category": "Database",
        "icon": "logos/elasticsearch.svg",
        "external": True,
    },
    # Analytics
    "snowflake": {
        "name": "Snowflake",
        "category": "Analytics",
        "icon": "logos/snowflake-icon.svg",
        "external": True,
    },
    "databricks": {
        "name": "Databricks",
        "category": "Analytics",
        "icon": "logos/databricks.svg",
        "external": True,
    },
    "tableau": {
        "name": "Tableau",
        "category": "Analytics",
        "icon": "logos/tableau-icon.svg",
        "external": True,
    },
    # Messaging
    "kafka": {
        "name": "Apache Kafka",
        "category": "Messaging",
        "icon": "logos/kafka-icon.svg",
        "external": True,
    },
    "rabbitmq": {
        "name": "RabbitMQ",
        "category": "Messaging",
        "icon": "logos/rabbitmq-icon.svg",
        "external": True,
    },
    # Cloud Providers (for multi-cloud)
    "aws": {
        "name": "Amazon Web Services",
        "category": "Cloud",
        "icon": "logos/aws.svg",
        "external": True,
    },
    "azure": {
        "name": "Microsoft Azure",
        "category": "Cloud",
        "icon": "logos/microsoft-azure.svg",
        "external": True,
    },
    # DevOps
    "jenkins": {
        "name": "Jenkins",
        "category": "DevOps",
        "icon": "logos/jenkins.svg",
        "external": True,
    },
    "terraform": {
        "name": "Terraform",
        "category": "DevOps",
        "icon": "logos/terraform-icon.svg",
        "external": True,
    },
    "kubernetes": {
        "name": "Kubernetes",
        "category": "DevOps",
        "icon": "logos/kubernetes.svg",
        "external": True,
    },
    "docker": {
        "name": "Docker",
        "category": "DevOps",
        "icon": "logos/docker-icon.svg",
        "external": True,
    },
    # Monitoring
    "datadog": {
        "name": "Datadog",
        "category": "Monitoring",
        "icon": "logos/datadog-icon.svg",
        "external": True,
    },
    "grafana": {
        "name": "Grafana",
        "category": "Monitoring",
        "icon": "logos/grafana.svg",
        "external": True,
    },
    "prometheus": {
        "name": "Prometheus",
        "category": "Monitoring",
        "icon": "logos/prometheus.svg",
        "external": True,
    },
}

# AWS Services - comprehensive registry matching available icons
AWS_SERVICES = {
    # Compute
    "EC2": {"name": "EC2", "category": "Compute", "icon": "EC2.svg", "provider": "aws"},
    "Lambda": {
        "name": "Lambda",
        "category": "Serverless",
        "icon": "Lambda.svg",
        "provider": "aws",
    },
    "App-Runner": {
        "name": "App Runner",
        "category": "Serverless",
        "icon": "App-Runner.svg",
        "provider": "aws",
    },
    "Batch": {
        "name": "AWS Batch",
        "category": "Compute",
        "icon": "Batch.svg",
        "provider": "aws",
    },
    "Auto-Scaling": {
        "name": "Auto Scaling",
        "category": "Compute",
        "icon": "Auto-Scaling.svg",
        "provider": "aws",
    },
    # Containers
    "ECS": {
        "name": "ECS",
        "category": "Containers",
        "icon": "ECS.svg",
        "provider": "aws",
    },
    "EKS": {
        "name": "EKS",
        "category": "Containers",
        "icon": "EKS.svg",
        "provider": "aws",
    },
    "Fargate": {
        "name": "Fargate",
        "category": "Containers",
        "icon": "Fargate.svg",
        "provider": "aws",
    },
    # Networking
    "Elastic-Load-Balancing": {
        "name": "Elastic Load Balancing",
        "category": "Networking",
        "icon": "Elastic-Load-Balancing.svg",
        "provider": "aws",
    },
    "Virtual-Private-Cloud": {
        "name": "VPC",
        "category": "Networking",
        "icon": "Virtual-Private-Cloud.svg",
        "provider": "aws",
    },
    "CloudFront": {
        "name": "CloudFront",
        "category": "Networking",
        "icon": "CloudFront.svg",
        "provider": "aws",
    },
    "API-Gateway": {
        "name": "API Gateway",
        "category": "API",
        "icon": "API-Gateway.svg",
        "provider": "aws",
    },
    "Route-53": {
        "name": "Route 53",
        "category": "Networking",
        "icon": "Route-53.svg",
        "provider": "aws",
    },
    "Client-VPN": {
        "name": "Client VPN",
        "category": "Networking",
        "icon": "Client-VPN.svg",
        "provider": "aws",
    },
    "Cloud-WAN": {
        "name": "Cloud WAN",
        "category": "Networking",
        "icon": "Cloud-WAN.svg",
        "provider": "aws",
    },
    "App-Mesh": {
        "name": "App Mesh",
        "category": "Networking",
        "icon": "App-Mesh.svg",
        "provider": "aws",
    },
    # Storage
    "Simple-Storage-Service": {
        "name": "S3",
        "category": "Storage",
        "icon": "Simple-Storage-Service.svg",
        "provider": "aws",
    },
    "EBS": {"name": "EBS", "category": "Storage", "icon": "EBS.svg", "provider": "aws"},
    "EFS": {"name": "EFS", "category": "Storage", "icon": "EFS.svg", "provider": "aws"},
    "Backup": {
        "name": "AWS Backup",
        "category": "Storage",
        "icon": "Backup.svg",
        "provider": "aws",
    },
    # Databases
    "RDS": {
        "name": "RDS",
        "category": "Databases",
        "icon": "RDS.svg",
        "provider": "aws",
    },
    "Aurora": {
        "name": "Aurora",
        "category": "Databases",
        "icon": "Aurora.svg",
        "provider": "aws",
    },
    "DynamoDB": {
        "name": "DynamoDB",
        "category": "Databases",
        "icon": "DynamoDB.svg",
        "provider": "aws",
    },
    "ElastiCache": {
        "name": "ElastiCache",
        "category": "Databases",
        "icon": "ElastiCache.svg",
        "provider": "aws",
    },
    "Neptune": {
        "name": "Neptune",
        "category": "Databases",
        "icon": "Neptune.svg",
        "provider": "aws",
    },
    "Redshift": {
        "name": "Redshift",
        "category": "Analytics",
        "icon": "Redshift.svg",
        "provider": "aws",
    },
    # Security
    "IAM": {
        "name": "IAM",
        "category": "Security",
        "icon": "IAM.svg",
        "provider": "aws",
    },
    "Cognito": {
        "name": "Cognito",
        "category": "Security",
        "icon": "Cognito.svg",
        "provider": "aws",
    },
    "Secrets-Manager": {
        "name": "Secrets Manager",
        "category": "Security",
        "icon": "Secrets-Manager.svg",
        "provider": "aws",
    },
    "KMS": {
        "name": "KMS",
        "category": "Security",
        "icon": "KMS.svg",
        "provider": "aws",
    },
    "WAF": {
        "name": "WAF",
        "category": "Security",
        "icon": "WAF.svg",
        "provider": "aws",
    },
    "Shield": {
        "name": "Shield",
        "category": "Security",
        "icon": "Shield.svg",
        "provider": "aws",
    },
    "CloudHSM": {
        "name": "CloudHSM",
        "category": "Security",
        "icon": "CloudHSM.svg",
        "provider": "aws",
    },
    "Certificate-Manager": {
        "name": "Certificate Manager",
        "category": "Security",
        "icon": "Certificate-Manager.svg",
        "provider": "aws",
    },
    # Operations/Monitoring
    "CloudWatch": {
        "name": "CloudWatch",
        "category": "Operations",
        "icon": "CloudWatch.svg",
        "provider": "aws",
    },
    "CloudTrail": {
        "name": "CloudTrail",
        "category": "Operations",
        "icon": "CloudTrail.svg",
        "provider": "aws",
    },
    "CloudFormation": {
        "name": "CloudFormation",
        "category": "DevOps",
        "icon": "CloudFormation.svg",
        "provider": "aws",
    },
    # Analytics
    "Athena": {
        "name": "Athena",
        "category": "Analytics",
        "icon": "Athena.svg",
        "provider": "aws",
    },
    "Kinesis": {
        "name": "Kinesis",
        "category": "Analytics",
        "icon": "Kinesis.svg",
        "provider": "aws",
    },
    "Glue": {
        "name": "Glue",
        "category": "Analytics",
        "icon": "Glue.svg",
        "provider": "aws",
    },
    "EMR": {
        "name": "EMR",
        "category": "Analytics",
        "icon": "EMR.svg",
        "provider": "aws",
    },
    "QuickSight": {
        "name": "QuickSight",
        "category": "Analytics",
        "icon": "QuickSight.svg",
        "provider": "aws",
    },
    # AI/ML
    "SageMaker": {
        "name": "SageMaker",
        "category": "AI/ML",
        "icon": "SageMaker.svg",
        "provider": "aws",
    },
    "Bedrock": {
        "name": "Bedrock",
        "category": "AI/ML",
        "icon": "Bedrock.svg",
        "provider": "aws",
    },
    "Comprehend": {
        "name": "Comprehend",
        "category": "AI/ML",
        "icon": "Comprehend.svg",
        "provider": "aws",
    },
    "Rekognition": {
        "name": "Rekognition",
        "category": "AI/ML",
        "icon": "Rekognition.svg",
        "provider": "aws",
    },
    # Messaging
    "SNS": {
        "name": "SNS",
        "category": "Messaging",
        "icon": "SNS.svg",
        "provider": "aws",
    },
    "SQS": {
        "name": "SQS",
        "category": "Messaging",
        "icon": "SQS.svg",
        "provider": "aws",
    },
    "EventBridge": {
        "name": "EventBridge",
        "category": "Messaging",
        "icon": "EventBridge.svg",
        "provider": "aws",
    },
    # DevOps
    "CodePipeline": {
        "name": "CodePipeline",
        "category": "DevOps",
        "icon": "CodePipeline.svg",
        "provider": "aws",
    },
    "CodeBuild": {
        "name": "CodeBuild",
        "category": "DevOps",
        "icon": "CodeBuild.svg",
        "provider": "aws",
    },
    "CodeDeploy": {
        "name": "CodeDeploy",
        "category": "DevOps",
        "icon": "CodeDeploy.svg",
        "provider": "aws",
    },
    "CodeArtifact": {
        "name": "CodeArtifact",
        "category": "DevOps",
        "icon": "CodeArtifact.svg",
        "provider": "aws",
    },
    "Amplify": {
        "name": "Amplify",
        "category": "DevOps",
        "icon": "Amplify.svg",
        "provider": "aws",
    },
    "AppSync": {
        "name": "AppSync",
        "category": "API",
        "icon": "AppSync.svg",
        "provider": "aws",
    },
}

# Azure Services - comprehensive registry matching available icons
AZURE_SERVICES = {
    # Compute
    "azure_virtual_machines": {
        "name": "Virtual Machines",
        "category": "Compute",
        "icon": "00327-icon-service-Azure-Virtual-Desktop.svg",
        "provider": "azure",
    },
    "azure_app_services": {
        "name": "App Services",
        "category": "Compute",
        "icon": "00046-icon-service-App-Service-Plans.svg",
        "provider": "azure",
    },
    "azure_functions": {
        "name": "Azure Functions",
        "category": "Serverless",
        "icon": "00046-icon-service-App-Service-Plans.svg",
        "provider": "azure",
    },
    # Containers
    "azure_aks": {
        "name": "Azure Kubernetes Service",
        "category": "Containers",
        "icon": "00046-icon-service-App-Service-Plans.svg",
        "provider": "azure",
    },
    "azure_container_instances": {
        "name": "Container Instances",
        "category": "Containers",
        "icon": "00046-icon-service-App-Service-Plans.svg",
        "provider": "azure",
    },
    # Networking
    "azure_load_balancer": {
        "name": "Load Balancer",
        "category": "Networking",
        "icon": "00271-icon-service-Azure-Firewall-Manager.svg",
        "provider": "azure",
    },
    "azure_cdn": {
        "name": "Azure CDN",
        "category": "Networking",
        "icon": "00056-icon-service-CDN-Profiles.svg",
        "provider": "azure",
    },
    "azure_firewall": {
        "name": "Azure Firewall",
        "category": "Security",
        "icon": "00271-icon-service-Azure-Firewall-Manager.svg",
        "provider": "azure",
    },
    "azure_vpn_gateway": {
        "name": "VPN Gateway",
        "category": "Networking",
        "icon": "00271-icon-service-Azure-Firewall-Manager.svg",
        "provider": "azure",
    },
    "azure_api_management": {
        "name": "API Management",
        "category": "API",
        "icon": "00046-icon-service-App-Service-Plans.svg",
        "provider": "azure",
    },
    # Storage
    "azure_storage": {
        "name": "Storage Accounts",
        "category": "Storage",
        "icon": "00017-icon-service-Recovery-Services-Vaults.svg",
        "provider": "azure",
    },
    "azure_blob_storage": {
        "name": "Blob Storage",
        "category": "Storage",
        "icon": "00017-icon-service-Recovery-Services-Vaults.svg",
        "provider": "azure",
    },
    # Databases
    "azure_sql_database": {
        "name": "SQL Database",
        "category": "Databases",
        "icon": "00036-icon-service-SQL-Data-Warehouses.svg",
        "provider": "azure",
    },
    "azure_cosmos_db": {
        "name": "Cosmos DB",
        "category": "Databases",
        "icon": "00036-icon-service-SQL-Data-Warehouses.svg",
        "provider": "azure",
    },
    "azure_redis_cache": {
        "name": "Azure Cache for Redis",
        "category": "Databases",
        "icon": "00036-icon-service-SQL-Data-Warehouses.svg",
        "provider": "azure",
    },
    "azure_synapse": {
        "name": "Synapse Analytics",
        "category": "Analytics",
        "icon": "00036-icon-service-SQL-Data-Warehouses.svg",
        "provider": "azure",
    },
    # Security
    "azure_active_directory": {
        "name": "Azure Active Directory",
        "category": "Security",
        "icon": "00321-icon-service-Security.svg",
        "provider": "azure",
    },
    "azure_key_vault": {
        "name": "Key Vault",
        "category": "Security",
        "icon": "00321-icon-service-Security.svg",
        "provider": "azure",
    },
    "azure_security_center": {
        "name": "Security Center",
        "category": "Security",
        "icon": "00321-icon-service-Security.svg",
        "provider": "azure",
    },
    # Monitoring
    "azure_monitor": {
        "name": "Azure Monitor",
        "category": "Operations",
        "icon": "00001-icon-service-Monitor.svg",
        "provider": "azure",
    },
    "azure_log_analytics": {
        "name": "Log Analytics",
        "category": "Operations",
        "icon": "00009-icon-service-Log-Analytics-Workspaces.svg",
        "provider": "azure",
    },
    "azure_app_insights": {
        "name": "Application Insights",
        "category": "Operations",
        "icon": "00012-icon-service-Application-Insights.svg",
        "provider": "azure",
    },
    # Analytics
    "azure_data_factory": {
        "name": "Data Factory",
        "category": "Analytics",
        "icon": "00042-icon-service-Stream-Analytics-Jobs.svg",
        "provider": "azure",
    },
    "azure_stream_analytics": {
        "name": "Stream Analytics",
        "category": "Analytics",
        "icon": "00042-icon-service-Stream-Analytics-Jobs.svg",
        "provider": "azure",
    },
    "azure_databricks": {
        "name": "Azure Databricks",
        "category": "Analytics",
        "icon": "00042-icon-service-Stream-Analytics-Jobs.svg",
        "provider": "azure",
    },
    # Messaging
    "azure_event_hubs": {
        "name": "Event Hubs",
        "category": "Messaging",
        "icon": "00039-icon-service-Event-Hubs.svg",
        "provider": "azure",
    },
    "azure_service_bus": {
        "name": "Service Bus",
        "category": "Messaging",
        "icon": "00039-icon-service-Event-Hubs.svg",
        "provider": "azure",
    },
    # AI/ML
    "azure_machine_learning": {
        "name": "Azure Machine Learning",
        "category": "AI/ML",
        "icon": "00030-icon-service-Machine-Learning-Studio-(Classic)-Web-Services.svg",
        "provider": "azure",
    },
    "azure_cognitive_services": {
        "name": "Cognitive Services",
        "category": "AI/ML",
        "icon": "00028-icon-service-Batch-AI.svg",
        "provider": "azure",
    },
    "azure_openai": {
        "name": "Azure OpenAI",
        "category": "AI/ML",
        "icon": "00028-icon-service-Batch-AI.svg",
        "provider": "azure",
    },
    # DevOps
    "azure_devops": {
        "name": "Azure DevOps",
        "category": "DevOps",
        "icon": "00022-icon-service-Automation-Accounts.svg",
        "provider": "azure",
    },
    "azure_automation": {
        "name": "Automation",
        "category": "DevOps",
        "icon": "00022-icon-service-Automation-Accounts.svg",
        "provider": "azure",
    },
}

ALL_SERVICES = {**GCP_SERVICES, **AWS_SERVICES, **AZURE_SERVICES, **EXTERNAL_SERVICES}
