/**
 * Microservices Patterns
 * Enterprise patterns for distributed systems and service architecture
 */

import type { Pattern } from '../types';

export const microservicesPatterns: Pattern[] = [
  {
    id: 'saga-choreography',
    name: 'Saga (Choreography)',
    category: 'microservices',
    description: 'A sequence of local transactions where each service publishes events that trigger the next step. No central coordinator - services react to events autonomously.',
    whenToUse: [
      'Distributed transactions across multiple services',
      'Services are loosely coupled and independently deployable',
      'Simple workflows with few steps',
      'High availability is critical',
      'Teams prefer decentralized control'
    ],
    cloudImplementations: [
      {
        provider: 'gcp',
        services: ['Pub/Sub', 'Cloud Run', 'Firestore', 'Cloud Functions'],
        description: 'Services communicate via Pub/Sub topics, each maintaining local state in Firestore',
        iconKeys: ['pubsub', 'cloud_run', 'firestore', 'cloud_functions']
      },
      {
        provider: 'aws',
        services: ['SNS', 'SQS', 'Lambda', 'DynamoDB', 'EventBridge'],
        description: 'Event-driven saga using SNS/SQS for messaging, DynamoDB for state, EventBridge for routing',
        iconKeys: ['sns', 'sqs', 'lambda', 'dynamodb', 'eventbridge']
      },
      {
        provider: 'azure',
        services: ['Service Bus', 'Functions', 'Cosmos DB', 'Event Grid'],
        description: 'Azure Functions react to Service Bus messages, state in Cosmos DB',
        iconKeys: ['azure_service_bus', 'azure_functions', 'cosmos_db', 'azure_event_grid']
      }
    ],
    components: [
      { name: 'Order Service', role: 'Initiator', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'Payment Service', role: 'Participant', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'Inventory Service', role: 'Participant', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'Event Bus', role: 'Messaging', serviceKey: 'pubsub', provider: 'gcp' },
      { name: 'State Store', role: 'Persistence', serviceKey: 'firestore', provider: 'gcp' }
    ],
    connections: [
      { from: 'cloud_run', to: 'pubsub', label: 'OrderCreated' },
      { from: 'pubsub', to: 'cloud_run', label: 'PaymentProcessed' },
      { from: 'cloud_run', to: 'firestore', label: 'update state' }
    ],
    tradeoffs: [
      { advantage: 'Highly decoupled services', disadvantage: 'Difficult to understand overall flow' },
      { advantage: 'No single point of failure', disadvantage: 'Complex error handling and compensation' },
      { advantage: 'Each service is autonomous', disadvantage: 'Debugging distributed transactions is hard' },
      { advantage: 'Easy to add new participants', disadvantage: 'Risk of cyclic dependencies' }
    ],
    relatedPatterns: ['saga-orchestration', 'event-sourcing', 'domain-events'],
    diagramType: 'sequence',
    tags: ['microservices', 'transactions', 'events', 'distributed']
  },
  {
    id: 'saga-orchestration',
    name: 'Saga (Orchestration)',
    category: 'microservices',
    description: 'A central orchestrator coordinates the saga by telling participants what to do. The orchestrator maintains the state and handles compensation logic.',
    whenToUse: [
      'Complex workflows with many steps',
      'Need visibility into transaction state',
      'Centralized error handling required',
      'Business process is well-defined',
      'Easier debugging and monitoring needed'
    ],
    cloudImplementations: [
      {
        provider: 'gcp',
        services: ['Cloud Workflows', 'Cloud Run', 'Cloud Tasks', 'Firestore'],
        description: 'Cloud Workflows orchestrates services, Cloud Tasks for reliable execution, Firestore for state',
        iconKeys: ['cloud_run', 'firestore']
      },
      {
        provider: 'aws',
        services: ['Step Functions', 'Lambda', 'SQS', 'DynamoDB'],
        description: 'Step Functions state machine orchestrates Lambda functions with DynamoDB for persistence',
        iconKeys: ['step_functions', 'lambda', 'sqs', 'dynamodb']
      },
      {
        provider: 'azure',
        services: ['Durable Functions', 'Logic Apps', 'Service Bus', 'Cosmos DB'],
        description: 'Durable Functions or Logic Apps orchestrate the workflow with Cosmos DB state',
        iconKeys: ['azure_functions', 'azure_service_bus', 'cosmos_db']
      }
    ],
    components: [
      { name: 'Orchestrator', role: 'Coordinator', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'Order Service', role: 'Participant', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'Payment Service', role: 'Participant', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'Shipping Service', role: 'Participant', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'Saga State', role: 'Persistence', serviceKey: 'firestore', provider: 'gcp' }
    ],
    connections: [
      { from: 'cloud_run', to: 'cloud_run', label: 'command' },
      { from: 'cloud_run', to: 'firestore', label: 'save state' }
    ],
    tradeoffs: [
      { advantage: 'Clear transaction flow', disadvantage: 'Single point of failure (orchestrator)' },
      { advantage: 'Centralized error handling', disadvantage: 'Tight coupling to orchestrator' },
      { advantage: 'Easy to monitor and debug', disadvantage: 'Orchestrator can become bottleneck' },
      { advantage: 'Compensation logic in one place', disadvantage: 'More complex orchestrator code' }
    ],
    relatedPatterns: ['saga-choreography', 'event-sourcing'],
    diagramType: 'sequence',
    tags: ['microservices', 'transactions', 'orchestration', 'workflow']
  },
  {
    id: 'cqrs',
    name: 'CQRS (Command Query Responsibility Segregation)',
    category: 'microservices',
    description: 'Separates read and write operations into different models. Commands modify state, queries retrieve data. Each can be optimized independently.',
    whenToUse: [
      'Read and write workloads have different scaling needs',
      'Complex queries on read side',
      'Different teams handle read vs write logic',
      'Need to optimize read performance separately',
      'Event sourcing is being used'
    ],
    cloudImplementations: [
      {
        provider: 'gcp',
        services: ['Cloud Run', 'Cloud SQL', 'BigQuery', 'Pub/Sub', 'Memorystore'],
        description: 'Write model to Cloud SQL, read model to BigQuery via Pub/Sub sync, Memorystore for caching',
        iconKeys: ['cloud_run', 'cloud_sql', 'bigquery', 'pubsub', 'memorystore']
      },
      {
        provider: 'aws',
        services: ['Lambda', 'RDS', 'DynamoDB', 'ElastiCache', 'Kinesis'],
        description: 'Write to RDS, read from DynamoDB (optimized for queries), sync via Kinesis',
        iconKeys: ['lambda', 'rds', 'dynamodb', 'elasticache', 'kinesis']
      },
      {
        provider: 'azure',
        services: ['Functions', 'Azure SQL', 'Cosmos DB', 'Azure Cache', 'Event Hubs'],
        description: 'Write to Azure SQL, read from Cosmos DB, sync via Event Hubs',
        iconKeys: ['azure_functions', 'azure_sql', 'cosmos_db', 'azure_cache', 'azure_event_hub']
      }
    ],
    components: [
      { name: 'Command API', role: 'Write operations', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'Query API', role: 'Read operations', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'Write Database', role: 'Transactional store', serviceKey: 'cloud_sql', provider: 'gcp' },
      { name: 'Read Database', role: 'Query-optimized store', serviceKey: 'bigquery', provider: 'gcp' },
      { name: 'Sync Bus', role: 'Data synchronization', serviceKey: 'pubsub', provider: 'gcp' },
      { name: 'Cache', role: 'Read performance', serviceKey: 'memorystore', provider: 'gcp' }
    ],
    connections: [
      { from: 'cloud_run', to: 'cloud_sql', label: 'write' },
      { from: 'cloud_sql', to: 'pubsub', label: 'CDC events' },
      { from: 'pubsub', to: 'bigquery', label: 'sync' },
      { from: 'cloud_run', to: 'memorystore', label: 'cache lookup' },
      { from: 'cloud_run', to: 'bigquery', label: 'query' }
    ],
    tradeoffs: [
      { advantage: 'Independent scaling of read/write', disadvantage: 'Eventual consistency between models' },
      { advantage: 'Optimized query performance', disadvantage: 'Increased complexity and infrastructure' },
      { advantage: 'Simpler domain models', disadvantage: 'Data synchronization challenges' },
      { advantage: 'Better separation of concerns', disadvantage: 'More code to maintain' }
    ],
    relatedPatterns: ['event-sourcing', 'domain-events'],
    diagramType: 'component',
    tags: ['microservices', 'read-write', 'scaling', 'performance']
  },
  {
    id: 'event-sourcing',
    name: 'Event Sourcing',
    category: 'microservices',
    description: 'Stores the state of an application as a sequence of events rather than current state. The current state is derived by replaying events.',
    whenToUse: [
      'Full audit trail required',
      'Need to reconstruct past states',
      'Complex domain with many state transitions',
      'Temporal queries needed',
      'Debugging requires understanding state changes'
    ],
    cloudImplementations: [
      {
        provider: 'gcp',
        services: ['Pub/Sub', 'BigQuery', 'Cloud Run', 'Bigtable', 'Firestore'],
        description: 'Events stored in Bigtable or BigQuery, projections in Firestore, Pub/Sub for distribution',
        iconKeys: ['pubsub', 'bigquery', 'cloud_run', 'bigtable', 'firestore']
      },
      {
        provider: 'aws',
        services: ['Kinesis', 'DynamoDB', 'S3', 'Lambda', 'Timestream'],
        description: 'Events in Kinesis/DynamoDB streams, archived to S3, projections via Lambda',
        iconKeys: ['kinesis', 'dynamodb', 's3', 'lambda']
      },
      {
        provider: 'azure',
        services: ['Event Hubs', 'Cosmos DB', 'Blob Storage', 'Functions', 'Time Series Insights'],
        description: 'Events in Event Hubs, stored in Cosmos DB with change feed for projections',
        iconKeys: ['azure_event_hub', 'cosmos_db', 'blob_storage', 'azure_functions']
      }
    ],
    components: [
      { name: 'Command Handler', role: 'Process commands', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'Event Store', role: 'Append-only log', serviceKey: 'bigtable', provider: 'gcp' },
      { name: 'Event Bus', role: 'Distribution', serviceKey: 'pubsub', provider: 'gcp' },
      { name: 'Projector', role: 'Build read models', serviceKey: 'cloud_functions', provider: 'gcp' },
      { name: 'Read Model', role: 'Query store', serviceKey: 'firestore', provider: 'gcp' }
    ],
    connections: [
      { from: 'cloud_run', to: 'bigtable', label: 'append event' },
      { from: 'bigtable', to: 'pubsub', label: 'publish' },
      { from: 'pubsub', to: 'cloud_functions', label: 'project' },
      { from: 'cloud_functions', to: 'firestore', label: 'update' }
    ],
    tradeoffs: [
      { advantage: 'Complete audit history', disadvantage: 'Event schema evolution is complex' },
      { advantage: 'Time-travel debugging', disadvantage: 'Eventual consistency for reads' },
      { advantage: 'Natural fit with CQRS', disadvantage: 'Rebuilding projections can be slow' },
      { advantage: 'No data loss', disadvantage: 'Storage costs for all events' }
    ],
    relatedPatterns: ['cqrs', 'domain-events', 'saga-choreography'],
    diagramType: 'sequence',
    tags: ['microservices', 'events', 'audit', 'history']
  },
  {
    id: 'circuit-breaker',
    name: 'Circuit Breaker',
    category: 'microservices',
    description: 'Prevents cascading failures by failing fast when a downstream service is unavailable. Has three states: Closed (normal), Open (failing fast), Half-Open (testing recovery).',
    whenToUse: [
      'Calling unreliable external services',
      'Preventing cascade failures',
      'Need graceful degradation',
      'High availability is critical',
      'Network issues are common'
    ],
    cloudImplementations: [
      {
        provider: 'gcp',
        services: ['Cloud Run', 'Cloud Armor', 'Traffic Director', 'Memorystore'],
        description: 'Traffic Director provides circuit breaking, Cloud Armor for rate limiting, Memorystore for state',
        iconKeys: ['cloud_run', 'cloud_armor', 'memorystore']
      },
      {
        provider: 'aws',
        services: ['App Mesh', 'Lambda', 'ElastiCache', 'CloudWatch'],
        description: 'App Mesh with Envoy provides circuit breaking, ElastiCache for shared state',
        iconKeys: ['lambda', 'elasticache', 'cloudwatch']
      },
      {
        provider: 'azure',
        services: ['API Management', 'Functions', 'Azure Cache', 'Application Insights'],
        description: 'API Management policies for circuit breaking, Azure Cache for state tracking',
        iconKeys: ['azure_api_management', 'azure_functions', 'azure_cache']
      }
    ],
    components: [
      { name: 'Client Service', role: 'Caller', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'Circuit Breaker', role: 'Resilience', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'Target Service', role: 'Downstream', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'State Cache', role: 'Circuit state', serviceKey: 'memorystore', provider: 'gcp' },
      { name: 'Fallback', role: 'Degraded response', serviceKey: 'cloud_storage', provider: 'gcp' }
    ],
    connections: [
      { from: 'cloud_run', to: 'memorystore', label: 'check state' },
      { from: 'cloud_run', to: 'cloud_run', label: 'if closed' },
      { from: 'cloud_run', to: 'cloud_storage', label: 'if open (fallback)' }
    ],
    tradeoffs: [
      { advantage: 'Prevents cascade failures', disadvantage: 'May reject valid requests during open state' },
      { advantage: 'Allows system to recover', disadvantage: 'Requires proper threshold tuning' },
      { advantage: 'Fails fast', disadvantage: 'Additional complexity in client code' },
      { advantage: 'Graceful degradation', disadvantage: 'Need fallback strategies' }
    ],
    relatedPatterns: ['bulkhead', 'retry'],
    diagramType: 'flow',
    tags: ['microservices', 'resilience', 'fault-tolerance', 'availability']
  },
  {
    id: 'bulkhead',
    name: 'Bulkhead',
    category: 'microservices',
    description: 'Isolates elements of an application into pools so that if one fails, the others continue to function. Named after ship compartments that prevent flooding.',
    whenToUse: [
      'Need to isolate critical from non-critical workloads',
      'Different SLAs for different features',
      'Resource-intensive operations that could starve others',
      'Multi-tenant systems',
      'Preventing noisy neighbor problems'
    ],
    cloudImplementations: [
      {
        provider: 'gcp',
        services: ['GKE', 'Cloud Run', 'Compute Engine', 'Cloud Load Balancing'],
        description: 'Separate GKE node pools or Cloud Run services per workload type, isolated namespaces',
        iconKeys: ['gke', 'cloud_run', 'compute_engine', 'cloud_load_balancing']
      },
      {
        provider: 'aws',
        services: ['EKS', 'ECS', 'Lambda', 'ALB'],
        description: 'Separate EKS node groups, ECS capacity providers, or Lambda reserved concurrency',
        iconKeys: ['eks', 'ecs', 'lambda', 'alb']
      },
      {
        provider: 'azure',
        services: ['AKS', 'Container Apps', 'Functions', 'Application Gateway'],
        description: 'AKS node pools, Container Apps with separate environments, Functions with execution limits',
        iconKeys: ['aks', 'azure_container_apps', 'azure_functions', 'azure_app_gateway']
      }
    ],
    components: [
      { name: 'Load Balancer', role: 'Traffic distribution', serviceKey: 'cloud_load_balancing', provider: 'gcp' },
      { name: 'Critical Pool', role: 'High priority', serviceKey: 'gke', provider: 'gcp' },
      { name: 'Standard Pool', role: 'Normal priority', serviceKey: 'gke', provider: 'gcp' },
      { name: 'Background Pool', role: 'Low priority', serviceKey: 'cloud_run', provider: 'gcp' }
    ],
    connections: [
      { from: 'cloud_load_balancing', to: 'gke', label: 'critical traffic' },
      { from: 'cloud_load_balancing', to: 'cloud_run', label: 'background' }
    ],
    tradeoffs: [
      { advantage: 'Fault isolation', disadvantage: 'Increased resource costs' },
      { advantage: 'Predictable performance', disadvantage: 'Resource underutilization possible' },
      { advantage: 'Different SLAs per pool', disadvantage: 'More complex deployment' },
      { advantage: 'Prevents resource starvation', disadvantage: 'Requires capacity planning' }
    ],
    relatedPatterns: ['circuit-breaker'],
    diagramType: 'component',
    tags: ['microservices', 'resilience', 'isolation', 'multi-tenant']
  },
  {
    id: 'api-gateway',
    name: 'API Gateway',
    category: 'microservices',
    description: 'A single entry point for all client requests. Handles cross-cutting concerns like authentication, rate limiting, request routing, and protocol translation.',
    whenToUse: [
      'Multiple microservices need unified API',
      'Cross-cutting concerns (auth, logging, rate limiting)',
      'Different clients need different APIs (BFF pattern)',
      'Protocol translation required',
      'Centralized API management needed'
    ],
    cloudImplementations: [
      {
        provider: 'gcp',
        services: ['Apigee', 'Cloud Endpoints', 'API Gateway', 'Cloud Load Balancing', 'Cloud Armor'],
        description: 'Apigee for full API management, Cloud Endpoints for simpler cases, Cloud Armor for security',
        iconKeys: ['apigee', 'api_gateway', 'cloud_load_balancing', 'cloud_armor']
      },
      {
        provider: 'aws',
        services: ['API Gateway', 'AppSync', 'ALB', 'WAF', 'CloudFront'],
        description: 'API Gateway for REST/WebSocket, AppSync for GraphQL, CloudFront for edge caching',
        iconKeys: ['api_gateway', 'alb', 'waf', 'cloudfront']
      },
      {
        provider: 'azure',
        services: ['API Management', 'Application Gateway', 'Front Door', 'WAF'],
        description: 'Azure API Management for full features, Application Gateway for simpler routing',
        iconKeys: ['azure_api_management', 'azure_app_gateway', 'azure_front_door', 'azure_waf']
      }
    ],
    components: [
      { name: 'CDN', role: 'Edge caching', serviceKey: 'cloud_cdn', provider: 'gcp' },
      { name: 'WAF', role: 'Security', serviceKey: 'cloud_armor', provider: 'gcp' },
      { name: 'API Gateway', role: 'Routing & policies', serviceKey: 'apigee', provider: 'gcp' },
      { name: 'Service A', role: 'Backend', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'Service B', role: 'Backend', serviceKey: 'cloud_run', provider: 'gcp' }
    ],
    connections: [
      { from: 'cloud_cdn', to: 'cloud_armor', label: 'filter' },
      { from: 'cloud_armor', to: 'apigee', label: 'route' },
      { from: 'apigee', to: 'cloud_run', label: 'proxy' }
    ],
    tradeoffs: [
      { advantage: 'Single entry point', disadvantage: 'Can become bottleneck' },
      { advantage: 'Centralized cross-cutting concerns', disadvantage: 'Single point of failure' },
      { advantage: 'Simplifies client integration', disadvantage: 'Additional network hop' },
      { advantage: 'Easy versioning and deprecation', disadvantage: 'Gateway becomes complex over time' }
    ],
    relatedPatterns: ['service-mesh', 'bff'],
    diagramType: 'component',
    tags: ['microservices', 'api', 'gateway', 'security']
  },
  {
    id: 'service-mesh',
    name: 'Service Mesh',
    category: 'microservices',
    description: 'A dedicated infrastructure layer for service-to-service communication. Handles load balancing, encryption, observability, and traffic management via sidecar proxies.',
    whenToUse: [
      'Many microservices with complex networking',
      'Need mTLS between all services',
      'Advanced traffic management (canary, A/B)',
      'Consistent observability across services',
      'Zero-trust security model'
    ],
    cloudImplementations: [
      {
        provider: 'gcp',
        services: ['GKE with Istio', 'Anthos Service Mesh', 'Traffic Director', 'Cloud Trace'],
        description: 'Anthos Service Mesh or managed Istio on GKE, Traffic Director for hybrid',
        iconKeys: ['gke', 'cloud_trace']
      },
      {
        provider: 'aws',
        services: ['App Mesh', 'EKS', 'X-Ray', 'CloudWatch'],
        description: 'AWS App Mesh with Envoy sidecars on EKS, X-Ray for distributed tracing',
        iconKeys: ['eks', 'cloudwatch']
      },
      {
        provider: 'azure',
        services: ['AKS with Istio', 'Open Service Mesh', 'Application Insights'],
        description: 'Istio or Open Service Mesh on AKS with Application Insights integration',
        iconKeys: ['aks']
      }
    ],
    components: [
      { name: 'Control Plane', role: 'Configuration', serviceKey: 'gke', provider: 'gcp' },
      { name: 'Service A + Sidecar', role: 'Workload', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'Service B + Sidecar', role: 'Workload', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'Observability', role: 'Monitoring', serviceKey: 'cloud_trace', provider: 'gcp' }
    ],
    connections: [
      { from: 'gke', to: 'cloud_run', label: 'configure' },
      { from: 'cloud_run', to: 'cloud_run', label: 'mTLS' },
      { from: 'cloud_run', to: 'cloud_trace', label: 'telemetry' }
    ],
    tradeoffs: [
      { advantage: 'Automatic mTLS', disadvantage: 'Resource overhead (sidecars)' },
      { advantage: 'Advanced traffic control', disadvantage: 'Steep learning curve' },
      { advantage: 'Consistent observability', disadvantage: 'Increased latency' },
      { advantage: 'Language-agnostic', disadvantage: 'Operational complexity' }
    ],
    relatedPatterns: ['api-gateway', 'circuit-breaker'],
    diagramType: 'component',
    tags: ['microservices', 'mesh', 'mtls', 'observability']
  },
  {
    id: 'strangler-fig',
    name: 'Strangler Fig',
    category: 'microservices',
    description: 'Gradually migrate a legacy system by incrementally replacing functionality with new services. The legacy system is "strangled" over time until it can be decommissioned.',
    whenToUse: [
      'Migrating from monolith to microservices',
      'Cannot do big-bang replacement',
      'Need to minimize risk during migration',
      'Legacy system is still serving traffic',
      'Gradual modernization preferred'
    ],
    cloudImplementations: [
      {
        provider: 'gcp',
        services: ['Cloud Load Balancing', 'Cloud Run', 'Compute Engine', 'Traffic Director'],
        description: 'Load balancer routes traffic to legacy (Compute Engine) or new (Cloud Run) based on path/header',
        iconKeys: ['cloud_load_balancing', 'cloud_run', 'compute_engine']
      },
      {
        provider: 'aws',
        services: ['ALB', 'Lambda', 'EC2', 'Route 53'],
        description: 'ALB path-based routing between EC2 (legacy) and Lambda/ECS (new)',
        iconKeys: ['alb', 'lambda', 'ec2', 'route53']
      },
      {
        provider: 'azure',
        services: ['Application Gateway', 'Functions', 'Virtual Machines', 'Traffic Manager'],
        description: 'Application Gateway routes between VMs (legacy) and Functions/Container Apps (new)',
        iconKeys: ['azure_app_gateway', 'azure_functions', 'azure_vm']
      }
    ],
    components: [
      { name: 'Router/Facade', role: 'Traffic split', serviceKey: 'cloud_load_balancing', provider: 'gcp' },
      { name: 'Legacy System', role: 'Old functionality', serviceKey: 'compute_engine', provider: 'gcp' },
      { name: 'New Service A', role: 'Migrated feature', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'New Service B', role: 'Migrated feature', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'Shared Database', role: 'Data (transitional)', serviceKey: 'cloud_sql', provider: 'gcp' }
    ],
    connections: [
      { from: 'cloud_load_balancing', to: 'compute_engine', label: '/legacy/*' },
      { from: 'cloud_load_balancing', to: 'cloud_run', label: '/api/v2/*' },
      { from: 'cloud_run', to: 'cloud_sql', label: 'data' },
      { from: 'compute_engine', to: 'cloud_sql', label: 'data' }
    ],
    tradeoffs: [
      { advantage: 'Low risk migration', disadvantage: 'Longer migration timeline' },
      { advantage: 'Continuous delivery of value', disadvantage: 'Running two systems in parallel' },
      { advantage: 'Easy rollback', disadvantage: 'Increased operational complexity' },
      { advantage: 'Gradual team learning', disadvantage: 'Data synchronization challenges' }
    ],
    relatedPatterns: ['anti-corruption-layer', 'api-gateway'],
    diagramType: 'component',
    tags: ['microservices', 'migration', 'legacy', 'modernization']
  }
];

export default microservicesPatterns;
