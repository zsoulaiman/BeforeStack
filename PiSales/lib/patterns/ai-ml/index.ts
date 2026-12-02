/**
 * AI/ML Architecture Patterns
 * Knowledge base for multi-agent systems, MCP, model runtime, and AI infrastructure
 */

import type { Pattern } from '../types';

export interface AIArchitecturePattern extends Pattern {
  aiCategory: 'multi-agent' | 'agent-runtime' | 'model-runtime' | 'mcp' | 'data-knowledge' | 'observability';
  questionsTrigger: string[];
  designQuestions: string[];
}

export const aiArchitecturePatterns: AIArchitecturePattern[] = [
  // MULTI-AGENT SYSTEMS
  {
    id: 'coordinator-orchestrator',
    name: 'Coordinator/Orchestrator Pattern',
    category: 'microservices',
    aiCategory: 'multi-agent',
    description: 'One coordinator agent manages multiple specialized subagents, routing tasks and aggregating responses.',
    whenToUse: [
      'Complex tasks requiring multiple specialized capabilities',
      'Need centralized control over agent execution',
      'Tasks can be decomposed into subtasks',
      'Need to coordinate responses from multiple agents',
      'Want visibility into agent execution flow'
    ],
    questionsTrigger: [
      'multiple agents',
      'coordinate tasks',
      'orchestrate',
      'specialized agents',
      'subagents'
    ],
    designQuestions: [
      'How many specialized tasks do you have?',
      'Do tasks need to run in sequence or parallel?',
      'Do you need a quality checking/iteration loop?',
      'What data needs to be shared between agents?'
    ],
    cloudImplementations: [
      {
        provider: 'gcp',
        services: ['Agent Engine', 'Cloud Run', 'Pub/Sub', 'Firestore'],
        description: 'Agent Engine for managed orchestration, Cloud Run for custom agents',
        iconKeys: ['cloud_run', 'pubsub', 'firestore']
      },
      {
        provider: 'aws',
        services: ['Bedrock Agents', 'Lambda', 'Step Functions', 'DynamoDB'],
        description: 'Bedrock Agents with Step Functions for orchestration',
        iconKeys: ['lambda', 'step_functions', 'dynamodb']
      },
      {
        provider: 'azure',
        services: ['Azure AI Agent Service', 'Functions', 'Durable Functions', 'Cosmos DB'],
        description: 'Azure AI with Durable Functions for orchestration',
        iconKeys: ['azure_functions', 'cosmos_db']
      }
    ],
    components: [
      { name: 'Coordinator Agent', role: 'Orchestrates subagents', serviceKey: 'agent', provider: 'gcp' },
      { name: 'Task-A Subagent', role: 'Specialized task', serviceKey: 'subagent', provider: 'gcp' },
      { name: 'Task-B Subagent', role: 'Specialized task', serviceKey: 'subagent', provider: 'gcp' },
      { name: 'Quality Evaluator', role: 'Validates outputs', serviceKey: 'agent', provider: 'gcp' },
      { name: 'Response Generator', role: 'Final response', serviceKey: 'agent', provider: 'gcp' }
    ],
    connections: [
      { from: 'coordinator', to: 'task-a', label: 'Subagent invocation' },
      { from: 'coordinator', to: 'task-b', label: 'Subagent invocation' },
      { from: 'task-a', to: 'quality-evaluator', label: 'Response' },
      { from: 'quality-evaluator', to: 'coordinator', label: 'Iterative refinement' }
    ],
    tradeoffs: [
      { advantage: 'Centralized control and visibility', disadvantage: 'Coordinator can become bottleneck' },
      { advantage: 'Easy to add new subagents', disadvantage: 'Single point of failure' },
      { advantage: 'Clear execution flow', disadvantage: 'Higher latency for chained calls' }
    ],
    relatedPatterns: ['agent-engine-pattern', 'agentic-loop'],
    diagramType: 'sequence',
    tags: ['ai', 'multi-agent', 'orchestration', 'coordinator']
  },
  {
    id: 'parallel-agents',
    name: 'Parallel Agent Execution',
    category: 'microservices',
    aiCategory: 'multi-agent',
    description: 'Multiple agents execute tasks in parallel, results are aggregated by a coordinator.',
    whenToUse: [
      'Independent tasks that can run simultaneously',
      'Need to reduce overall latency',
      'Tasks don\'t depend on each other\'s output',
      'Want to maximize throughput'
    ],
    questionsTrigger: [
      'parallel execution',
      'concurrent agents',
      'independent tasks',
      'fan-out'
    ],
    designQuestions: [
      'Are the tasks truly independent?',
      'How should results be aggregated?',
      'What happens if one agent fails?',
      'Do you need partial results?'
    ],
    cloudImplementations: [
      {
        provider: 'gcp',
        services: ['Cloud Run', 'Cloud Tasks', 'Pub/Sub', 'Firestore'],
        description: 'Cloud Run for parallel agents, Pub/Sub for fan-out',
        iconKeys: ['cloud_run', 'pubsub', 'firestore']
      },
      {
        provider: 'aws',
        services: ['Lambda', 'Step Functions Parallel', 'SQS', 'DynamoDB'],
        description: 'Step Functions Parallel state for concurrent execution',
        iconKeys: ['lambda', 'step_functions', 'sqs', 'dynamodb']
      }
    ],
    components: [
      { name: 'Coordinator', role: 'Dispatches tasks', serviceKey: 'agent', provider: 'gcp' },
      { name: 'Agent Pool', role: 'Parallel workers', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'Result Aggregator', role: 'Combines results', serviceKey: 'agent', provider: 'gcp' }
    ],
    connections: [
      { from: 'coordinator', to: 'agent-pool', label: 'Fan-out' },
      { from: 'agent-pool', to: 'result-aggregator', label: 'Results' }
    ],
    tradeoffs: [
      { advantage: 'Lower latency for independent tasks', disadvantage: 'Complex error handling' },
      { advantage: 'Better resource utilization', disadvantage: 'Need to manage concurrent state' }
    ],
    relatedPatterns: ['coordinator-orchestrator', 'splitter-aggregator'],
    diagramType: 'component',
    tags: ['ai', 'multi-agent', 'parallel', 'fan-out']
  },
  {
    id: 'iterative-refinement',
    name: 'Iterative Refinement Pattern',
    category: 'microservices',
    aiCategory: 'multi-agent',
    description: 'Agent outputs are iteratively refined through multiple passes with quality evaluation.',
    whenToUse: [
      'Need high-quality outputs',
      'Initial outputs may need improvement',
      'Have clear quality criteria',
      'Can afford multiple LLM calls'
    ],
    questionsTrigger: [
      'quality check',
      'refinement',
      'iteration',
      'improve output',
      'feedback loop'
    ],
    designQuestions: [
      'What are your quality criteria?',
      'How many iterations are acceptable?',
      'What\'s your latency budget?',
      'Should humans be in the loop?'
    ],
    cloudImplementations: [
      {
        provider: 'gcp',
        services: ['Agent Engine', 'Vertex AI', 'Cloud Run'],
        description: 'Agent Engine with quality evaluation loop',
        iconKeys: ['cloud_run', 'vertex_ai']
      }
    ],
    components: [
      { name: 'Generator Agent', role: 'Creates output', serviceKey: 'agent', provider: 'gcp' },
      { name: 'Quality Evaluator', role: 'Evaluates quality', serviceKey: 'agent', provider: 'gcp' },
      { name: 'Refiner Agent', role: 'Improves output', serviceKey: 'agent', provider: 'gcp' }
    ],
    connections: [
      { from: 'generator', to: 'evaluator', label: 'Initial output' },
      { from: 'evaluator', to: 'refiner', label: 'Feedback' },
      { from: 'refiner', to: 'evaluator', label: 'Refined output' }
    ],
    tradeoffs: [
      { advantage: 'Higher quality outputs', disadvantage: 'Higher latency and cost' },
      { advantage: 'Can catch errors', disadvantage: 'May loop indefinitely' }
    ],
    relatedPatterns: ['coordinator-orchestrator', 'human-in-the-loop'],
    diagramType: 'sequence',
    tags: ['ai', 'multi-agent', 'refinement', 'quality']
  },
  {
    id: 'human-in-the-loop',
    name: 'Human-in-the-Loop Pattern',
    category: 'microservices',
    aiCategory: 'multi-agent',
    description: 'Humans interact at key points in the agent workflow for approval, feedback, or correction.',
    whenToUse: [
      'High-stakes decisions requiring human oversight',
      'Need human approval before actions',
      'Training data collection from human feedback',
      'Compliance requirements mandate human review'
    ],
    questionsTrigger: [
      'human approval',
      'human review',
      'human feedback',
      'manual check',
      'compliance review'
    ],
    designQuestions: [
      'At what points should humans intervene?',
      'What\'s the approval workflow?',
      'How long can humans take to respond?',
      'What happens if humans don\'t respond?'
    ],
    cloudImplementations: [
      {
        provider: 'gcp',
        services: ['Agent Engine', 'Cloud Tasks', 'Firebase', 'Cloud Run'],
        description: 'Agent Engine with async human approval via Firebase',
        iconKeys: ['cloud_run', 'firestore']
      },
      {
        provider: 'aws',
        services: ['Bedrock Agents', 'Step Functions', 'API Gateway', 'Lambda'],
        description: 'Step Functions with human approval activity',
        iconKeys: ['step_functions', 'api_gateway', 'lambda']
      }
    ],
    components: [
      { name: 'Agent', role: 'Processes request', serviceKey: 'agent', provider: 'gcp' },
      { name: 'Approval Queue', role: 'Holds pending approvals', serviceKey: 'pubsub', provider: 'gcp' },
      { name: 'Human Interface', role: 'Approval UI', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'Application User', role: 'Human reviewer', serviceKey: 'user', provider: 'gcp' }
    ],
    connections: [
      { from: 'agent', to: 'approval-queue', label: 'Request approval' },
      { from: 'approval-queue', to: 'human-interface', label: 'Notify' },
      { from: 'human-interface', to: 'agent', label: 'Approval/Rejection' }
    ],
    tradeoffs: [
      { advantage: 'Human oversight for quality', disadvantage: 'Increased latency' },
      { advantage: 'Compliance and safety', disadvantage: 'Requires staffing' }
    ],
    relatedPatterns: ['iterative-refinement'],
    diagramType: 'sequence',
    tags: ['ai', 'human-in-loop', 'approval', 'compliance']
  },

  // AGENT RUNTIME & INFRASTRUCTURE
  {
    id: 'agent-engine-pattern',
    name: 'Agent Engine Pattern',
    category: 'microservices',
    aiCategory: 'agent-runtime',
    description: 'Managed agent runtime with built-in session management, memory, and MCP integration.',
    whenToUse: [
      'Need managed agent infrastructure',
      'Require session/conversation state management',
      'Want built-in memory capabilities',
      'Need MCP tool integration'
    ],
    questionsTrigger: [
      'agent engine',
      'managed agent',
      'session management',
      'agent memory',
      'conversation state'
    ],
    designQuestions: [
      'Do you need managed sessions?',
      'How long should agent memory persist?',
      'What scale do you expect?',
      'Do you need observability/tracing?'
    ],
    cloudImplementations: [
      {
        provider: 'gcp',
        services: ['Agent Engine', 'Vertex AI', 'Firestore', 'Cloud Logging'],
        description: 'Google Agent Engine with Vertex AI models',
        iconKeys: ['vertex_ai', 'firestore', 'cloud_logging']
      },
      {
        provider: 'aws',
        services: ['Bedrock Agents', 'DynamoDB', 'CloudWatch'],
        description: 'AWS Bedrock Agents with managed runtime',
        iconKeys: ['dynamodb', 'cloudwatch']
      }
    ],
    components: [
      { name: 'Agent Engine Runtime', role: 'Managed runtime', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'Root Agent', role: 'Main agent logic', serviceKey: 'agent', provider: 'gcp' },
      { name: 'Session Service', role: 'Conversation state', serviceKey: 'session', provider: 'gcp' },
      { name: 'Memory Bank', role: 'Long-term memory', serviceKey: 'memory', provider: 'gcp' },
      { name: 'MCP Client', role: 'Tool integration', serviceKey: 'mcp-client', provider: 'gcp' }
    ],
    connections: [
      { from: 'runtime', to: 'root-agent', label: 'Hosts' },
      { from: 'root-agent', to: 'session-service', label: 'State' },
      { from: 'root-agent', to: 'memory-bank', label: 'Memory' },
      { from: 'root-agent', to: 'mcp-client', label: 'Tools' }
    ],
    tradeoffs: [
      { advantage: 'Managed infrastructure', disadvantage: 'Less customization' },
      { advantage: 'Built-in capabilities', disadvantage: 'Vendor lock-in' },
      { advantage: 'Faster development', disadvantage: 'May not fit all use cases' }
    ],
    relatedPatterns: ['agentic-loop', 'mcp-integration'],
    diagramType: 'component',
    tags: ['ai', 'agent-engine', 'managed', 'infrastructure']
  },
  {
    id: 'agentic-loop',
    name: 'Agentic Loop Pattern',
    category: 'microservices',
    aiCategory: 'agent-runtime',
    description: 'Core agent execution loop: LLM reasoning → decision making → tool execution → repeat.',
    whenToUse: [
      'Building custom agent logic',
      'Need fine-grained control over agent behavior',
      'Implementing ReAct or similar patterns',
      'Custom tool integration required'
    ],
    questionsTrigger: [
      'agentic loop',
      'reasoning loop',
      'react pattern',
      'tool calling',
      'agent execution'
    ],
    designQuestions: [
      'What reasoning approach (ReAct, Chain-of-Thought)?',
      'What tools does the agent need?',
      'How do you handle tool failures?',
      'What\'s the maximum iterations?'
    ],
    cloudImplementations: [
      {
        provider: 'gcp',
        services: ['Cloud Run', 'Vertex AI', 'Secret Manager'],
        description: 'Custom agentic loop on Cloud Run with Vertex AI',
        iconKeys: ['cloud_run', 'vertex_ai', 'secret_manager']
      },
      {
        provider: 'aws',
        services: ['Lambda', 'Bedrock', 'Secrets Manager'],
        description: 'Agentic loop on Lambda with Bedrock models',
        iconKeys: ['lambda', 'secrets_manager']
      }
    ],
    components: [
      { name: 'LLM', role: 'Brain/reasoning', serviceKey: 'llm', provider: 'gcp' },
      { name: 'Reasoning & Decision', role: 'Decides next action', serviceKey: 'agent', provider: 'gcp' },
      { name: 'Tools', role: 'Execute actions', serviceKey: 'tools', provider: 'gcp' },
      { name: 'IAM/Permissions', role: 'Tool access control', serviceKey: 'secret_manager', provider: 'gcp' }
    ],
    connections: [
      { from: 'llm', to: 'reasoning', label: 'Thinking' },
      { from: 'reasoning', to: 'tools', label: 'Action' },
      { from: 'tools', to: 'llm', label: 'Observation' }
    ],
    tradeoffs: [
      { advantage: 'Full control over agent behavior', disadvantage: 'More code to maintain' },
      { advantage: 'Customizable for specific needs', disadvantage: 'Need to handle edge cases' }
    ],
    relatedPatterns: ['agent-engine-pattern', 'mcp-integration'],
    diagramType: 'flow',
    tags: ['ai', 'agentic-loop', 'reasoning', 'tools']
  },

  // MODEL RUNTIME & INFERENCE
  {
    id: 'model-runtime-pattern',
    name: 'Model Runtime Pattern',
    category: 'microservices',
    aiCategory: 'model-runtime',
    description: 'Hosting and serving LLM models with appropriate infrastructure for inference.',
    whenToUse: [
      'Need to host LLM models',
      'Choosing between managed vs self-hosted',
      'Optimizing inference latency and cost',
      'Multi-model deployment'
    ],
    questionsTrigger: [
      'model hosting',
      'inference',
      'llm serving',
      'model deployment',
      'gemini', 'gpt'
    ],
    designQuestions: [
      'Which models do you want to use?',
      'Do you need model safety/guardrails?',
      'What latency is acceptable?',
      'Do you need streaming responses?'
    ],
    cloudImplementations: [
      {
        provider: 'gcp',
        services: ['Vertex AI', 'Cloud Run', 'GKE', 'Model Armor'],
        description: 'Vertex AI for managed inference, or Cloud Run/GKE for self-hosted',
        iconKeys: ['vertex_ai', 'cloud_run', 'gke']
      },
      {
        provider: 'aws',
        services: ['Bedrock', 'SageMaker', 'ECS Fargate', 'Guardrails'],
        description: 'Bedrock for managed models, SageMaker for custom deployment',
        iconKeys: ['ecs', 'fargate']
      },
      {
        provider: 'azure',
        services: ['Azure OpenAI', 'Azure ML', 'Container Apps'],
        description: 'Azure OpenAI for GPT models, Azure ML for custom',
        iconKeys: ['azure_container_apps']
      }
    ],
    components: [
      { name: 'Model Endpoint', role: 'Serves inference', serviceKey: 'vertex_ai', provider: 'gcp' },
      { name: 'Model Armor', role: 'Safety guardrails', serviceKey: 'guardrails', provider: 'gcp' },
      { name: 'Load Balancer', role: 'Traffic distribution', serviceKey: 'cloud_load_balancing', provider: 'gcp' }
    ],
    connections: [
      { from: 'agent', to: 'model-armor', label: 'Inference request' },
      { from: 'model-armor', to: 'model-endpoint', label: 'Filtered request' },
      { from: 'model-endpoint', to: 'model-armor', label: 'Response' }
    ],
    tradeoffs: [
      { advantage: 'Managed = less ops work', disadvantage: 'Higher per-request cost' },
      { advantage: 'Self-hosted = more control', disadvantage: 'More infrastructure to manage' }
    ],
    relatedPatterns: ['agentic-loop', 'model-safety-pattern'],
    diagramType: 'component',
    tags: ['ai', 'model-runtime', 'inference', 'llm']
  },
  {
    id: 'model-safety-pattern',
    name: 'Model Safety/Guardrails Pattern',
    category: 'security',
    aiCategory: 'model-runtime',
    description: 'Safety layers around LLM inference for input validation, output filtering, and content moderation.',
    whenToUse: [
      'Need to prevent prompt injection',
      'Require content moderation',
      'Must filter sensitive outputs',
      'Compliance requirements for AI safety'
    ],
    questionsTrigger: [
      'model safety',
      'guardrails',
      'content filter',
      'prompt injection',
      'moderation'
    ],
    designQuestions: [
      'What content policies do you need?',
      'Do you need PII detection?',
      'How should violations be handled?',
      'Do you need audit logging?'
    ],
    cloudImplementations: [
      {
        provider: 'gcp',
        services: ['Model Armor', 'Cloud DLP', 'Vertex AI'],
        description: 'Model Armor for safety, Cloud DLP for PII detection',
        iconKeys: ['vertex_ai']
      },
      {
        provider: 'aws',
        services: ['Bedrock Guardrails', 'Comprehend', 'Macie'],
        description: 'Bedrock Guardrails for model safety',
        iconKeys: []
      }
    ],
    components: [
      { name: 'Input Validator', role: 'Validates inputs', serviceKey: 'guardrails', provider: 'gcp' },
      { name: 'LLM', role: 'Model inference', serviceKey: 'llm', provider: 'gcp' },
      { name: 'Output Filter', role: 'Filters responses', serviceKey: 'guardrails', provider: 'gcp' },
      { name: 'Audit Log', role: 'Records violations', serviceKey: 'cloud_logging', provider: 'gcp' }
    ],
    connections: [
      { from: 'input', to: 'input-validator', label: 'Raw input' },
      { from: 'input-validator', to: 'llm', label: 'Safe input' },
      { from: 'llm', to: 'output-filter', label: 'Raw output' },
      { from: 'output-filter', to: 'response', label: 'Filtered output' }
    ],
    tradeoffs: [
      { advantage: 'Safer AI deployments', disadvantage: 'Additional latency' },
      { advantage: 'Compliance readiness', disadvantage: 'May block valid content' }
    ],
    relatedPatterns: ['model-runtime-pattern'],
    diagramType: 'sequence',
    tags: ['ai', 'safety', 'guardrails', 'moderation']
  },

  // MCP (MODEL CONTEXT PROTOCOL)
  {
    id: 'mcp-integration',
    name: 'MCP Integration Pattern',
    category: 'eai',
    aiCategory: 'mcp',
    description: 'Model Context Protocol for standardized tool integration with agents.',
    whenToUse: [
      'Need standardized tool integration',
      'Connecting agents to external systems',
      'Building reusable tool libraries',
      'Want interoperability between agent frameworks'
    ],
    questionsTrigger: [
      'mcp',
      'model context protocol',
      'tool integration',
      'agent tools',
      'external systems'
    ],
    designQuestions: [
      'What external systems should agents access?',
      'Do you need database access?',
      'What APIs should be exposed as tools?',
      'Do you have existing services to connect?'
    ],
    cloudImplementations: [
      {
        provider: 'gcp',
        services: ['Cloud Run', 'Cloud Functions', 'API Gateway', 'Firestore'],
        description: 'MCP servers on Cloud Run, exposed via API Gateway',
        iconKeys: ['cloud_run', 'cloud_functions', 'api_gateway', 'firestore']
      },
      {
        provider: 'aws',
        services: ['Lambda', 'API Gateway', 'DynamoDB'],
        description: 'MCP servers as Lambda functions behind API Gateway',
        iconKeys: ['lambda', 'api_gateway', 'dynamodb']
      }
    ],
    components: [
      { name: 'Root Agent', role: 'Uses tools', serviceKey: 'agent', provider: 'gcp' },
      { name: 'MCP Client', role: 'Protocol client', serviceKey: 'mcp-client', provider: 'gcp' },
      { name: 'MCP Server', role: 'Exposes tools', serviceKey: 'mcp-server', provider: 'gcp' },
      { name: 'Tools', role: 'Actual operations', serviceKey: 'tools', provider: 'gcp' },
      { name: 'Data Sources', role: 'Backend data', serviceKey: 'firestore', provider: 'gcp' }
    ],
    connections: [
      { from: 'agent', to: 'mcp-client', label: 'Tool request' },
      { from: 'mcp-client', to: 'mcp-server', label: 'List/Invoke Tool' },
      { from: 'mcp-server', to: 'tools', label: 'Execute' },
      { from: 'tools', to: 'data-sources', label: 'CRUD' }
    ],
    tradeoffs: [
      { advantage: 'Standardized tool interface', disadvantage: 'Protocol overhead' },
      { advantage: 'Reusable across agents', disadvantage: 'Additional infrastructure' }
    ],
    relatedPatterns: ['agentic-loop', 'agent-engine-pattern'],
    diagramType: 'component',
    tags: ['ai', 'mcp', 'tools', 'integration']
  },

  // DATA & KNOWLEDGE
  {
    id: 'rag-pattern',
    name: 'RAG (Retrieval-Augmented Generation)',
    category: 'microservices',
    aiCategory: 'data-knowledge',
    description: 'Enhance LLM responses with retrieved context from knowledge bases.',
    whenToUse: [
      'Need domain-specific knowledge',
      'LLM training data is insufficient',
      'Want to reduce hallucinations',
      'Need to cite sources'
    ],
    questionsTrigger: [
      'rag',
      'retrieval',
      'knowledge base',
      'vector search',
      'document search'
    ],
    designQuestions: [
      'What documents/data need to be searchable?',
      'How should documents be chunked?',
      'What embedding model to use?',
      'How fresh does data need to be?'
    ],
    cloudImplementations: [
      {
        provider: 'gcp',
        services: ['Vertex AI Search', 'AlloyDB', 'BigQuery', 'Cloud Storage'],
        description: 'Vertex AI Search for managed RAG, AlloyDB for vector storage',
        iconKeys: ['vertex_ai', 'alloydb', 'bigquery', 'cloud_storage']
      },
      {
        provider: 'aws',
        services: ['Bedrock Knowledge Bases', 'OpenSearch', 'S3'],
        description: 'Bedrock Knowledge Bases for managed RAG',
        iconKeys: ['s3']
      }
    ],
    components: [
      { name: 'Agent', role: 'Queries knowledge', serviceKey: 'agent', provider: 'gcp' },
      { name: 'Embeddings', role: 'Vectorizes queries', serviceKey: 'vertex_ai', provider: 'gcp' },
      { name: 'Vector Store', role: 'Stores embeddings', serviceKey: 'vector-db', provider: 'gcp' },
      { name: 'Document Store', role: 'Source documents', serviceKey: 'cloud_storage', provider: 'gcp' },
      { name: 'LLM', role: 'Generates response', serviceKey: 'llm', provider: 'gcp' }
    ],
    connections: [
      { from: 'agent', to: 'embeddings', label: 'Query' },
      { from: 'embeddings', to: 'vector-store', label: 'Search' },
      { from: 'vector-store', to: 'document-store', label: 'Retrieve' },
      { from: 'document-store', to: 'llm', label: 'Context' }
    ],
    tradeoffs: [
      { advantage: 'Grounded responses', disadvantage: 'Retrieval latency' },
      { advantage: 'Reduces hallucinations', disadvantage: 'Need to maintain knowledge base' }
    ],
    relatedPatterns: ['agentic-loop'],
    diagramType: 'sequence',
    tags: ['ai', 'rag', 'retrieval', 'knowledge']
  }
];

