
export const AI_ICON_MAP: Record<string, string> = {
  // === AGENTS (each specialized agent has unique icon) ===
  'coordinator': 'coordinator',
  'coordinator_agent': 'coordinator',
  'master_coordinator': 'coordinator',
  'orchestrator': 'coordinator',
  'orchestrator_agent': 'coordinator',
  'agent': 'agent',
  'ai_agent': 'agent',
  'subagent': 'subagent',
  'sub_agent': 'subagent',
  'specialist_agent': 'specialist-agent',
  'specialist': 'specialist-agent',
  'business_agent': 'specialist-agent',
  'business': 'specialist-agent',
  'research_agent': 'research-agent',
  'researcher': 'research-agent',
  'research_topic': 'research-agent',
  'data_analyst_agent': 'data-analyst-agent',
  'data_analyst': 'data-analyst-agent',
  'analyst': 'data-analyst-agent',
  'analysis_agent': 'data-analyst-agent',
  'analysis': 'data-analyst-agent',
  'content_creator_agent': 'content-creator-agent',
  'content_creator': 'content-creator-agent',
  'writer': 'content-creator-agent',
  'quality_reviewer_agent': 'quality-reviewer-agent',
  'quality_reviewer': 'quality-reviewer-agent',
  'reviewer': 'quality-reviewer-agent',
  'quality_validation': 'quality-evaluator',
  'architecture_agent': 'architecture-agent',
  'architect': 'architecture-agent',
  'task_agent': 'task-agent',
  'task_executor': 'task-agent',
  'code_agent': 'code-gen',
  'coding_agent': 'code-gen',
  'router_agent': 'router-agent',
  'router': 'router-agent',
  'aggregator_agent': 'aggregator-agent',
  'aggregator': 'aggregator-agent',
  'planner_agent': 'planner',
  'planner': 'planner',
  'executor_agent': 'executor',
  'executor': 'executor',
  
  // === COGNITIVE COMPONENTS ===
  'perception': 'perception',
  'cognition': 'cognition',
  'action': 'action',
  'decision_making': 'decision-making',
  'decision': 'decision-making',
  'reasoning': 'reasoning',
  'knowledge_base': 'knowledge-base',
  'knowledge': 'knowledge-base',
  
  // === MULTIMODAL & PERCEPTION ===
  'multimodal': 'multimodal',
  'multimodal_fusion': 'multimodal',
  'camera': 'camera',
  'vision': 'vision',
  'image_input': 'vision',
  'text_input': 'text-input',
  'text': 'text-input',
  'audio': 'audio',
  'audio_input': 'audio',
  'speech': 'speech',
  'speech_recognition': 'speech',
  'sensor': 'sensor',
  'sensors': 'sensor',
  'monitor': 'monitor',
  'monitoring': 'monitor',
  
  // === QUALITY & REFINEMENT ===
  'quality_evaluator': 'quality-evaluator',
  'evaluator': 'quality-evaluator',
  'prompt_enhancer': 'prompt-enhancer',
  'response_generator': 'response-generator',
  
  // === LLM & MODEL COMPONENTS ===
  'llm': 'llm',
  'large_language_model': 'llm',
  'gemini': 'llm',
  'gpt': 'llm',
  'model': 'llm',
  'transformer': 'transformer',
  'encoder': 'encoder',
  'decoder': 'decoder',
  'tokenizer': 'tokenizer',
  'attention': 'attention',
  'attention_layer': 'attention',
  'model_runtime': 'inference',
  'inference': 'inference',
  'model_serving': 'model-serving',
  'model_training': 'model-training',
  'fine_tuning': 'fine-tuning',
  
  // === NLP & TEXT PROCESSING ===
  'nlp': 'nlp',
  'natural_language': 'nlp',
  'classifier': 'classifier',
  'classification': 'classifier',
  'summarizer': 'summarizer',
  'summarization': 'summarizer',
  'translator': 'translator',
  'translation': 'translator',
  
  // === GENERATION ===
  'generator': 'generator',
  'image_generation': 'image-gen',
  'image_gen': 'image-gen',
  'code_generation': 'code-gen',
  'code_gen': 'code-gen',
  'code_generator': 'code-gen',
  
  // === RAG & RETRIEVAL ===
  'rag': 'rag',
  'rag_pipeline': 'rag',
  'retriever': 'retriever',
  'retrieval': 'retriever',
  'embedding': 'embedding',
  'embeddings': 'embedding',
  'vector_db': 'vector-db',
  'vector_database': 'vector-db',
  'vector_store': 'vector-db',
  'vector_search': 'vector-db',
  
  // === MEMORY (each type unique) ===
  'memory': 'memory',
  'context_memory': 'context-memory',
  'context': 'context-memory',
  'session_memory': 'session-memory',
  'long_term_memory': 'long-term-memory',
  'ltm': 'long-term-memory',
  'short_term_memory': 'short-term-memory',
  'stm': 'short-term-memory',
  'session': 'session',
  'conversation': 'conversation',
  'conversation_history': 'conversation',
  
  // === TOOLS & INTEGRATIONS ===
  'tools': 'tools',
  'tool': 'tools',
  'function_calling': 'function-calling',
  'functions': 'function-calling',
  'api_endpoint': 'api-endpoint',
  'api': 'api-endpoint',
  'web_search': 'web-search',
  'search': 'web-search',
  'database': 'database',
  'db': 'database',
  'cache': 'cache',
  'caching': 'cache',
  'queue': 'queue',
  'message_queue': 'queue',
  
  // === INFRASTRUCTURE ===
  'scheduler': 'scheduler',
  'load_balancer': 'load-balancer',
  'balancer': 'load-balancer',
  
  // === PIPELINES & WORKFLOWS ===
  'workflow': 'workflow',
  'agentic_loop': 'agentic-loop',
  'loop': 'agentic-loop',
  'pipeline': 'data-pipeline',
  'data_pipeline': 'data-pipeline',
  
  // === SAFETY & GUARDRAILS ===
  'guardrails': 'guardrails',
  'safety': 'guardrails',
  'content_safety': 'guardrails',
  'model_armor': 'guardrails',
  
  // === MCP (Model Context Protocol) ===
  'mcp_client': 'mcp-client',
  'mcp_server': 'mcp-server',
  
  // === USER & INPUT ===
  'user': 'user-request',
  'user_request': 'user-request',
  'user_input': 'user-request',
  'input': 'user-request',
  
  // === OTHER AI COMPONENTS ===
  'chatbot': 'chatbot',
  'chat': 'chatbot',
  'brain': 'brain',
  'neural_network': 'neural-network',
  'nn': 'neural-network',
  'prompt': 'prompt',
  
  // === QUALITY & VALIDATION ===
  'quality_validator': 'quality-evaluator',
  'validator': 'quality-evaluator',
  'feedback_loop': 'agentic-loop',
  'feedback_loop_engine': 'agentic-loop',
  'feedback': 'agentic-loop',
  'learning_optimization': 'model-training',
  'learning_optimization_store': 'model-training',
  'optimization': 'model-training',
  'learning': 'model-training',
  
  // === STORAGE & DATA ===
  'vector_knowledge': 'vector-db',
  'vector_knowledge_store': 'vector-db',
  'knowledge_store': 'knowledge-base',
  'shared_knowledge': 'knowledge-base',
  'shared_knowledge_base': 'knowledge-base',
  'database_proxy': 'database',
  'db_proxy': 'database',
  'file_system': 'tools',
  'file_system_manager': 'tools',
  'file_manager': 'tools',
  
  // === SECURITY & ACCESS ===
  'iam_controller': 'guardrails',
  'iam': 'guardrails',
  'access_control': 'guardrails',
  'audit_logger': 'monitor',
  'audit': 'monitor',
  'logger': 'monitor',
  'agent_monitoring': 'monitor',
  
  // === INTEGRATION & API ===
  'api_gateway': 'api-endpoint',
  'gateway': 'api-endpoint',
  'integration_hub': 'api-endpoint',
  'integration': 'api-endpoint',
  'external_apis': 'api-endpoint',
  
  // === AGENTS (more specific) ===
  'workflow_engine': 'workflow',
  'task_queue': 'queue',
  'decision_support': 'decision-making',
  'decision_support_agent': 'decision-making',
  'business_solutions': 'specialist-agent',
  'business_solutions_agent': 'specialist-agent',
  'code_generation_agent': 'code-gen',
  'presales_agent': 'specialist-agent',
  'presales': 'specialist-agent',
};

