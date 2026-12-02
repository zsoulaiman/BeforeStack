/**
 * Enterprise Application Integration (EAI) Patterns
 * Patterns for integrating enterprise systems and messaging
 */

import type { Pattern } from '../types';

export const eaiPatterns: Pattern[] = [
  {
    id: 'message-router',
    name: 'Message Router',
    category: 'eai',
    description: 'Routes messages to different destinations based on message content, headers, or routing rules. Decouples senders from receivers.',
    whenToUse: [
      'Messages need to go to different destinations',
      'Dynamic routing based on content',
      'Multiple consumers for different message types',
      'Decoupling producers from consumers',
      'Implementing publish-subscribe with filtering'
    ],
    cloudImplementations: [
      {
        provider: 'gcp',
        services: ['Pub/Sub', 'Cloud Functions', 'Eventarc', 'Dataflow'],
        description: 'Pub/Sub with message filtering, Eventarc for event routing, Dataflow for stream processing',
        iconKeys: ['pubsub', 'cloud_functions', 'dataflow']
      },
      {
        provider: 'aws',
        services: ['EventBridge', 'SNS', 'SQS', 'Kinesis', 'Lambda'],
        description: 'EventBridge rules for content-based routing, SNS topic filtering',
        iconKeys: ['eventbridge', 'sns', 'sqs', 'kinesis', 'lambda']
      },
      {
        provider: 'azure',
        services: ['Event Grid', 'Service Bus', 'Functions', 'Logic Apps'],
        description: 'Event Grid subscriptions with filters, Service Bus topic filters',
        iconKeys: ['azure_event_grid', 'azure_service_bus', 'azure_functions']
      }
    ],
    components: [
      { name: 'Message Producer', role: 'Source', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'Message Router', role: 'Routing logic', serviceKey: 'pubsub', provider: 'gcp' },
      { name: 'Consumer A', role: 'Destination', serviceKey: 'cloud_functions', provider: 'gcp' },
      { name: 'Consumer B', role: 'Destination', serviceKey: 'cloud_functions', provider: 'gcp' },
      { name: 'Consumer C', role: 'Destination', serviceKey: 'cloud_run', provider: 'gcp' }
    ],
    connections: [
      { from: 'cloud_run', to: 'pubsub', label: 'publish message' },
      { from: 'pubsub', to: 'cloud_functions', label: 'route type=A' },
      { from: 'pubsub', to: 'cloud_run', label: 'route type=B' }
    ],
    tradeoffs: [
      { advantage: 'Decoupled routing logic', disadvantage: 'Router can become bottleneck' },
      { advantage: 'Easy to add new destinations', disadvantage: 'Complex routing rules to maintain' },
      { advantage: 'Central point for routing decisions', disadvantage: 'Single point of failure' }
    ],
    relatedPatterns: ['message-filter', 'content-enricher', 'splitter-aggregator'],
    diagramType: 'flow',
    tags: ['eai', 'messaging', 'routing', 'pubsub']
  },
  {
    id: 'content-enricher',
    name: 'Content Enricher',
    category: 'eai',
    description: 'Augments a message with additional data from external sources before processing. Adds context or reference data to messages.',
    whenToUse: [
      'Messages need additional context',
      'Lookup data from reference databases',
      'Normalize data from different sources',
      'Add metadata or computed fields',
      'Integrate with master data systems'
    ],
    cloudImplementations: [
      {
        provider: 'gcp',
        services: ['Cloud Functions', 'Dataflow', 'Cloud SQL', 'Firestore', 'Pub/Sub'],
        description: 'Cloud Functions enriches from Cloud SQL/Firestore, Dataflow for streaming enrichment',
        iconKeys: ['cloud_functions', 'dataflow', 'cloud_sql', 'firestore', 'pubsub']
      },
      {
        provider: 'aws',
        services: ['Lambda', 'Kinesis', 'DynamoDB', 'RDS', 'Step Functions'],
        description: 'Lambda enriches messages with DynamoDB lookups, Step Functions for orchestration',
        iconKeys: ['lambda', 'kinesis', 'dynamodb', 'rds', 'step_functions']
      },
      {
        provider: 'azure',
        services: ['Functions', 'Event Hubs', 'Cosmos DB', 'SQL Database', 'Logic Apps'],
        description: 'Azure Functions enriches with Cosmos DB, Logic Apps for complex workflows',
        iconKeys: ['azure_functions', 'azure_event_hub', 'cosmos_db', 'azure_sql']
      }
    ],
    components: [
      { name: 'Input Queue', role: 'Raw messages', serviceKey: 'pubsub', provider: 'gcp' },
      { name: 'Enricher', role: 'Add data', serviceKey: 'cloud_functions', provider: 'gcp' },
      { name: 'Reference Data', role: 'Lookup source', serviceKey: 'firestore', provider: 'gcp' },
      { name: 'Output Queue', role: 'Enriched messages', serviceKey: 'pubsub', provider: 'gcp' }
    ],
    connections: [
      { from: 'pubsub', to: 'cloud_functions', label: 'raw message' },
      { from: 'cloud_functions', to: 'firestore', label: 'lookup' },
      { from: 'cloud_functions', to: 'pubsub', label: 'enriched message' }
    ],
    tradeoffs: [
      { advantage: 'Messages have full context', disadvantage: 'Increased latency for lookups' },
      { advantage: 'Decoupled data sources', disadvantage: 'Reference data must be available' },
      { advantage: 'Flexible enrichment logic', disadvantage: 'Message size increases' }
    ],
    relatedPatterns: ['message-router', 'canonical-data-model'],
    diagramType: 'sequence',
    tags: ['eai', 'messaging', 'enrichment', 'data']
  },
  {
    id: 'message-filter',
    name: 'Message Filter',
    category: 'eai',
    description: 'Removes unwanted messages from a message stream based on filter criteria. Only passes messages that meet specific conditions.',
    whenToUse: [
      'Filter out irrelevant messages',
      'Implement security/privacy filtering',
      'Reduce processing load',
      'Route only matching messages',
      'Implement content-based subscriptions'
    ],
    cloudImplementations: [
      {
        provider: 'gcp',
        services: ['Pub/Sub Subscriptions', 'Cloud Functions', 'Dataflow', 'Eventarc'],
        description: 'Pub/Sub subscription filters, Cloud Functions for complex filtering, Dataflow for streaming',
        iconKeys: ['pubsub', 'cloud_functions', 'dataflow']
      },
      {
        provider: 'aws',
        services: ['SNS Filter Policies', 'SQS', 'Lambda', 'Kinesis Data Analytics'],
        description: 'SNS subscription filter policies, Lambda for custom filtering',
        iconKeys: ['sns', 'sqs', 'lambda', 'kinesis']
      },
      {
        provider: 'azure',
        services: ['Service Bus Filters', 'Event Grid', 'Functions', 'Stream Analytics'],
        description: 'Service Bus correlation filters, Event Grid advanced filtering',
        iconKeys: ['azure_service_bus', 'azure_event_grid', 'azure_functions']
      }
    ],
    components: [
      { name: 'Input Topic', role: 'All messages', serviceKey: 'pubsub', provider: 'gcp' },
      { name: 'Filter', role: 'Filter logic', serviceKey: 'cloud_functions', provider: 'gcp' },
      { name: 'Filtered Output', role: 'Matching messages', serviceKey: 'pubsub', provider: 'gcp' },
      { name: 'Dead Letter', role: 'Filtered out', serviceKey: 'cloud_storage', provider: 'gcp' }
    ],
    connections: [
      { from: 'pubsub', to: 'cloud_functions', label: 'all messages' },
      { from: 'cloud_functions', to: 'pubsub', label: 'passes filter' },
      { from: 'cloud_functions', to: 'cloud_storage', label: 'filtered out' }
    ],
    tradeoffs: [
      { advantage: 'Reduces downstream load', disadvantage: 'Filtered messages may be lost' },
      { advantage: 'Simple to implement', disadvantage: 'Filter logic needs maintenance' },
      { advantage: 'Early rejection saves resources', disadvantage: 'May need dead letter for debugging' }
    ],
    relatedPatterns: ['message-router', 'splitter-aggregator'],
    diagramType: 'flow',
    tags: ['eai', 'messaging', 'filtering', 'pubsub']
  },
  {
    id: 'splitter-aggregator',
    name: 'Splitter/Aggregator',
    category: 'eai',
    description: 'Splitter breaks a composite message into individual parts for processing. Aggregator combines related messages back into a single message.',
    whenToUse: [
      'Batch processing of message parts',
      'Parallel processing of items',
      'Collecting responses from multiple services',
      'Processing order items individually',
      'Fan-out/fan-in processing'
    ],
    cloudImplementations: [
      {
        provider: 'gcp',
        services: ['Dataflow', 'Cloud Functions', 'Pub/Sub', 'Firestore', 'Cloud Tasks'],
        description: 'Dataflow for streaming split/aggregate, Firestore for correlation state',
        iconKeys: ['dataflow', 'cloud_functions', 'pubsub', 'firestore']
      },
      {
        provider: 'aws',
        services: ['Step Functions', 'Lambda', 'SQS', 'DynamoDB', 'Kinesis'],
        description: 'Step Functions Map state for parallel processing, DynamoDB for aggregation state',
        iconKeys: ['step_functions', 'lambda', 'sqs', 'dynamodb', 'kinesis']
      },
      {
        provider: 'azure',
        services: ['Durable Functions', 'Service Bus', 'Cosmos DB', 'Event Hubs'],
        description: 'Durable Functions fan-out/fan-in, Cosmos DB for correlation',
        iconKeys: ['azure_functions', 'azure_service_bus', 'cosmos_db', 'azure_event_hub']
      }
    ],
    components: [
      { name: 'Input', role: 'Composite message', serviceKey: 'pubsub', provider: 'gcp' },
      { name: 'Splitter', role: 'Break apart', serviceKey: 'cloud_functions', provider: 'gcp' },
      { name: 'Processor', role: 'Process parts', serviceKey: 'dataflow', provider: 'gcp' },
      { name: 'Correlation Store', role: 'Track parts', serviceKey: 'firestore', provider: 'gcp' },
      { name: 'Aggregator', role: 'Combine results', serviceKey: 'cloud_functions', provider: 'gcp' },
      { name: 'Output', role: 'Complete message', serviceKey: 'pubsub', provider: 'gcp' }
    ],
    connections: [
      { from: 'pubsub', to: 'cloud_functions', label: 'composite' },
      { from: 'cloud_functions', to: 'dataflow', label: 'parts' },
      { from: 'dataflow', to: 'firestore', label: 'store result' },
      { from: 'firestore', to: 'cloud_functions', label: 'all parts done' },
      { from: 'cloud_functions', to: 'pubsub', label: 'aggregated' }
    ],
    tradeoffs: [
      { advantage: 'Parallel processing', disadvantage: 'Complex correlation logic' },
      { advantage: 'Scalable processing', disadvantage: 'Ordering guarantees lost' },
      { advantage: 'Flexible aggregation', disadvantage: 'Timeout handling needed' }
    ],
    relatedPatterns: ['message-router', 'content-enricher'],
    diagramType: 'sequence',
    tags: ['eai', 'messaging', 'parallel', 'aggregation']
  },
  {
    id: 'canonical-data-model',
    name: 'Canonical Data Model',
    category: 'eai',
    description: 'A common data format used for integration between systems. All messages are transformed to/from this canonical format.',
    whenToUse: [
      'Multiple systems with different data formats',
      'Reducing point-to-point integrations',
      'Standardizing enterprise data',
      'B2B integrations with partners',
      'Legacy system modernization'
    ],
    cloudImplementations: [
      {
        provider: 'gcp',
        services: ['Apigee', 'Dataflow', 'Cloud Functions', 'BigQuery', 'Data Catalog'],
        description: 'Apigee for API transformation, Dataflow for batch/stream transformation',
        iconKeys: ['apigee', 'dataflow', 'cloud_functions', 'bigquery']
      },
      {
        provider: 'aws',
        services: ['API Gateway', 'Glue', 'Lambda', 'S3', 'Lake Formation'],
        description: 'API Gateway request/response mapping, Glue for ETL transformations',
        iconKeys: ['api_gateway', 'glue', 'lambda', 's3']
      },
      {
        provider: 'azure',
        services: ['API Management', 'Data Factory', 'Functions', 'Synapse', 'Purview'],
        description: 'API Management policies for transformation, Data Factory for ETL',
        iconKeys: ['azure_api_management', 'azure_data_factory', 'azure_functions', 'azure_synapse']
      }
    ],
    components: [
      { name: 'System A', role: 'Source', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'Transformer A', role: 'To canonical', serviceKey: 'cloud_functions', provider: 'gcp' },
      { name: 'Integration Hub', role: 'Canonical store', serviceKey: 'pubsub', provider: 'gcp' },
      { name: 'Transformer B', role: 'From canonical', serviceKey: 'cloud_functions', provider: 'gcp' },
      { name: 'System B', role: 'Target', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'Schema Registry', role: 'Schema management', serviceKey: 'cloud_storage', provider: 'gcp' }
    ],
    connections: [
      { from: 'cloud_run', to: 'cloud_functions', label: 'native format' },
      { from: 'cloud_functions', to: 'pubsub', label: 'canonical' },
      { from: 'pubsub', to: 'cloud_functions', label: 'canonical' },
      { from: 'cloud_functions', to: 'cloud_run', label: 'target format' }
    ],
    tradeoffs: [
      { advantage: 'Reduces integration complexity', disadvantage: 'Canonical model becomes critical' },
      { advantage: 'Standardized data', disadvantage: 'Double transformation overhead' },
      { advantage: 'Easier to add new systems', disadvantage: 'Schema evolution is challenging' }
    ],
    relatedPatterns: ['anti-corruption-layer', 'content-enricher'],
    diagramType: 'component',
    tags: ['eai', 'data', 'transformation', 'standardization']
  },
  {
    id: 'esb',
    name: 'Enterprise Service Bus (ESB)',
    category: 'eai',
    description: 'Central communication backbone that provides message routing, transformation, and protocol mediation. Modern implementations favor lighter-weight alternatives.',
    whenToUse: [
      'Complex enterprise integration scenarios',
      'Multiple protocols need mediation',
      'Centralized routing and transformation',
      'Legacy system integration',
      'Governance and monitoring requirements'
    ],
    cloudImplementations: [
      {
        provider: 'gcp',
        services: ['Apigee', 'Pub/Sub', 'Cloud Functions', 'Integration Connectors', 'Workflows'],
        description: 'Apigee + Pub/Sub for modern ESB-like capabilities, Integration Connectors for SaaS',
        iconKeys: ['apigee', 'pubsub', 'cloud_functions']
      },
      {
        provider: 'aws',
        services: ['EventBridge', 'AppFlow', 'Step Functions', 'API Gateway', 'MQ'],
        description: 'EventBridge as event bus, AppFlow for SaaS integrations, MQ for messaging',
        iconKeys: ['eventbridge', 'step_functions', 'api_gateway']
      },
      {
        provider: 'azure',
        services: ['Service Bus', 'Logic Apps', 'API Management', 'Event Grid', 'Integration Services'],
        description: 'Service Bus + Logic Apps for integration, API Management for governance',
        iconKeys: ['azure_service_bus', 'azure_api_management', 'azure_event_grid']
      }
    ],
    components: [
      { name: 'API Gateway', role: 'Entry point', serviceKey: 'apigee', provider: 'gcp' },
      { name: 'Message Bus', role: 'Core messaging', serviceKey: 'pubsub', provider: 'gcp' },
      { name: 'Transformer', role: 'Data mapping', serviceKey: 'cloud_functions', provider: 'gcp' },
      { name: 'Router', role: 'Message routing', serviceKey: 'cloud_functions', provider: 'gcp' },
      { name: 'System A', role: 'Backend', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'System B', role: 'Backend', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'Monitoring', role: 'Observability', serviceKey: 'cloud_monitoring', provider: 'gcp' }
    ],
    connections: [
      { from: 'apigee', to: 'pubsub', label: 'ingest' },
      { from: 'pubsub', to: 'cloud_functions', label: 'transform' },
      { from: 'cloud_functions', to: 'cloud_run', label: 'route' },
      { from: 'pubsub', to: 'cloud_monitoring', label: 'metrics' }
    ],
    tradeoffs: [
      { advantage: 'Centralized integration', disadvantage: 'Can become bottleneck' },
      { advantage: 'Governance and visibility', disadvantage: 'Single point of failure' },
      { advantage: 'Protocol mediation', disadvantage: 'Vendor lock-in risk' },
      { advantage: 'Reusable integrations', disadvantage: 'Complex to operate' }
    ],
    relatedPatterns: ['api-gateway', 'message-router', 'canonical-data-model'],
    diagramType: 'component',
    tags: ['eai', 'integration', 'esb', 'enterprise']
  },
  {
    id: 'publish-subscribe',
    name: 'Publish-Subscribe',
    category: 'eai',
    description: 'Messaging pattern where publishers send messages to topics without knowledge of subscribers. Subscribers receive messages from topics they subscribe to.',
    whenToUse: [
      'One-to-many message distribution',
      'Decoupling publishers from subscribers',
      'Event-driven architectures',
      'Broadcast notifications',
      'System notifications'
    ],
    cloudImplementations: [
      {
        provider: 'gcp',
        services: ['Pub/Sub', 'Cloud Functions', 'Eventarc', 'Firebase Cloud Messaging'],
        description: 'Pub/Sub for server-side, Firebase Cloud Messaging for mobile push',
        iconKeys: ['pubsub', 'cloud_functions']
      },
      {
        provider: 'aws',
        services: ['SNS', 'EventBridge', 'IoT Core', 'Lambda'],
        description: 'SNS for fan-out, EventBridge for event routing',
        iconKeys: ['sns', 'eventbridge', 'lambda']
      },
      {
        provider: 'azure',
        services: ['Service Bus Topics', 'Event Grid', 'Notification Hubs', 'SignalR'],
        description: 'Service Bus for enterprise messaging, Event Grid for events',
        iconKeys: ['azure_service_bus', 'azure_event_grid']
      }
    ],
    components: [
      { name: 'Publisher', role: 'Message source', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'Topic', role: 'Message channel', serviceKey: 'pubsub', provider: 'gcp' },
      { name: 'Subscriber A', role: 'Consumer', serviceKey: 'cloud_functions', provider: 'gcp' },
      { name: 'Subscriber B', role: 'Consumer', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'Dead Letter', role: 'Failed messages', serviceKey: 'cloud_storage', provider: 'gcp' }
    ],
    connections: [
      { from: 'cloud_run', to: 'pubsub', label: 'publish' },
      { from: 'pubsub', to: 'cloud_functions', label: 'push' },
      { from: 'pubsub', to: 'cloud_run', label: 'pull' },
      { from: 'pubsub', to: 'cloud_storage', label: 'dead letter' }
    ],
    tradeoffs: [
      { advantage: 'Complete decoupling', disadvantage: 'Message ordering challenges' },
      { advantage: 'Easy to add subscribers', disadvantage: 'At-least-once delivery (duplicates)' },
      { advantage: 'Scalable distribution', disadvantage: 'No response channel' }
    ],
    relatedPatterns: ['message-router', 'domain-events'],
    diagramType: 'component',
    tags: ['eai', 'messaging', 'pubsub', 'events']
  },
  {
    id: 'request-reply',
    name: 'Request-Reply',
    category: 'eai',
    description: 'Synchronous-like communication over async messaging. Sender waits for a response on a reply channel with a correlation ID.',
    whenToUse: [
      'Need response over async messaging',
      'RPC-style communication',
      'Service orchestration',
      'Long-running operations with callback',
      'When HTTP is not suitable'
    ],
    cloudImplementations: [
      {
        provider: 'gcp',
        services: ['Pub/Sub', 'Cloud Tasks', 'Cloud Functions', 'Memorystore'],
        description: 'Pub/Sub with reply topics, Memorystore for response correlation',
        iconKeys: ['pubsub', 'cloud_functions', 'memorystore']
      },
      {
        provider: 'aws',
        services: ['SQS', 'Lambda', 'Step Functions', 'ElastiCache'],
        description: 'SQS request/reply queues, Step Functions for orchestration',
        iconKeys: ['sqs', 'lambda', 'step_functions', 'elasticache']
      },
      {
        provider: 'azure',
        services: ['Service Bus', 'Functions', 'Durable Functions', 'Azure Cache'],
        description: 'Service Bus request/reply sessions, Durable Functions for correlation',
        iconKeys: ['azure_service_bus', 'azure_functions', 'azure_cache']
      }
    ],
    components: [
      { name: 'Requester', role: 'Sends request', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'Request Queue', role: 'Request channel', serviceKey: 'pubsub', provider: 'gcp' },
      { name: 'Responder', role: 'Processes request', serviceKey: 'cloud_functions', provider: 'gcp' },
      { name: 'Reply Queue', role: 'Response channel', serviceKey: 'pubsub', provider: 'gcp' },
      { name: 'Correlation Store', role: 'Match requests', serviceKey: 'memorystore', provider: 'gcp' }
    ],
    connections: [
      { from: 'cloud_run', to: 'pubsub', label: 'request + correlation_id' },
      { from: 'pubsub', to: 'cloud_functions', label: 'process' },
      { from: 'cloud_functions', to: 'pubsub', label: 'reply + correlation_id' },
      { from: 'pubsub', to: 'cloud_run', label: 'response' }
    ],
    tradeoffs: [
      { advantage: 'RPC over messaging', disadvantage: 'Timeout handling complexity' },
      { advantage: 'Correlation tracking', disadvantage: 'Two queues per interaction' },
      { advantage: 'Decoupled but synchronous feel', disadvantage: 'Not truly synchronous' }
    ],
    relatedPatterns: ['saga-orchestration', 'publish-subscribe'],
    diagramType: 'sequence',
    tags: ['eai', 'messaging', 'rpc', 'correlation']
  }
];

export default eaiPatterns;
