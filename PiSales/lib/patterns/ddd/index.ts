/**
 * Domain-Driven Design (DDD) Patterns
 * Enterprise patterns for domain modeling and bounded contexts
 */

import type { Pattern } from '../types';

export const dddPatterns: Pattern[] = [
  {
    id: 'bounded-context',
    name: 'Bounded Context',
    category: 'ddd',
    description: 'A boundary within which a particular domain model is defined and applicable. Each bounded context has its own ubiquitous language and can be implemented as a separate microservice.',
    whenToUse: [
      'Multiple teams working on different parts of a large system',
      'Different business domains with their own terminology',
      'Need to isolate changes within specific areas',
      'Legacy system modernization with clear boundaries',
      'When the same term means different things in different contexts'
    ],
    cloudImplementations: [
      {
        provider: 'gcp',
        services: ['Cloud Run', 'GKE', 'Cloud SQL', 'Pub/Sub', 'Cloud Spanner'],
        description: 'Each bounded context as a Cloud Run service or GKE deployment with its own database schema',
        iconKeys: ['cloud_run', 'gke', 'cloud_sql', 'pubsub', 'cloud_spanner']
      },
      {
        provider: 'aws',
        services: ['ECS', 'EKS', 'RDS', 'SNS/SQS', 'Aurora'],
        description: 'Each bounded context as an ECS service or EKS deployment with dedicated RDS instance',
        iconKeys: ['ecs', 'eks', 'rds', 'sns', 'sqs', 'aurora']
      },
      {
        provider: 'azure',
        services: ['Container Apps', 'AKS', 'Azure SQL', 'Service Bus', 'Cosmos DB'],
        description: 'Each bounded context as a Container App or AKS deployment with Azure SQL or Cosmos DB',
        iconKeys: ['azure_container_apps', 'aks', 'azure_sql', 'azure_service_bus', 'cosmos_db']
      }
    ],
    components: [
      { name: 'API Gateway', role: 'Entry point', serviceKey: 'api_gateway', provider: 'gcp' },
      { name: 'Context Service', role: 'Business logic', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'Context Database', role: 'Data persistence', serviceKey: 'cloud_sql', provider: 'gcp' },
      { name: 'Event Bus', role: 'Inter-context communication', serviceKey: 'pubsub', provider: 'gcp' }
    ],
    connections: [
      { from: 'api_gateway', to: 'cloud_run', label: 'routes requests' },
      { from: 'cloud_run', to: 'cloud_sql', label: 'persists data' },
      { from: 'cloud_run', to: 'pubsub', label: 'publishes events' }
    ],
    tradeoffs: [
      { advantage: 'Clear ownership and team autonomy', disadvantage: 'Increased operational complexity' },
      { advantage: 'Independent deployments', disadvantage: 'Data consistency challenges across contexts' },
      { advantage: 'Technology flexibility per context', disadvantage: 'Potential code duplication' },
      { advantage: 'Easier to reason about', disadvantage: 'Requires upfront domain analysis' }
    ],
    relatedPatterns: ['anti-corruption-layer', 'context-mapping', 'shared-kernel'],
    diagramType: 'c4',
    tags: ['ddd', 'microservices', 'team-topology', 'domain-modeling']
  },
  {
    id: 'aggregate',
    name: 'Aggregate',
    category: 'ddd',
    description: 'A cluster of domain objects that can be treated as a single unit for data changes. Each aggregate has a root entity that controls access to the aggregate.',
    whenToUse: [
      'Need to enforce consistency boundaries',
      'Complex domain with multiple related entities',
      'Concurrent access to data requires careful handling',
      'Business invariants span multiple objects',
      'Need to optimize for transactional consistency'
    ],
    cloudImplementations: [
      {
        provider: 'gcp',
        services: ['Cloud Run', 'Firestore', 'Cloud Spanner', 'Memorystore'],
        description: 'Aggregate stored in Firestore documents or Spanner with caching in Memorystore',
        iconKeys: ['cloud_run', 'firestore', 'cloud_spanner', 'memorystore']
      },
      {
        provider: 'aws',
        services: ['Lambda', 'DynamoDB', 'ElastiCache', 'Aurora'],
        description: 'Aggregate stored in DynamoDB with single-table design or Aurora for complex queries',
        iconKeys: ['lambda', 'dynamodb', 'elasticache', 'aurora']
      },
      {
        provider: 'azure',
        services: ['Functions', 'Cosmos DB', 'Azure Cache', 'Azure SQL'],
        description: 'Aggregate stored in Cosmos DB with partition key strategy for consistency',
        iconKeys: ['azure_functions', 'cosmos_db', 'azure_cache', 'azure_sql']
      }
    ],
    components: [
      { name: 'Aggregate Service', role: 'Business logic', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'Aggregate Store', role: 'Persistence', serviceKey: 'firestore', provider: 'gcp' },
      { name: 'Cache Layer', role: 'Performance', serviceKey: 'memorystore', provider: 'gcp' }
    ],
    connections: [
      { from: 'cloud_run', to: 'memorystore', label: 'cache lookup' },
      { from: 'cloud_run', to: 'firestore', label: 'persist aggregate' }
    ],
    tradeoffs: [
      { advantage: 'Strong consistency within aggregate', disadvantage: 'Eventual consistency between aggregates' },
      { advantage: 'Clear transaction boundaries', disadvantage: 'May require aggregate redesign for performance' },
      { advantage: 'Simplified concurrency control', disadvantage: 'Large aggregates can be bottlenecks' }
    ],
    relatedPatterns: ['domain-events', 'event-sourcing'],
    diagramType: 'component',
    tags: ['ddd', 'consistency', 'transactional', 'domain-modeling']
  },
  {
    id: 'domain-events',
    name: 'Domain Events',
    category: 'ddd',
    description: 'Captures something important that happened in the domain. Domain events enable loose coupling between aggregates and bounded contexts.',
    whenToUse: [
      'Need to notify other parts of the system about changes',
      'Implementing eventual consistency between aggregates',
      'Audit trail or history tracking required',
      'Triggering side effects after domain operations',
      'Integration with external systems'
    ],
    cloudImplementations: [
      {
        provider: 'gcp',
        services: ['Pub/Sub', 'Eventarc', 'Cloud Functions', 'BigQuery'],
        description: 'Domain events published to Pub/Sub topics, processed by Cloud Functions, stored in BigQuery for analytics',
        iconKeys: ['pubsub', 'cloud_functions', 'bigquery']
      },
      {
        provider: 'aws',
        services: ['EventBridge', 'SNS', 'SQS', 'Lambda', 'Kinesis'],
        description: 'Domain events routed through EventBridge, processed by Lambda, stored in Kinesis for streaming',
        iconKeys: ['eventbridge', 'sns', 'sqs', 'lambda', 'kinesis']
      },
      {
        provider: 'azure',
        services: ['Event Grid', 'Service Bus', 'Functions', 'Event Hubs'],
        description: 'Domain events published to Event Grid, processed by Functions, streamed via Event Hubs',
        iconKeys: ['azure_event_grid', 'azure_service_bus', 'azure_functions', 'azure_event_hub']
      }
    ],
    components: [
      { name: 'Event Producer', role: 'Publishes events', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'Event Bus', role: 'Message routing', serviceKey: 'pubsub', provider: 'gcp' },
      { name: 'Event Handler', role: 'Processes events', serviceKey: 'cloud_functions', provider: 'gcp' },
      { name: 'Event Store', role: 'Analytics/Audit', serviceKey: 'bigquery', provider: 'gcp' }
    ],
    connections: [
      { from: 'cloud_run', to: 'pubsub', label: 'publish event' },
      { from: 'pubsub', to: 'cloud_functions', label: 'trigger' },
      { from: 'cloud_functions', to: 'bigquery', label: 'store event' }
    ],
    tradeoffs: [
      { advantage: 'Loose coupling between components', disadvantage: 'Eventual consistency complexity' },
      { advantage: 'Full audit trail', disadvantage: 'Event schema evolution challenges' },
      { advantage: 'Enables reactive architectures', disadvantage: 'Debugging distributed events is harder' }
    ],
    relatedPatterns: ['event-sourcing', 'saga', 'cqrs'],
    diagramType: 'sequence',
    tags: ['ddd', 'events', 'messaging', 'async']
  },
  {
    id: 'anti-corruption-layer',
    name: 'Anti-Corruption Layer',
    category: 'ddd',
    description: 'A translation layer that isolates a bounded context from external systems or legacy code. Prevents external models from corrupting the internal domain model.',
    whenToUse: [
      'Integrating with legacy systems',
      'Working with external APIs with different data models',
      'Protecting domain model from external changes',
      'Migrating from monolith to microservices',
      'Third-party integrations with unstable interfaces'
    ],
    cloudImplementations: [
      {
        provider: 'gcp',
        services: ['Cloud Functions', 'Apigee', 'Cloud Run', 'Dataflow'],
        description: 'ACL implemented as Cloud Functions or Apigee API proxy with data transformation',
        iconKeys: ['cloud_functions', 'apigee', 'cloud_run', 'dataflow']
      },
      {
        provider: 'aws',
        services: ['Lambda', 'API Gateway', 'Step Functions', 'Glue'],
        description: 'ACL as Lambda functions behind API Gateway with Step Functions for orchestration',
        iconKeys: ['lambda', 'api_gateway', 'step_functions', 'glue']
      },
      {
        provider: 'azure',
        services: ['Functions', 'API Management', 'Logic Apps', 'Data Factory'],
        description: 'ACL as Azure Functions with API Management for external interface translation',
        iconKeys: ['azure_functions', 'azure_api_management', 'azure_data_factory']
      }
    ],
    components: [
      { name: 'External System', role: 'Legacy/3rd party', serviceKey: 'compute_engine', provider: 'gcp' },
      { name: 'ACL Gateway', role: 'Translation layer', serviceKey: 'apigee', provider: 'gcp' },
      { name: 'Translator', role: 'Model mapping', serviceKey: 'cloud_functions', provider: 'gcp' },
      { name: 'Domain Service', role: 'Clean domain', serviceKey: 'cloud_run', provider: 'gcp' }
    ],
    connections: [
      { from: 'compute_engine', to: 'apigee', label: 'external call' },
      { from: 'apigee', to: 'cloud_functions', label: 'translate' },
      { from: 'cloud_functions', to: 'cloud_run', label: 'domain call' }
    ],
    tradeoffs: [
      { advantage: 'Protects domain model purity', disadvantage: 'Additional layer adds latency' },
      { advantage: 'Isolated from external changes', disadvantage: 'More code to maintain' },
      { advantage: 'Enables gradual migration', disadvantage: 'Can become a bottleneck' }
    ],
    relatedPatterns: ['bounded-context', 'strangler-fig'],
    diagramType: 'component',
    tags: ['ddd', 'integration', 'legacy', 'migration']
  },
  {
    id: 'context-mapping',
    name: 'Context Mapping',
    category: 'ddd',
    description: 'Defines relationships between bounded contexts including shared kernel, customer-supplier, conformist, and partnership patterns.',
    whenToUse: [
      'Multiple bounded contexts need to integrate',
      'Defining team relationships and dependencies',
      'Planning integration strategies',
      'Documenting system architecture',
      'Identifying potential conflicts between teams'
    ],
    cloudImplementations: [
      {
        provider: 'gcp',
        services: ['Pub/Sub', 'Cloud Run', 'Cloud Endpoints', 'API Gateway'],
        description: 'Context integration via Pub/Sub for async, Cloud Endpoints for sync communication',
        iconKeys: ['pubsub', 'cloud_run', 'api_gateway']
      },
      {
        provider: 'aws',
        services: ['EventBridge', 'API Gateway', 'AppSync', 'Step Functions'],
        description: 'EventBridge for event-based integration, API Gateway for REST, AppSync for GraphQL',
        iconKeys: ['eventbridge', 'api_gateway', 'step_functions']
      },
      {
        provider: 'azure',
        services: ['Service Bus', 'API Management', 'Logic Apps', 'Event Grid'],
        description: 'Service Bus for messaging, API Management for unified API layer',
        iconKeys: ['azure_service_bus', 'azure_api_management', 'azure_event_grid']
      }
    ],
    components: [
      { name: 'Context A', role: 'Upstream', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'Context B', role: 'Downstream', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'Integration Layer', role: 'Communication', serviceKey: 'pubsub', provider: 'gcp' },
      { name: 'API Gateway', role: 'Routing', serviceKey: 'api_gateway', provider: 'gcp' }
    ],
    connections: [
      { from: 'cloud_run', to: 'pubsub', label: 'publish' },
      { from: 'pubsub', to: 'cloud_run', label: 'subscribe' },
      { from: 'api_gateway', to: 'cloud_run', label: 'route' }
    ],
    tradeoffs: [
      { advantage: 'Clear integration contracts', disadvantage: 'Requires upfront planning' },
      { advantage: 'Documented dependencies', disadvantage: 'Can be complex to maintain' },
      { advantage: 'Enables team autonomy', disadvantage: 'Coordination overhead' }
    ],
    relatedPatterns: ['bounded-context', 'anti-corruption-layer', 'shared-kernel'],
    diagramType: 'c4',
    tags: ['ddd', 'integration', 'team-topology', 'documentation']
  },
  {
    id: 'shared-kernel',
    name: 'Shared Kernel',
    category: 'ddd',
    description: 'A subset of the domain model shared between two bounded contexts. Both teams agree to keep this part synchronized.',
    whenToUse: [
      'Core domain concepts used across multiple contexts',
      'Shared value objects or entities',
      'Tight collaboration between teams required',
      'Cost of duplication exceeds coordination cost',
      'Common business rules that must be consistent'
    ],
    cloudImplementations: [
      {
        provider: 'gcp',
        services: ['Artifact Registry', 'Cloud Build', 'Cloud Storage'],
        description: 'Shared kernel published as library to Artifact Registry, versioned and consumed by services',
        iconKeys: ['artifact_registry', 'cloud_build', 'cloud_storage']
      },
      {
        provider: 'aws',
        services: ['CodeArtifact', 'CodeBuild', 'S3'],
        description: 'Shared kernel in CodeArtifact, built via CodeBuild, with shared schemas in S3',
        iconKeys: ['s3']
      },
      {
        provider: 'azure',
        services: ['Azure Artifacts', 'Azure Pipelines', 'Blob Storage'],
        description: 'Shared kernel in Azure Artifacts with automated pipeline publishing',
        iconKeys: ['blob_storage']
      }
    ],
    components: [
      { name: 'Shared Library', role: 'Common code', serviceKey: 'artifact_registry', provider: 'gcp' },
      { name: 'CI/CD Pipeline', role: 'Build & publish', serviceKey: 'cloud_build', provider: 'gcp' },
      { name: 'Context A', role: 'Consumer', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'Context B', role: 'Consumer', serviceKey: 'cloud_run', provider: 'gcp' }
    ],
    connections: [
      { from: 'cloud_build', to: 'artifact_registry', label: 'publish' },
      { from: 'cloud_run', to: 'artifact_registry', label: 'consume' }
    ],
    tradeoffs: [
      { advantage: 'Reduces duplication', disadvantage: 'Tight coupling between teams' },
      { advantage: 'Ensures consistency', disadvantage: 'Coordination overhead for changes' },
      { advantage: 'Shared understanding', disadvantage: 'Version compatibility challenges' }
    ],
    relatedPatterns: ['bounded-context', 'context-mapping'],
    diagramType: 'component',
    tags: ['ddd', 'shared-code', 'libraries', 'team-collaboration']
  }
];

export default dddPatterns;