// Known service base keys for icon mapping/detection
export const KNOWN_SERVICE_KEYS = [
  // GCP
  'cloud_cdn', 'cloud_load_balancing', 'compute_engine', 'cloud_run', 'gke',
  'cloud_sql', 'cloud_spanner', 'alloydb', 'bigquery', 'cloud_storage',
  'memorystore', 'pubsub', 'cloud_functions', 'cloud_armor',
  'cloud_monitoring', 'cloud_logging', 'cloud_trace', 'secret_manager',
  'cloud_kms', 'vertex_ai', 'dataflow', 'dataproc', 'cloud_composer',
  'firestore', 'bigtable', 'api_gateway', 'apigee', 'cloud_build',
  // AI/ML Components (for agentic AI architectures)
  'agent', 'coordinator', 'subagent', 'llm', 'brain', 'mcp_client', 'mcp_server',
  'tools', 'agentic_loop', 'memory', 'session', 'guardrails', 'vector_db',
  'embedding', 'rag', 'chatbot', 'conversation', 'inference', 'model_serving',
  'model_training', 'neural_network', 'fine_tuning', 'workflow', 'api_endpoint',
  'data_pipeline', 'function_calling', 'prompt',
  // Actor icons
  'user', 'users_group', 'developer', 'admin', 'devops',
  'artifact_registry', 'cloud_nat', 'cloud_vpn', 'cloud_interconnect',
  // AWS
  'cloudfront', 'elb', 'alb', 'nlb', 'ec2', 'lambda', 'ecs', 'fargate', 'eks',
  'app_runner', 'rds', 'aurora', 'dynamodb', 's3', 'elasticache', 'redis',
  'sqs', 'sns', 'kinesis', 'eventbridge', 'waf', 'shield',
  'cloudwatch', 'cloudtrail', 'secrets_manager', 'kms', 'cognito',
  'route53', 'sagemaker', 'glue', 'athena', 'redshift', 'step_functions',
  'amplify', 'appsync',
  // Azure
  'azure_cdn', 'azure_front_door', 'azure_lb', 'azure_app_gateway',
  'azure_vm', 'azure_functions', 'azure_app_service', 'azure_container_apps',
  'aks', 'azure_sql', 'cosmos_db', 'azure_mysql', 'azure_postgresql',
  'blob_storage', 'azure_files', 'azure_cache', 'azure_service_bus',
  'azure_event_hub', 'azure_event_grid', 'azure_api_management',
  'azure_waf', 'azure_firewall', 'azure_monitor', 'azure_log_analytics',
  'azure_key_vault', 'azure_ad', 'azure_ml', 'azure_synapse',
  'azure_databricks', 'azure_data_factory',
];