export const AI_ICON_REGISTRY: Record<string, string> = {
  // Core AI/Agent icons
  'agent': '/icons/ai/agent.svg',
  'coordinator': '/icons/ai/coordinator.svg',
  'subagent': '/icons/ai/subagent.svg',
  'llm': '/icons/ai/llm.svg',
  'brain': '/icons/ai/brain.svg',
  
  // MCP (Model Context Protocol) icons
  'mcp-client': '/icons/ai/mcp-client.svg',
  'mcp-server': '/icons/ai/mcp-server.svg',
  'mcp_client': '/icons/ai/mcp-client.svg',
  'mcp_server': '/icons/ai/mcp-server.svg',
  
  // Agent workflow icons
  'tools': '/icons/ai/tools.svg',
  'agentic-loop': '/icons/ai/agentic-loop.svg',
  'agentic_loop': '/icons/ai/agentic-loop.svg',
  'memory': '/icons/ai/memory.svg',
  'session': '/icons/ai/session.svg',
  'workflow': '/icons/ai/workflow.svg',
  
  // Safety & guardrails
  'guardrails': '/icons/ai/guardrails.svg',
  
  // Data & Knowledge
  'vector-db': '/icons/ai/vector-db.svg',
  'vector_db': '/icons/ai/vector-db.svg',
  'embedding': '/icons/ai/embedding.svg',
  'rag': '/icons/ai/rag.svg',
  'data-pipeline': '/icons/ai/data-pipeline.svg',
  'data_pipeline': '/icons/ai/data-pipeline.svg',
  
  // Chatbot & Conversation
  'chatbot': '/icons/ai/chatbot.svg',
  'conversation': '/icons/ai/conversation.svg',
  
  // Model & Inference
  'inference': '/icons/ai/inference.svg',
  'model-serving': '/icons/ai/model-serving.svg',
  'model_serving': '/icons/ai/model-serving.svg',
  'model-training': '/icons/ai/model-training.svg',
  'model_training': '/icons/ai/model-training.svg',
  'neural-network': '/icons/ai/neural-network.svg',
  'neural_network': '/icons/ai/neural-network.svg',
  'fine-tuning': '/icons/ai/fine-tuning.svg',
  'fine_tuning': '/icons/ai/fine-tuning.svg',
  
  // API & Function calling
  'api-endpoint': '/icons/ai/api-endpoint.svg',
  'api_endpoint': '/icons/ai/api-endpoint.svg',
  'function-calling': '/icons/ai/function-calling.svg',
  'function_calling': '/icons/ai/function-calling.svg',
  'prompt': '/icons/ai/prompt.svg',
  
  // Actor icons
  'user': '/icons/actors/user.svg',
  'users-group': '/icons/actors/users-group.svg',
  'developer': '/icons/actors/developer.svg',
  'admin': '/icons/actors/admin.svg',
  'devops': '/icons/actors/devops.svg',
};

