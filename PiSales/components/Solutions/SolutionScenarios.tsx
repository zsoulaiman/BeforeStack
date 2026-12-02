"use client";
import Image from "next/image";
import { motion } from "framer-motion";

const SolutionScenarios = ({ 
  searchQuery = "", 
  selectedProvider = "GCP",
  selectedCategory = "Popular",
  onAddToEstimate
}: { 
  searchQuery?: string;
  selectedProvider?: string;
  selectedCategory?: string;
  onAddToEstimate?: (product: any) => void;
}) => {
  const allProducts = {
    AWS: [
      {
        id: 1,
        title: "EC2",
        description: "Elastic Compute Cloud - scalable virtual servers",
        icon: "/images/cloud/aws-logo.svg",
        category: "Compute"
      },
      {
        id: 2,
        title: "Lambda",
        description: "Serverless compute service",
        icon: "/images/cloud/aws-logo.svg",
        category: "Compute"
      },
      {
        id: 3,
        title: "S3",
        description: "Simple Storage Service - object storage",
        icon: "/images/cloud/aws-logo.svg",
        category: "Storage"
      },
      {
        id: 4,
        title: "RDS",
        description: "Relational Database Service",
        icon: "/images/cloud/aws-logo.svg",
        category: "Databases"
      },
      {
        id: 5,
        title: "DynamoDB",
        description: "Fully managed NoSQL database",
        icon: "/images/cloud/aws-logo.svg",
        category: "Databases"
      },
      {
        id: 6,
        title: "EKS",
        description: "Elastic Kubernetes Service",
        icon: "/images/cloud/aws-logo.svg",
        category: "Containers"
      },
      {
        id: 7,
        title: "SageMaker",
        description: "Machine learning platform",
        icon: "/images/cloud/aws-logo.svg",
        category: "AI + Machine Learning"
      },
      {
        id: 8,
        title: "API Gateway",
        description: "API management service",
        icon: "/images/cloud/aws-logo.svg",
        category: "API"
      },
      {
        id: 9,
        title: "Redshift",
        description: "Data warehouse service",
        icon: "/images/cloud/aws-logo.svg",
        category: "Analytics"
      },
      {
        id: 10,
        title: "CloudFront",
        description: "Fast content delivery network (CDN)",
        icon: "/images/cloud/aws-logo.svg",
        category: "Networking"
      },
      {
        id: 11,
        title: "VPC",
        description: "Virtual Private Cloud - isolated cloud resources",
        icon: "/images/cloud/aws-logo.svg",
        category: "Networking"
      },
      {
        id: 12,
        title: "Route 53",
        description: "Scalable domain name system (DNS)",
        icon: "/images/cloud/aws-logo.svg",
        category: "Networking"
      },
      {
        id: 13,
        title: "ECS",
        description: "Elastic Container Service",
        icon: "/images/cloud/aws-logo.svg",
        category: "Containers"
      },
      {
        id: 14,
        title: "SNS",
        description: "Simple Notification Service",
        icon: "/images/cloud/aws-logo.svg",
        category: "Messaging"
      },
      {
        id: 15,
        title: "SQS",
        description: "Simple Queue Service",
        icon: "/images/cloud/aws-logo.svg",
        category: "Messaging"
      },
      {
        id: 16,
        title: "CloudWatch",
        description: "Monitoring and observability service",
        icon: "/images/cloud/aws-logo.svg",
        category: "Management"
      },
      {
        id: 17,
        title: "IAM",
        description: "Identity and Access Management",
        icon: "/images/cloud/aws-logo.svg",
        category: "Security"
      },
      {
        id: 18,
        title: "Cognito",
        description: "User identity and access management",
        icon: "/images/cloud/aws-logo.svg",
        category: "Security"
      },
      {
        id: 19,
        title: "ElastiCache",
        description: "In-memory caching service",
        icon: "/images/cloud/aws-logo.svg",
        category: "Databases"
      },
      {
        id: 20,
        title: "Elastic Beanstalk",
        description: "Easy-to-use service for deploying applications",
        icon: "/images/cloud/aws-logo.svg",
        category: "Compute"
      }
    ],
    Azure: [
      // Compute Services
      {
        id: 1,
        title: "Virtual Machines",
        description: "Provision Windows and Linux VMs in seconds",
        icon: "/logo-cloud/azure/Virtual-Machine.svg",
        category: "Compute"
      },
      {
        id: 2,
        title: "App Services",
        description: "Quickly create powerful cloud apps for web and mobile",
        icon: "/logo-cloud/azure/App-Services.svg",
        category: "Compute"
      },
      {
        id: 3,
        title: "Function Apps",
        description: "Execute event-driven serverless code functions",
        icon: "/logo-cloud/azure/Function-Apps.svg",
        category: "Compute"
      },
      {
        id: 4,
        title: "Batch Accounts",
        description: "Job scheduling and compute management",
        icon: "/logo-cloud/azure/Batch-Accounts.svg",
        category: "Compute"
      },
      {
        id: 5,
        title: "VM Scale Sets",
        description: "Deploy and manage a set of identical load balanced VMs",
        icon: "/logo-cloud/azure/VM-Scale-Sets.svg",
        category: "Compute"
      },

      // Storage Services
      {
        id: 6,
        title: "Storage Accounts",
        description: "Durable, highly available, and massively scalable cloud storage",
        icon: "/logo-cloud/azure/Storage-Accounts.svg",
        category: "Storage"
      },
      {
        id: 7,
        title: "Storage Azure Files",
        description: "Fully managed file shares in the cloud",
        icon: "/logo-cloud/azure/Storage-Azure-Files.svg",
        category: "Storage"
      },
      {
        id: 8,
        title: "Disks",
        description: "High-performance, durable block storage",
        icon: "/logo-cloud/azure/Disks.svg",
        category: "Storage"
      },
      {
        id: 9,
        title: "Data Box",
        description: "Appliances and solutions for data transfer",
        icon: "/logo-cloud/azure/Data-Box.svg",
        category: "Storage"
      },

      // Database Services
      {
        id: 10,
        title: "SQL Database",
        description: "Managed relational SQL database service",
        icon: "/logo-cloud/azure/SQL-Database.svg",
        category: "Databases"
      },
      {
        id: 11,
        title: "Azure Cosmos DB",
        description: "Globally distributed, multi-model database service",
        icon: "/logo-cloud/azure/Azure-Cosmos-DB.svg",
        category: "Databases"
      },
      {
        id: 12,
        title: "SQL Managed Instance",
        description: "Fully managed SQL Server instance",
        icon: "/logo-cloud/azure/SQL-Managed-Instance.svg",
        category: "Databases"
      },
      {
        id: 13,
        title: "Cache Redis",
        description: "High throughput, low-latency data access",
        icon: "/logo-cloud/azure/Cache-Redis.svg",
        category: "Databases"
      },
      {
        id: 14,
        title: "Azure Database MySQL Server",
        description: "Fully managed MySQL database service",
        icon: "/logo-cloud/azure/Azure-Database-MySQL-Server.svg",
        category: "Databases"
      },
      {
        id: 15,
        title: "Azure Database PostgreSQL Server",
        description: "Fully managed PostgreSQL database service",
        icon: "/logo-cloud/azure/Azure-Database-PostgreSQL-Server.svg",
        category: "Databases"
      },

      // Container Services
      {
        id: 16,
        title: "Kubernetes Services",
        description: "Deploy and scale containers on managed Kubernetes",
        icon: "/logo-cloud/azure/Kubernetes-Services.svg",
        category: "Containers"
      },
      {
        id: 17,
        title: "Container Instances",
        description: "Run Docker containers on-demand",
        icon: "/logo-cloud/azure/Container-Instances.svg",
        category: "Containers"
      },
      {
        id: 18,
        title: "Container Registries",
        description: "Store and manage container images",
        icon: "/logo-cloud/azure/Container-Registries.svg",
        category: "Containers"
      },

      // Networking Services
      {
        id: 19,
        title: "Virtual Networks",
        description: "Provision private networks and connect to on-premises",
        icon: "/logo-cloud/azure/Virtual-Networks.svg",
        category: "Networking"
      },
      {
        id: 20,
        title: "Load Balancers",
        description: "Distribute network traffic across multiple resources",
        icon: "/logo-cloud/azure/Load-Balancers.svg",
        category: "Networking"
      },
      {
        id: 21,
        title: "Application Gateways",
        description: "Web application firewall and load balancer",
        icon: "/logo-cloud/azure/Application-Gateways.svg",
        category: "Networking"
      },
      {
        id: 22,
        title: "CDN Profiles",
        description: "Content delivery network for global content distribution",
        icon: "/logo-cloud/azure/CDN-Profiles.svg",
        category: "Networking"
      },
      {
        id: 23,
        title: "DNS Zones",
        description: "Host your domain names in Azure",
        icon: "/logo-cloud/azure/DNS-Zones.svg",
        category: "Networking"
      },

      // Analytics Services
      {
        id: 24,
        title: "Azure Synapse Analytics",
        description: "Analytics service for big data and data warehousing",
        icon: "/logo-cloud/azure/Azure-Synapse-Analytics.svg",
        category: "Analytics"
      },
      {
        id: 25,
        title: "Data Factory",
        description: "Data integration service for creating data pipelines",
        icon: "/logo-cloud/azure/Data-Factory.svg",
        category: "Analytics"
      },
      {
        id: 26,
        title: "HD Insight Clusters",
        description: "Cloud analytics service for big data",
        icon: "/logo-cloud/azure/HD-Insight-Clusters.svg",
        category: "Analytics"
      },
      {
        id: 27,
        title: "Stream Analytics Jobs",
        description: "Real-time analytics on streaming data",
        icon: "/logo-cloud/azure/Stream-Analytics-Jobs.svg",
        category: "Analytics"
      },

      // AI + Machine Learning Services
      {
        id: 28,
        title: "Cognitive Services",
        description: "AI services for vision, speech, language, and decision",
        icon: "/logo-cloud/azure/Cognitive-Services.svg",
        category: "AI + Machine Learning"
      },
      {
        id: 29,
        title: "Bot Services",
        description: "Intelligent serverless bot service",
        icon: "/logo-cloud/azure/Bot-Services.svg",
        category: "AI + Machine Learning"
      },

      // Security Services
      {
        id: 30,
        title: "Security Center",
        description: "Unified security management and threat protection",
        icon: "/logo-cloud/azure/Security-Center.svg",
        category: "Security"
      },
      {
        id: 31,
        title: "Key Vaults",
        description: "Safeguard cryptographic keys and secrets",
        icon: "/logo-cloud/azure/Key-Vaults.svg",
        category: "Security"
      },
      {
        id: 32,
        title: "Azure Active Directory",
        description: "Identity and access management service",
        icon: "/logo-cloud/azure/Azure-Active-Directory.svg",
        category: "Security"
      },

      // Management Services
      {
        id: 33,
        title: "Cost Management",
        description: "Monitor, allocate, and optimize cloud costs",
        icon: "/logo-cloud/azure/Cost-Management.svg",
        category: "Management"
      },
      {
        id: 34,
        title: "Monitor",
        description: "Full observability into applications and infrastructure",
        icon: "/logo-cloud/azure/Monitor.svg",
        category: "Management"
      },
      {
        id: 35,
        title: "Automation Accounts",
        description: "Process automation and configuration management",
        icon: "/logo-cloud/azure/Automation-Accounts.svg",
        category: "Management"
      },

      // Developer Tools
      {
        id: 36,
        title: "Azure DevOps",
        description: "Services for teams to share code, track work, and ship software",
        icon: "/logo-cloud/azure/Azure-DevOps.svg",
        category: "Developer Tools"
      },

      // Integration Services
      {
        id: 37,
        title: "Logic Apps",
        description: "Automate workflows and integrate apps and services",
        icon: "/logo-cloud/azure/Logic-Apps.svg",
        category: "Integration"
      },
      {
        id: 38,
        title: "Service Bus",
        description: "Connect across private and public cloud environments",
        icon: "/logo-cloud/azure/Service-Bus.svg",
        category: "Messaging"
      },
      {
        id: 39,
        title: "Event Hubs",
        description: "Big data streaming platform and event ingestion service",
        icon: "/logo-cloud/azure/Event-Hubs.svg",
        category: "Messaging"
      },

      // IoT Services
      {
        id: 40,
        title: "IoT Hub",
        description: "Connect, monitor, and manage IoT devices",
        icon: "/logo-cloud/azure/IoT-Hub.svg",
        category: "IoT"
      }
    ],
    GCP: [
      // Compute Services
      {
        id: 1,
        title: "Compute Engine",
        description: "Create and run virtual machines on Google's infrastructure",
        icon: "/logo-cloud/gcp_svg/compute_engine.svg",
        category: "Compute"
      },
      {
        id: 2,
        title: "App Engine",
        description: "Platform for building scalable web applications and mobile backends",
        icon: "/logo-cloud/gcp_svg/app_engine.svg",
        category: "Compute"
      },
      {
        id: 3,
        title: "Cloud Functions",
        description: "Event-driven serverless compute platform",
        icon: "/logo-cloud/gcp_svg/cloud_functions.svg",
        category: "Compute"
      },
      {
        id: 4,
        title: "Cloud Run",
        description: "Fully managed compute platform for containerized applications",
        icon: "/logo-cloud/gcp_svg/cloud_run.svg",
        category: "Compute"
      },
      {
        id: 5,
        title: "Batch",
        description: "Fully managed batch processing service",
        icon: "/logo-cloud/gcp_svg/batch.svg",
        category: "Compute"
      },

      // Container Services
      {
        id: 6,
        title: "Google Kubernetes Engine",
        description: "Managed Kubernetes service for running containerized applications",
        icon: "/logo-cloud/gcp_svg/google_kubernetes_engine.svg",
        category: "Containers"
      },
      {
        id: 7,
        title: "Cloud Run for Anthos",
        description: "Serverless container platform built on Kubernetes",
        icon: "/logo-cloud/gcp_svg/cloud_run_for_anthos.svg",
        category: "Containers"
      },
      {
        id: 8,
        title: "Artifact Registry",
        description: "Secure and scalable container image and artifact management",
        icon: "/logo-cloud/gcp_svg/artifact_registry.svg",
        category: "Containers"
      },
      {
        id: 9,
        title: "Container Registry",
        description: "Private container registry service",
        icon: "/logo-cloud/gcp_svg/container_registry.svg",
        category: "Containers"
      },

      // Storage Services
      {
        id: 10,
        title: "Cloud Storage",
        description: "Object storage for companies of all sizes",
        icon: "/logo-cloud/gcp_svg/cloud_storage.svg",
        category: "Storage"
      },
      {
        id: 11,
        title: "Persistent Disk",
        description: "High-performance block storage for VM instances",
        icon: "/logo-cloud/gcp_svg/persistent_disk.svg",
        category: "Storage"
      },
      {
        id: 12,
        title: "Filestore",
        description: "Fully managed NFS file storage service",
        icon: "/logo-cloud/gcp_svg/filestore.svg",
        category: "Storage"
      },
      {
        id: 13,
        title: "Local SSD",
        description: "High-performance local block storage",
        icon: "/logo-cloud/gcp_svg/persistent_disk.svg",
        category: "Storage"
      },

      // Database Services
      {
        id: 14,
        title: "Cloud SQL",
        description: "Fully managed relational databases",
        icon: "/logo-cloud/gcp_svg/cloud_sql.svg",
        category: "Databases"
      },
      {
        id: 15,
        title: "Cloud Spanner",
        description: "Globally distributed, strongly consistent database",
        icon: "/logo-cloud/gcp_svg/cloud_spanner.svg",
        category: "Databases"
      },
      {
        id: 16,
        title: "Firestore",
        description: "NoSQL document database for mobile and web development",
        icon: "/logo-cloud/gcp_svg/firestore.svg",
        category: "Databases"
      },
      {
        id: 17,
        title: "Bigtable",
        description: "NoSQL wide-column database for large analytical workloads",
        icon: "/logo-cloud/gcp_svg/bigtable.svg",
        category: "Databases"
      },
      {
        id: 18,
        title: "Datastore",
        description: "NoSQL document database service",
        icon: "/logo-cloud/gcp_svg/datastore.svg",
        category: "Databases"
      },
      {
        id: 19,
        title: "Memorystore",
        description: "Fully managed in-memory data store service",
        icon: "/logo-cloud/gcp_svg/memorystore.svg",
        category: "Databases"
      },

      // Networking Services
      {
        id: 20,
        title: "Virtual Private Cloud",
        description: "Global, software-defined networking",
        icon: "/logo-cloud/gcp_svg/cloud_nat.svg",
        category: "Networking"
      },
      {
        id: 21,
        title: "Cloud Load Balancing",
        description: "High-performance, scalable load balancing",
        icon: "/logo-cloud/gcp_svg/cloud_load_balancing.svg",
        category: "Networking"
      },
      {
        id: 22,
        title: "Cloud CDN",
        description: "Content delivery network for web and video content",
        icon: "/logo-cloud/gcp_svg/cloud_cdn.svg",
        category: "Networking"
      },
      {
        id: 23,
        title: "Cloud DNS",
        description: "Reliable, resilient, low-latency DNS serving",
        icon: "/logo-cloud/gcp_svg/cloud_dns.svg",
        category: "Networking"
      },
      {
        id: 24,
        title: "Cloud VPN",
        description: "Secure connection between your network and Google Cloud",
        icon: "/logo-cloud/gcp_svg/cloud_vpn.svg",
        category: "Networking"
      },
      {
        id: 25,
        title: "Cloud Interconnect",
        description: "Dedicated network connections to Google Cloud",
        icon: "/logo-cloud/gcp_svg/cloud_interconnect.svg",
        category: "Networking"
      },
      {
        id: 26,
        title: "Cloud NAT",
        description: "Network address translation service",
        icon: "/logo-cloud/gcp_svg/cloud_nat.svg",
        category: "Networking"
      },

      // Analytics Services
      {
        id: 27,
        title: "BigQuery",
        description: "Serverless, highly scalable data warehouse",
        icon: "/logo-cloud/gcp_svg/bigquery.svg",
        category: "Analytics"
      },
      {
        id: 28,
        title: "Dataflow",
        description: "Stream and batch data processing service",
        icon: "/logo-cloud/gcp_svg/dataflow.svg",
        category: "Analytics"
      },
      {
        id: 29,
        title: "Dataproc",
        description: "Managed Spark and Hadoop service",
        icon: "/logo-cloud/gcp_svg/dataproc.svg",
        category: "Analytics"
      },
      {
        id: 30,
        title: "Data Fusion",
        description: "Cloud-native data integration service",
        icon: "/logo-cloud/gcp_svg/cloud_data_fusion.svg",
        category: "Analytics"
      },
      {
        id: 31,
        title: "Dataprep",
        description: "Intelligent data service for visually exploring data",
        icon: "/logo-cloud/gcp_svg/dataprep.svg",
        category: "Analytics"
      },
      {
        id: 32,
        title: "Looker",
        description: "Business intelligence and data platform",
        icon: "/logo-cloud/gcp_svg/Looker.svg",
        category: "Analytics"
      },

      // AI & Machine Learning Services
      {
        id: 33,
        title: "Vertex AI",
        description: "Unified machine learning platform",
        icon: "/logo-cloud/gcp_svg/vertexai.svg",
        category: "AI + Machine Learning"
      },
      {
        id: 34,
        title: "AutoML",
        description: "Custom machine learning models with minimal effort",
        icon: "/logo-cloud/gcp_svg/automl.svg",
        category: "AI + Machine Learning"
      },
      {
        id: 35,
        title: "Cloud Vision API",
        description: "Image analysis and recognition using ML",
        icon: "/logo-cloud/gcp_svg/cloud_vision_api.svg",
        category: "AI + Machine Learning"
      },
      {
        id: 36,
        title: "Cloud Translation API",
        description: "Neural machine translation service",
        icon: "/logo-cloud/gcp_svg/cloud_translation_api.svg",
        category: "AI + Machine Learning"
      },
      {
        id: 37,
        title: "Cloud Natural Language API",
        description: "Natural language understanding service",
        icon: "/logo-cloud/gcp_svg/cloud_natural_language_api.svg",
        category: "AI + Machine Learning"
      },
      {
        id: 38,
        title: "Speech to Text",
        description: "Automatic speech recognition service",
        icon: "/logo-cloud/gcp_svg/speech-to-text.svg",
        category: "AI + Machine Learning"
      },
      {
        id: 39,
        title: "Text to Speech",
        description: "Convert text into natural-sounding speech",
        icon: "/logo-cloud/gcp_svg/text-to-speech.svg",
        category: "AI + Machine Learning"
      },
      {
        id: 40,
        title: "Video Intelligence API",
        description: "Video analysis and understanding service",
        icon: "/logo-cloud/gcp_svg/video_intelligence_api.svg",
        category: "AI + Machine Learning"
      },

      // Security Services
      {
        id: 41,
        title: "Security Command Center",
        description: "Security and risk management platform",
        icon: "/logo-cloud/gcp_svg/security_command_center.svg",
        category: "Security"
      },
      {
        id: 42,
        title: "Identity and Access Management",
        description: "Fine-grained access control and visibility",
        icon: "/logo-cloud/gcp_svg/identity_and_access_management.svg",
        category: "Security"
      },
      {
        id: 43,
        title: "Cloud Armor",
        description: "DDoS protection and WAF service",
        icon: "/logo-cloud/gcp_svg/cloud_armor.svg",
        category: "Security"
      },
      {
        id: 44,
        title: "Secret Manager",
        description: "Store and manage sensitive data securely",
        icon: "/logo-cloud/gcp_svg/secret_manager.svg",
        category: "Security"
      },
      {
        id: 45,
        title: "Key Management Service",
        description: "Cryptographic key management service",
        icon: "/logo-cloud/gcp_svg/key_management_service.svg",
        category: "Security"
      },

      // Management & Monitoring Services
      {
        id: 46,
        title: "Cloud Monitoring",
        description: "Infrastructure and application monitoring service",
        icon: "/logo-cloud/gcp_svg/cloud_monitoring.svg",
        category: "Management"
      },
      {
        id: 47,
        title: "Cloud Logging",
        description: "Real-time log management and analysis",
        icon: "/logo-cloud/gcp_svg/cloud_logging.svg",
        category: "Management"
      },
      {
        id: 48,
        title: "Error Reporting",
        description: "Real-time error reporting and alerting",
        icon: "/logo-cloud/gcp_svg/error_reporting.svg",
        category: "Management"
      },
      {
        id: 49,
        title: "Cloud Profiler",
        description: "Continuous profiling of production applications",
        icon: "/logo-cloud/gcp_svg/profiler.svg",
        category: "Management"
      },
      {
        id: 50,
        title: "Cloud Trace",
        description: "Distributed tracing system",
        icon: "/logo-cloud/gcp_svg/trace.svg",
        category: "Management"
      },

      // Developer Tools
      {
        id: 51,
        title: "Cloud Build",
        description: "Continuous integration and delivery platform",
        icon: "/logo-cloud/gcp_svg/cloud_build.svg",
        category: "Developer Tools"
      },
      {
        id: 52,
        title: "Cloud Shell",
        description: "Browser-based shell with built-in tools",
        icon: "/logo-cloud/gcp_svg/cloud_shell.svg",
        category: "Developer Tools"
      },
      {
        id: 53,
        title: "Cloud Code",
        description: "IDE extensions for cloud-native development",
        icon: "/logo-cloud/gcp_svg/cloud_code.svg",
        category: "Developer Tools"
      },

      // API Services
      {
        id: 54,
        title: "Cloud Endpoints",
        description: "API management, monitoring, and security",
        icon: "/logo-cloud/gcp_svg/cloud_endpoints.svg",
        category: "API"
      },
      {
        id: 55,
        title: "Apigee API Platform",
        description: "Full lifecycle API management platform",
        icon: "/logo-cloud/gcp_svg/apigee_api_platform.svg",
        category: "API"
      },

      // IoT Services
      {
        id: 56,
        title: "IoT Core",
        description: "Secure device connection and management",
        icon: "/logo-cloud/gcp_svg/iot_core.svg",
        category: "IoT"
      },

      // Additional Popular Services
      {
        id: 57,
        title: "Cloud Scheduler",
        description: "Fully managed cron job service",
        icon: "/logo-cloud/gcp_svg/cloud_scheduler.svg",
        category: "Management"
      },
      {
        id: 58,
        title: "Cloud Tasks",
        description: "Asynchronous task execution service",
        icon: "/logo-cloud/gcp_svg/cloud_tasks.svg",
        category: "Management"
      },
      {
        id: 59,
        title: "Pub/Sub",
        description: "Asynchronous messaging service",
        icon: "/logo-cloud/gcp_svg/pubsub.svg",
        category: "Messaging"
      },
      {
        id: 60,
        title: "Workflows",
        description: "Orchestrate Google Cloud and HTTP-based API services",
        icon: "/logo-cloud/gcp_svg/workflows.svg",
        category: "Management"
      }
    ]
  };

  // Popular services for each provider (most commonly used) - 12 services each for 3 full rows
  const popularServices = {
    AWS: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 16], // EC2, Lambda, S3, RDS, DynamoDB, EKS, SageMaker, API Gateway, Redshift, CloudFront, VPC, CloudWatch
    Azure: [1, 2, 3, 6, 10, 11, 16, 19, 20, 24, 28, 30], // Virtual Machines, App Services, Function Apps, Storage, SQL Database, Cosmos DB, Kubernetes, Virtual Networks, Load Balancers, Synapse, Cognitive Services, Security Center
    GCP: [1, 3, 4, 6, 10, 14, 20, 21, 27, 33, 41, 59] // Compute Engine, Cloud Functions, Cloud Run, GKE, Cloud Storage, Cloud SQL, VPC, Load Balancing, BigQuery, Vertex AI, Security Command Center, Pub/Sub
  };

  const products = allProducts[selectedProvider as keyof typeof allProducts] || [];

  // Filter products based on search query and selected category
  const filteredProducts = products.filter(product => {
    const matchesSearch = 
      product.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      product.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      product.category.toLowerCase().includes(searchQuery.toLowerCase());
    
    // If there's a search query, show all matching results regardless of category
    if (searchQuery.trim()) {
      return matchesSearch;
    }
    
    // If no search query, filter by category as usual
    const matchesCategory = 
      selectedCategory === "Popular" 
        ? popularServices[selectedProvider as keyof typeof popularServices]?.includes(product.id)
        : product.category === selectedCategory;
    
    return matchesCategory;
  });

  return (
    <>
      {filteredProducts.map((product, key) => (
        <motion.div
          key={product.id}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ 
            duration: 0.4, 
            delay: key * 0.1
          }}
          whileHover={{ 
            y: -4,
            transition: { duration: 0.3 }
          }}
          className="group relative overflow-hidden rounded-xl bg-white hover:shadow-lg transition-all duration-300 border border-[#e5e7eb] flex flex-col h-full"
        >
          {/* Header with Icon */}
          <div className="relative p-4 pb-3">
            <div className="flex items-start justify-between mb-3">
              <div className="w-12 h-12 rounded-lg bg-[#f8f9fa] flex items-center justify-center text-xl">
                {product.icon.startsWith('/') ? (
                  <Image
                    src={product.icon}
                    alt={product.title}
                    width={32}
                    height={32}
                    className="w-8 h-8 object-contain"
                  />
                ) : (
                  product.icon
                )}
              </div>
            </div>
            
            <h3 className="text-lg font-bold text-[#1e2a4a] mb-2">
              {product.title}
            </h3>
            
            <p className="text-sm text-[#6b7a99] leading-relaxed">
              {product.description}
            </p>
          </div>

          {/* Category Section */}
          <div className="px-4 pb-3">
            <h4 className="text-sm font-semibold text-[#1e2a4a] mb-2 flex items-center">
              <span className="w-2 h-2 rounded-full bg-[#1e2a4a] mr-2"></span>
              Category
            </h4>
            <div className="flex flex-wrap gap-2 mb-3">
              <span className="px-3 py-1 rounded-full bg-[#f8f9fa] text-[#6b7a99] text-xs font-medium border border-[#e5e7eb]">
                {product.category}
              </span>
            </div>
          </div>

          {/* Action Button */}
          <div className="px-4 pb-4 mt-auto">
            <motion.button 
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className="w-full py-3 px-4 rounded-lg text-white font-semibold transition-all duration-300 bg-[#1e2a4a] hover:bg-[#2d3a5a]"
              onClick={() => onAddToEstimate?.(product)}
            >
              Add to estimate
            </motion.button>
          </div>
        </motion.div>
      ))}
    </>
  );
};

export default SolutionScenarios;