// Extract base service key from a unique key (e.g., "ec2_web" -> "ec2", "compute_engine_worker" -> "compute_engine")
export function extractBaseServiceKey(uniqueKey: string): string {
  const lowerKey = uniqueKey.toLowerCase();
  
  // Sort by length descending to match longer keys first (e.g., "cloud_load_balancing" before "cloud")
  const sortedKeys = [...KNOWN_SERVICE_KEYS].sort((a, b) => b.length - a.length);
  
  for (const baseKey of sortedKeys) {
    if (lowerKey === baseKey || lowerKey.startsWith(`${baseKey}_`)) {
      return baseKey;
    }
  }
  
  // If no match found, return the original key
  return uniqueKey;
}

// AI/Agent service keys - these use the aiAgent node type for different visual style
export const AI_AGENT_SERVICE_KEYS = new Set([
  // Agents
  'agent', 'ai_agent', 'coordinator', 'orchestrator', 'subagent', 'specialist_agent',
  'research_agent', 'researcher', 'data_analyst', 'analyst', 'content_creator', 'writer',
  'quality_reviewer', 'reviewer', 'architecture_agent', 'architect', 'task_agent',
  'router_agent', 'router', 'aggregator_agent', 'aggregator', 'planner', 'executor',
  'coordinator_agent', 'workflow_engine', 'task_queue', 'analysis_agent',
  'decision_support', 'decision_support_agent', 'business_solutions', 'business_solutions_agent',
  'code_generation_agent', 'presales_agent', 'presales',
  // Cognitive
  'perception', 'cognition', 'action', 'decision_making', 'decision', 'reasoning',
  'knowledge_base', 'knowledge', 'brain', 'shared_knowledge', 'shared_knowledge_base',
  // Multimodal
  'multimodal', 'camera', 'vision', 'text_input', 'audio', 'speech', 'sensor', 'monitor',
  'agent_monitoring', 'monitoring',
  // LLM & Models
  'llm', 'model', 'transformer', 'encoder', 'decoder', 'tokenizer', 'attention',
  'inference', 'generator', 'classifier', 'summarizer', 'translator',
  'learning', 'optimization', 'learning_optimization', 'learning_optimization_store',
  // NLP
  'nlp', 'natural_language', 'image_generation', 'code_generation',
  // RAG & Memory
  'rag', 'retriever', 'embedding', 'vector_db', 'memory', 'context_memory',
  'session_memory', 'long_term_memory', 'short_term_memory', 'conversation',
  'vector_knowledge', 'vector_knowledge_store', 'knowledge_store',
  // Tools
  'tools', 'function_calling', 'web_search', 'cache', 'queue',
  'database', 'database_proxy', 'db_proxy', 'file_system', 'file_system_manager', 'file_manager',
  // Workflows
  'agentic_loop', 'workflow', 'pipeline', 'feedback_loop', 'feedback_loop_engine', 'feedback',
  // Safety & Quality
  'guardrails', 'safety', 'quality_validator', 'quality_validation', 'validator',
  'iam_controller', 'iam', 'access_control', 'audit_logger', 'audit', 'logger',
  // Integration
  'api_gateway', 'gateway', 'integration_hub', 'integration', 'external_apis',
  // MCP
  'mcp_client', 'mcp_server',
  // User
  'user', 'user_request', 'user_input', 'input', 'chatbot', 'prompt',
]);