export const ACTOR_TYPES = [
  { id: 'app-users', label: 'Application Users', icon: 'users-group' },
  { id: 'ai-developers', label: 'AI Developers', icon: 'developer' },
  { id: 'platform-admins', label: 'Platform Administrators', icon: 'admin' },
  { id: 'devops-engineers', label: 'DevOps Engineers', icon: 'devops' },
  { id: 'end-users', label: 'End Users', icon: 'user' },
];

export const CLUSTER_STYLES = {
  'cloud-boundary': {
    borderStyle: 'solid',
    borderWidth: 2,
    borderRadius: 12,
    backgroundColor: 'rgba(66, 133, 244, 0.05)',
    headerColor: '#4285F4',
    headerTextColor: 'white',
  },
  'region': {
    borderStyle: 'dashed',
    borderWidth: 1,
    borderRadius: 8,
    backgroundColor: 'rgba(0, 0, 0, 0.02)',
    headerColor: '#5F6368',
    headerTextColor: 'white',
  },
  'logical-group': {
    borderStyle: 'solid',
    borderWidth: 1,
    borderRadius: 8,
    backgroundColor: 'rgba(52, 168, 83, 0.08)',
    headerColor: '#34A853',
    headerTextColor: 'white',
  },
  'runtime-container': {
    borderStyle: 'solid',
    borderWidth: 2,
    borderRadius: 6,
    backgroundColor: 'rgba(251, 188, 4, 0.08)',
    headerColor: '#FBBC04',
    headerTextColor: 'black',
  },
  'agents-cluster': {
    borderStyle: 'solid',
    borderWidth: 2,
    borderRadius: 8,
    backgroundColor: 'rgba(16, 185, 129, 0.1)',
    headerColor: '#10B981',
    headerTextColor: 'white',
  },
  'model-runtime': {
    borderStyle: 'solid',
    borderWidth: 2,
    borderRadius: 8,
    backgroundColor: 'rgba(139, 92, 246, 0.1)',
    headerColor: '#8B5CF6',
    headerTextColor: 'white',
  },
  'tools-cluster': {
    borderStyle: 'solid',
    borderWidth: 1,
    borderRadius: 6,
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
    headerColor: '#F59E0B',
    headerTextColor: 'white',
  },
  'data-cluster': {
    borderStyle: 'solid',
    borderWidth: 1,
    borderRadius: 6,
    backgroundColor: 'rgba(59, 130, 246, 0.1)',
    headerColor: '#3B82F6',
    headerTextColor: 'white',
  },
};

export default aiArchitecturePatterns;