// Get category from service key for AI nodes
export function getCategoryFromServiceKey(serviceKey: string): string {
  const key = serviceKey.toLowerCase();
  
  if (key.includes('agent') || key.includes('coordinator') || key.includes('orchestrator') || 
      key.includes('router') || key.includes('aggregator') || key.includes('planner') || 
      key.includes('executor') || key.includes('user')) {
    return 'agent';
  }
  if (key.includes('perception') || key.includes('camera') || key.includes('vision') || 
      key.includes('audio') || key.includes('speech') || key.includes('sensor') || 
      key.includes('multimodal') || key.includes('input')) {
    return 'perception';
  }
  if (key.includes('cognition') || key.includes('reasoning') || key.includes('decision') || 
      key.includes('knowledge') || key.includes('brain') || key.includes('attention')) {
    return 'cognition';
  }
  if (key.includes('action') || key.includes('execute') || key.includes('task') || 
      key.includes('monitor') || key.includes('output')) {
    return 'action';
  }
  if (key.includes('memory') || key.includes('context') || key.includes('session') || 
      key.includes('conversation') || key.includes('cache') || key.includes('store')) {
    return 'memory';
  }
  if (key.includes('tool') || key.includes('function') || key.includes('api') || 
      key.includes('search') || key.includes('retriev') || key.includes('database')) {
    return 'tool';
  }
  if (key.includes('llm') || key.includes('model') || key.includes('transformer') || 
      key.includes('encoder') || key.includes('decoder') || key.includes('embedding') || 
      key.includes('generator') || key.includes('inference') || key.includes('rag')) {
    return 'model';
  }
  return 'default';
}

// Check if a service key is an AI/Agent type
export function isAIAgentService(serviceKey: string, provider?: string): boolean {
  const key = serviceKey.toLowerCase().replace(/-/g, '_');
  
  // If provider is explicitly 'ai' or 'agent', use AI node type
  if (provider?.toLowerCase() === 'ai' || provider?.toLowerCase() === 'agent') {
    return true;
  }

  // If provider is a known cloud provider, strictly DO NOT treat as AI unless explicitly Vertex/Sagemaker/etc
  // This fixes the issue where "cloud_monitoring" (GCP) gets caught by "monitoring" (AI)
  if (provider && ['gcp', 'aws', 'azure', 'google', 'amazon', 'microsoft'].includes(provider.toLowerCase())) {
    // Exception for known AI services on cloud providers
    const cloudAIServices = [
      'vertex', 'sagemaker', 'bedrock', 'openai', 'anthropic', 'gemini', 
      'copilot', 'duet', 'machine_learning', 'ai_platform'
    ];
    if (cloudAIServices.some(s => key.includes(s))) {
      return true;
    }
    return false;
  }
  
  // Check if key matches any AI service pattern
  if (AI_AGENT_SERVICE_KEYS.has(key)) {
    return true;
  }
  
  // Check for partial matches, BUT exclude if it matches a known non-AI service key
  // e.g. "cloud_monitoring" contains "monitoring", but should not be AI
  for (const aiKey of AI_AGENT_SERVICE_KEYS) {
    if (key.startsWith(aiKey) || key.includes(`_${aiKey}`) || key.includes(`${aiKey}_`)) {
      // Double check it's not a known standard service
      const isKnownStandardService = KNOWN_SERVICE_KEYS.some(k => 
        (key === k || key.startsWith(`${k}_`)) && !AI_AGENT_SERVICE_KEYS.has(k)
      );
      
      if (!isKnownStandardService) {
        return true;
      }
    }
  }
  
  return false;
}
