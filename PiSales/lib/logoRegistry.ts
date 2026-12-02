/**
 * Logo Registry for Architecture Designer
 * Maps service/tool names to their SVG logos from /public/logo-cloud/logos/
 * Diana AI uses this to find appropriate logos when designing architectures
 */

// Categories for organizing logos
export type LogoCategory = 
  | 'cloud_provider'
  | 'database'
  | 'analytics'
  | 'devops'
  | 'monitoring'
  | 'messaging'
  | 'storage'
  | 'compute'
  | 'security'
  | 'ai_ml'
  | 'integration'
  | 'erp'
  | 'crm'
  | 'programming'
  | 'framework'
  | 'tool'
  | 'other';

export interface LogoEntry {
  name: string;
  file: string;
  category: LogoCategory;
  aliases: string[];
  keywords: string[];
}

// Comprehensive logo registry mapping common names to SVG files
export const LOGO_REGISTRY: Record<string, LogoEntry> = {
  // === CLOUD PROVIDERS ===
  'aws': {
    name: 'Amazon Web Services',
    file: 'aws.svg',
    category: 'cloud_provider',
    aliases: ['amazon', 'amazon web services'],
    keywords: ['cloud', 'aws', 'amazon'],
  },
  'gcp': {
    name: 'Google Cloud Platform',
    file: 'google-cloud.svg',
    category: 'cloud_provider',
    aliases: ['google cloud', 'google cloud platform'],
    keywords: ['cloud', 'gcp', 'google'],
  },
  'azure': {
    name: 'Microsoft Azure',
    file: 'microsoft-azure.svg',
    category: 'cloud_provider',
    aliases: ['microsoft azure'],
    keywords: ['cloud', 'azure', 'microsoft'],
  },
  'digital_ocean': {
    name: 'Digital Ocean',
    file: 'digital-ocean.svg',
    category: 'cloud_provider',
    aliases: ['digitalocean'],
    keywords: ['cloud', 'hosting'],
  },
  'heroku': {
    name: 'Heroku',
    file: 'heroku-icon.svg',
    category: 'cloud_provider',
    aliases: [],
    keywords: ['paas', 'hosting'],
  },
  'cloudflare': {
    name: 'Cloudflare',
    file: 'cloudflare-icon.svg',
    category: 'cloud_provider',
    aliases: [],
    keywords: ['cdn', 'security', 'dns'],
  },

  // === AWS SERVICES ===
  'aws_s3': {
    name: 'Amazon S3',
    file: 'aws-s3.svg',
    category: 'storage',
    aliases: ['s3', 'amazon s3', 'simple storage service'],
    keywords: ['storage', 'object', 'bucket'],
  },
  'aws_ec2': {
    name: 'Amazon EC2',
    file: 'aws-ec2.svg',
    category: 'compute',
    aliases: ['ec2', 'elastic compute'],
    keywords: ['compute', 'vm', 'instance'],
  },
  'aws_lambda': {
    name: 'AWS Lambda',
    file: 'aws-lambda.svg',
    category: 'compute',
    aliases: ['lambda'],
    keywords: ['serverless', 'function'],
  },
  'aws_rds': {
    name: 'Amazon RDS',
    file: 'aws-rds.svg',
    category: 'database',
    aliases: ['rds', 'relational database service'],
    keywords: ['database', 'sql', 'managed'],
  },
  'aws_dynamodb': {
    name: 'Amazon DynamoDB',
    file: 'aws-dynamodb.svg',
    category: 'database',
    aliases: ['dynamodb'],
    keywords: ['nosql', 'database', 'key-value'],
  },
  'aws_sqs': {
    name: 'Amazon SQS',
    file: 'aws-sqs.svg',
    category: 'messaging',
    aliases: ['sqs', 'simple queue service'],
    keywords: ['queue', 'messaging'],
  },
  'aws_sns': {
    name: 'Amazon SNS',
    file: 'aws-sns.svg',
    category: 'messaging',
    aliases: ['sns', 'simple notification service'],
    keywords: ['notification', 'pubsub'],
  },
  'aws_kinesis': {
    name: 'Amazon Kinesis',
    file: 'aws-kinesis.svg',
    category: 'analytics',
    aliases: ['kinesis'],
    keywords: ['streaming', 'real-time'],
  },
  'aws_redshift': {
    name: 'Amazon Redshift',
    file: 'aws-redshift.svg',
    category: 'analytics',
    aliases: ['redshift'],
    keywords: ['data warehouse', 'analytics'],
  },
  'aws_eks': {
    name: 'Amazon EKS',
    file: 'aws-eks.svg',
    category: 'compute',
    aliases: ['eks', 'elastic kubernetes'],
    keywords: ['kubernetes', 'container'],
  },
  'aws_ecs': {
    name: 'Amazon ECS',
    file: 'aws-ecs.svg',
    category: 'compute',
    aliases: ['ecs', 'elastic container service'],
    keywords: ['container', 'docker'],
  },
  'aws_fargate': {
    name: 'AWS Fargate',
    file: 'aws-fargate.svg',
    category: 'compute',
    aliases: ['fargate'],
    keywords: ['serverless', 'container'],
  },
  'aws_cloudfront': {
    name: 'Amazon CloudFront',
    file: 'aws-cloudfront.svg',
    category: 'cloud_provider',
    aliases: ['cloudfront'],
    keywords: ['cdn', 'edge'],
  },
  'aws_api_gateway': {
    name: 'Amazon API Gateway',
    file: 'aws-api-gateway.svg',
    category: 'integration',
    aliases: ['api gateway'],
    keywords: ['api', 'rest', 'gateway'],
  },
  'aws_cognito': {
    name: 'Amazon Cognito',
    file: 'aws-cognito.svg',
    category: 'security',
    aliases: ['cognito'],
    keywords: ['auth', 'identity'],
  },
  'aws_glue': {
    name: 'AWS Glue',
    file: 'aws-glue.svg',
    category: 'analytics',
    aliases: ['glue'],
    keywords: ['etl', 'data integration'],
  },
  'aws_athena': {
    name: 'Amazon Athena',
    file: 'aws-athena.svg',
    category: 'analytics',
    aliases: ['athena'],
    keywords: ['query', 'sql', 's3'],
  },
  'aws_step_functions': {
    name: 'AWS Step Functions',
    file: 'aws-step-functions.svg',
    category: 'integration',
    aliases: ['step functions'],
    keywords: ['workflow', 'orchestration'],
  },
  'aws_eventbridge': {
    name: 'Amazon EventBridge',
    file: 'aws-eventbridge.svg',
    category: 'messaging',
    aliases: ['eventbridge'],
    keywords: ['event', 'bus'],
  },
  'aws_cloudwatch': {
    name: 'Amazon CloudWatch',
    file: 'aws-cloudwatch.svg',
    category: 'monitoring',
    aliases: ['cloudwatch'],
    keywords: ['monitoring', 'logs', 'metrics'],
  },

  // === DATABASES ===
  'postgresql': {
    name: 'PostgreSQL',
    file: 'postgresql.svg',
    category: 'database',
    aliases: ['postgres', 'pg'],
    keywords: ['sql', 'relational', 'database'],
  },
  'mysql': {
    name: 'MySQL',
    file: 'mysql-icon.svg',
    category: 'database',
    aliases: [],
    keywords: ['sql', 'relational', 'database'],
  },
  'mongodb': {
    name: 'MongoDB',
    file: 'mongodb-icon.svg',
    category: 'database',
    aliases: ['mongo'],
    keywords: ['nosql', 'document', 'database'],
  },
  'redis': {
    name: 'Redis',
    file: 'redis.svg',
    category: 'database',
    aliases: [],
    keywords: ['cache', 'key-value', 'in-memory'],
  },
  'elasticsearch': {
    name: 'Elasticsearch',
    file: 'elasticsearch.svg',
    category: 'database',
    aliases: ['elastic', 'es'],
    keywords: ['search', 'analytics', 'logging'],
  },
  'cassandra': {
    name: 'Apache Cassandra',
    file: 'cassandra.svg',
    category: 'database',
    aliases: [],
    keywords: ['nosql', 'distributed', 'wide-column'],
  },
  'mariadb': {
    name: 'MariaDB',
    file: 'mariadb-icon.svg',
    category: 'database',
    aliases: [],
    keywords: ['sql', 'relational', 'mysql'],
  },
  'oracle': {
    name: 'Oracle',
    file: 'oracle.svg',
    category: 'database',
    aliases: ['oracle db', 'oracle database'],
    keywords: ['sql', 'enterprise', 'database'],
  },
  'sqlite': {
    name: 'SQLite',
    file: 'sqlite.svg',
    category: 'database',
    aliases: [],
    keywords: ['sql', 'embedded', 'file'],
  },
  'neo4j': {
    name: 'Neo4j',
    file: 'neo4j.svg',
    category: 'database',
    aliases: [],
    keywords: ['graph', 'database', 'nosql'],
  },
  'couchdb': {
    name: 'CouchDB',
    file: 'couchdb-icon.svg',
    category: 'database',
    aliases: ['couch'],
    keywords: ['nosql', 'document'],
  },
  'influxdb': {
    name: 'InfluxDB',
    file: 'influxdb-icon.svg',
    category: 'database',
    aliases: ['influx'],
    keywords: ['time-series', 'metrics'],
  },
  'snowflake': {
    name: 'Snowflake',
    file: 'snowflake-icon.svg',
    category: 'database',
    aliases: [],
    keywords: ['data warehouse', 'cloud', 'analytics'],
  },
  'supabase': {
    name: 'Supabase',
    file: 'supabase-icon.svg',
    category: 'database',
    aliases: [],
    keywords: ['postgres', 'backend', 'firebase alternative'],
  },
  'planetscale': {
    name: 'PlanetScale',
    file: 'planetscale.svg',
    category: 'database',
    aliases: [],
    keywords: ['mysql', 'serverless', 'vitess'],
  },

  // === ERP & ENTERPRISE ===
  'sap': {
    name: 'SAP',
    file: 'sap.svg',
    category: 'erp',
    aliases: ['sap erp', 'sap hana', 's4hana', 's/4hana'],
    keywords: ['erp', 'enterprise', 'business'],
  },
  'sap_logo': {
    name: 'SAP',
    file: 'SAP Logo SVG.svg',
    category: 'erp',
    aliases: [],
    keywords: ['erp', 'enterprise'],
  },
  'salesforce': {
    name: 'Salesforce',
    file: 'salesforce.svg',
    category: 'crm',
    aliases: ['sfdc'],
    keywords: ['crm', 'sales', 'cloud'],
  },
  'hubspot': {
    name: 'HubSpot',
    file: 'hubspot.svg',
    category: 'crm',
    aliases: [],
    keywords: ['crm', 'marketing', 'sales'],
  },
  'workday': {
    name: 'Workday',
    file: 'workday.svg',
    category: 'erp',
    aliases: [],
    keywords: ['hr', 'finance', 'enterprise'],
  },

  // === DATA & ANALYTICS ===
  'kafka': {
    name: 'Apache Kafka',
    file: 'kafka-icon.svg',
    category: 'messaging',
    aliases: ['apache kafka'],
    keywords: ['streaming', 'messaging', 'event'],
  },
  'spark': {
    name: 'Apache Spark',
    file: 'apache-spark.svg',
    category: 'analytics',
    aliases: ['apache spark'],
    keywords: ['big data', 'processing', 'analytics'],
  },
  'airflow': {
    name: 'Apache Airflow',
    file: 'airflow-icon.svg',
    category: 'devops',
    aliases: ['apache airflow'],
    keywords: ['workflow', 'orchestration', 'etl'],
  },
  'flink': {
    name: 'Apache Flink',
    file: 'apache-flink-icon.svg',
    category: 'analytics',
    aliases: ['apache flink'],
    keywords: ['streaming', 'processing'],
  },
  'hadoop': {
    name: 'Apache Hadoop',
    file: 'hadoop.svg',
    category: 'analytics',
    aliases: [],
    keywords: ['big data', 'hdfs', 'mapreduce'],
  },
  'tableau': {
    name: 'Tableau',
    file: 'tableau-icon.svg',
    category: 'analytics',
    aliases: [],
    keywords: ['visualization', 'bi', 'dashboard'],
  },
  'looker': {
    name: 'Looker',
    file: 'looker-icon.svg',
    category: 'analytics',
    aliases: [],
    keywords: ['bi', 'analytics', 'visualization'],
  },
  'metabase': {
    name: 'Metabase',
    file: 'metabase.svg',
    category: 'analytics',
    aliases: [],
    keywords: ['bi', 'analytics', 'dashboard'],
  },
  'grafana': {
    name: 'Grafana',
    file: 'grafana.svg',
    category: 'monitoring',
    aliases: [],
    keywords: ['monitoring', 'visualization', 'dashboard'],
  },
  'datadog': {
    name: 'Datadog',
    file: 'datadog-icon.svg',
    category: 'monitoring',
    aliases: [],
    keywords: ['monitoring', 'apm', 'logs'],
  },
  'splunk': {
    name: 'Splunk',
    file: 'splunk.svg',
    category: 'analytics',
    aliases: [],
    keywords: ['logging', 'siem', 'analytics'],
  },
  'dbt': {
    name: 'dbt',
    file: 'dbt-icon.svg',
    category: 'analytics',
    aliases: ['data build tool'],
    keywords: ['transformation', 'analytics', 'sql'],
  },

  // === DEVOPS & CI/CD ===
  'docker': {
    name: 'Docker',
    file: 'docker-icon.svg',
    category: 'devops',
    aliases: [],
    keywords: ['container', 'virtualization'],
  },
  'kubernetes': {
    name: 'Kubernetes',
    file: 'kubernetes.svg',
    category: 'devops',
    aliases: ['k8s'],
    keywords: ['orchestration', 'container'],
  },
  'terraform': {
    name: 'Terraform',
    file: 'terraform-icon.svg',
    category: 'devops',
    aliases: [],
    keywords: ['iac', 'infrastructure'],
  },
  'ansible': {
    name: 'Ansible',
    file: 'ansible.svg',
    category: 'devops',
    aliases: [],
    keywords: ['automation', 'configuration'],
  },
  'jenkins': {
    name: 'Jenkins',
    file: 'jenkins.svg',
    category: 'devops',
    aliases: [],
    keywords: ['ci', 'cd', 'automation'],
  },
  'github': {
    name: 'GitHub',
    file: 'github-icon.svg',
    category: 'devops',
    aliases: [],
    keywords: ['git', 'vcs', 'repository'],
  },
  'gitlab': {
    name: 'GitLab',
    file: 'gitlab-icon.svg',
    category: 'devops',
    aliases: [],
    keywords: ['git', 'ci', 'devops'],
  },
  'circleci': {
    name: 'CircleCI',
    file: 'circleci.svg',
    category: 'devops',
    aliases: [],
    keywords: ['ci', 'cd'],
  },
  'github_actions': {
    name: 'GitHub Actions',
    file: 'github-actions.svg',
    category: 'devops',
    aliases: [],
    keywords: ['ci', 'cd', 'automation'],
  },
  'argocd': {
    name: 'Argo CD',
    file: 'argo-icon.svg',
    category: 'devops',
    aliases: ['argo'],
    keywords: ['gitops', 'kubernetes', 'cd'],
  },
  'helm': {
    name: 'Helm',
    file: 'helm.svg',
    category: 'devops',
    aliases: [],
    keywords: ['kubernetes', 'package'],
  },
  'prometheus': {
    name: 'Prometheus',
    file: 'prometheus.svg',
    category: 'monitoring',
    aliases: [],
    keywords: ['monitoring', 'metrics', 'alerting'],
  },
  'vault': {
    name: 'HashiCorp Vault',
    file: 'vault-icon.svg',
    category: 'security',
    aliases: ['hashicorp vault'],
    keywords: ['secrets', 'security'],
  },
  'consul': {
    name: 'HashiCorp Consul',
    file: 'consul.svg',
    category: 'devops',
    aliases: [],
    keywords: ['service mesh', 'discovery'],
  },
  'nginx': {
    name: 'NGINX',
    file: 'nginx.svg',
    category: 'devops',
    aliases: [],
    keywords: ['web server', 'proxy', 'load balancer'],
  },

  // === MESSAGING & INTEGRATION ===
  'rabbitmq': {
    name: 'RabbitMQ',
    file: 'rabbitmq-icon.svg',
    category: 'messaging',
    aliases: ['rabbit'],
    keywords: ['queue', 'amqp', 'messaging'],
  },
  'nats': {
    name: 'NATS',
    file: 'nats-icon.svg',
    category: 'messaging',
    aliases: [],
    keywords: ['messaging', 'pubsub'],
  },
  'pulsar': {
    name: 'Apache Pulsar',
    file: 'apache.svg',
    category: 'messaging',
    aliases: [],
    keywords: ['messaging', 'streaming'],
  },
  'mulesoft': {
    name: 'MuleSoft',
    file: 'mulesoft.svg',
    category: 'integration',
    aliases: ['mule'],
    keywords: ['api', 'integration', 'esb'],
  },
  'zapier': {
    name: 'Zapier',
    file: 'zapier.svg',
    category: 'integration',
    aliases: [],
    keywords: ['automation', 'integration', 'workflow'],
  },

  // === AI & ML ===
  'openai': {
    name: 'OpenAI',
    file: 'openai-icon.svg',
    category: 'ai_ml',
    aliases: ['gpt', 'chatgpt'],
    keywords: ['ai', 'llm', 'gpt'],
  },
  'anthropic': {
    name: 'Anthropic',
    file: 'anthropic-icon.svg',
    category: 'ai_ml',
    aliases: ['claude'],
    keywords: ['ai', 'llm', 'claude'],
  },
  'huggingface': {
    name: 'Hugging Face',
    file: 'hugging-face-icon.svg',
    category: 'ai_ml',
    aliases: ['hugging face'],
    keywords: ['ml', 'transformers', 'nlp'],
  },
  'tensorflow': {
    name: 'TensorFlow',
    file: 'tensorflow.svg',
    category: 'ai_ml',
    aliases: ['tf'],
    keywords: ['ml', 'deep learning'],
  },
  'pytorch': {
    name: 'PyTorch',
    file: 'pytorch-icon.svg',
    category: 'ai_ml',
    aliases: [],
    keywords: ['ml', 'deep learning'],
  },
  'mlflow': {
    name: 'MLflow',
    file: 'mlflow.svg',
    category: 'ai_ml',
    aliases: [],
    keywords: ['mlops', 'experiment tracking'],
  },

  // === PROGRAMMING LANGUAGES ===
  'python': {
    name: 'Python',
    file: 'python.svg',
    category: 'programming',
    aliases: ['py'],
    keywords: ['language', 'scripting'],
  },
  'javascript': {
    name: 'JavaScript',
    file: 'javascript.svg',
    category: 'programming',
    aliases: ['js'],
    keywords: ['language', 'web'],
  },
  'typescript': {
    name: 'TypeScript',
    file: 'typescript-icon.svg',
    category: 'programming',
    aliases: ['ts'],
    keywords: ['language', 'typed'],
  },
  'java': {
    name: 'Java',
    file: 'java.svg',
    category: 'programming',
    aliases: [],
    keywords: ['language', 'jvm'],
  },
  'go': {
    name: 'Go',
    file: 'go.svg',
    category: 'programming',
    aliases: ['golang'],
    keywords: ['language'],
  },
  'rust': {
    name: 'Rust',
    file: 'rust.svg',
    category: 'programming',
    aliases: [],
    keywords: ['language', 'systems'],
  },
  'nodejs': {
    name: 'Node.js',
    file: 'nodejs-icon.svg',
    category: 'programming',
    aliases: ['node'],
    keywords: ['runtime', 'javascript'],
  },

  // === FRAMEWORKS ===
  'react': {
    name: 'React',
    file: 'react.svg',
    category: 'framework',
    aliases: ['reactjs'],
    keywords: ['frontend', 'ui'],
  },
  'nextjs': {
    name: 'Next.js',
    file: 'nextjs-icon.svg',
    category: 'framework',
    aliases: ['next'],
    keywords: ['react', 'fullstack'],
  },
  'vue': {
    name: 'Vue.js',
    file: 'vue.svg',
    category: 'framework',
    aliases: ['vuejs'],
    keywords: ['frontend', 'ui'],
  },
  'angular': {
    name: 'Angular',
    file: 'angular-icon.svg',
    category: 'framework',
    aliases: [],
    keywords: ['frontend', 'ui'],
  },
  'django': {
    name: 'Django',
    file: 'django-icon.svg',
    category: 'framework',
    aliases: [],
    keywords: ['python', 'backend'],
  },
  'fastapi': {
    name: 'FastAPI',
    file: 'fastapi-icon.svg',
    category: 'framework',
    aliases: [],
    keywords: ['python', 'api'],
  },
  'spring': {
    name: 'Spring',
    file: 'spring-icon.svg',
    category: 'framework',
    aliases: ['spring boot'],
    keywords: ['java', 'backend'],
  },
  'nestjs': {
    name: 'NestJS',
    file: 'nestjs.svg',
    category: 'framework',
    aliases: ['nest'],
    keywords: ['nodejs', 'backend'],
  },
  'express': {
    name: 'Express',
    file: 'express.svg',
    category: 'framework',
    aliases: ['expressjs'],
    keywords: ['nodejs', 'backend'],
  },

  // === TOOLS ===
  'jira': {
    name: 'Jira',
    file: 'jira.svg',
    category: 'tool',
    aliases: [],
    keywords: ['project management', 'agile'],
  },
  'confluence': {
    name: 'Confluence',
    file: 'confluence.svg',
    category: 'tool',
    aliases: [],
    keywords: ['documentation', 'wiki'],
  },
  'slack': {
    name: 'Slack',
    file: 'slack-icon.svg',
    category: 'tool',
    aliases: [],
    keywords: ['communication', 'chat'],
  },
  'notion': {
    name: 'Notion',
    file: 'notion-icon.svg',
    category: 'tool',
    aliases: [],
    keywords: ['documentation', 'notes'],
  },
  'figma': {
    name: 'Figma',
    file: 'figma.svg',
    category: 'tool',
    aliases: [],
    keywords: ['design', 'ui'],
  },
  'postman': {
    name: 'Postman',
    file: 'postman-icon.svg',
    category: 'tool',
    aliases: [],
    keywords: ['api', 'testing'],
  },
  'stripe': {
    name: 'Stripe',
    file: 'stripe.svg',
    category: 'tool',
    aliases: [],
    keywords: ['payments', 'billing'],
  },
  'twilio': {
    name: 'Twilio',
    file: 'twilio-icon.svg',
    category: 'tool',
    aliases: [],
    keywords: ['sms', 'communication'],
  },
  'auth0': {
    name: 'Auth0',
    file: 'auth0-icon.svg',
    category: 'security',
    aliases: [],
    keywords: ['auth', 'identity'],
  },
  'okta': {
    name: 'Okta',
    file: 'okta-icon.svg',
    category: 'security',
    aliases: [],
    keywords: ['auth', 'identity', 'sso'],
  },
  'sendgrid': {
    name: 'SendGrid',
    file: 'sendgrid-icon.svg',
    category: 'tool',
    aliases: [],
    keywords: ['email', 'transactional'],
  },
  'segment': {
    name: 'Segment',
    file: 'segment-icon.svg',
    category: 'analytics',
    aliases: [],
    keywords: ['cdp', 'analytics', 'data'],
  },
  'amplitude': {
    name: 'Amplitude',
    file: 'amplitude-icon.svg',
    category: 'analytics',
    aliases: [],
    keywords: ['analytics', 'product'],
  },
  'mixpanel': {
    name: 'Mixpanel',
    file: 'mixpanel.svg',
    category: 'analytics',
    aliases: [],
    keywords: ['analytics', 'product'],
  },
  'sentry': {
    name: 'Sentry',
    file: 'sentry-icon.svg',
    category: 'monitoring',
    aliases: [],
    keywords: ['error tracking', 'monitoring'],
  },
  'new_relic': {
    name: 'New Relic',
    file: 'new-relic-icon.svg',
    category: 'monitoring',
    aliases: ['newrelic'],
    keywords: ['apm', 'monitoring'],
  },
  'pagerduty': {
    name: 'PagerDuty',
    file: 'pagerduty-icon.svg',
    category: 'monitoring',
    aliases: [],
    keywords: ['alerting', 'incident'],
  },
  'opsgenie': {
    name: 'Opsgenie',
    file: 'opsgenie.svg',
    category: 'monitoring',
    aliases: [],
    keywords: ['alerting', 'incident'],
  },
};

// Build reverse lookup maps for fast searching
const aliasMap = new Map<string, string>();
const keywordMap = new Map<string, string[]>();

Object.entries(LOGO_REGISTRY).forEach(([key, entry]) => {
  // Map aliases to keys
  entry.aliases.forEach(alias => {
    aliasMap.set(alias.toLowerCase(), key);
  });
  
  // Map keywords to keys
  entry.keywords.forEach(keyword => {
    const existing = keywordMap.get(keyword.toLowerCase()) || [];
    existing.push(key);
    keywordMap.set(keyword.toLowerCase(), existing);
  });
});

/**
 * Find a logo by service name, alias, or keyword
 * Returns the path to the SVG file or null if not found
 */
export function findLogo(query: string): string | null {
  const normalizedQuery = query.toLowerCase().replace(/[_-]/g, ' ').trim();
  const directKey = normalizedQuery.replace(/ /g, '_');
  
  // 1. Direct key match
  const directMatch = LOGO_REGISTRY[directKey];
  if (directMatch) {
    return `/logo-cloud/logos/${directMatch.file}`;
  }
  
  // 2. Alias match
  const aliasKey = aliasMap.get(normalizedQuery);
  if (aliasKey) {
    const aliasMatch = LOGO_REGISTRY[aliasKey];
    if (aliasMatch) {
      return `/logo-cloud/logos/${aliasMatch.file}`;
    }
  }
  
  // 3. Partial name match
  for (const entry of Object.values(LOGO_REGISTRY)) {
    if (entry.name.toLowerCase().includes(normalizedQuery) || 
        normalizedQuery.includes(entry.name.toLowerCase())) {
      return `/logo-cloud/logos/${entry.file}`;
    }
  }
  
  // 4. Keyword match (return first match)
  const keywordKeys = keywordMap.get(normalizedQuery);
  if (keywordKeys && keywordKeys.length > 0) {
    const firstKey = keywordKeys[0];
    const keywordMatch = firstKey ? LOGO_REGISTRY[firstKey] : undefined;
    if (keywordMatch) {
      return `/logo-cloud/logos/${keywordMatch.file}`;
    }
  }
  
  return null;
}

/**
 * Get logo entry with full metadata
 */
export function getLogoEntry(query: string): LogoEntry | null {
  const normalizedQuery = query.toLowerCase().replace(/[_-]/g, ' ').trim();
  
  // Direct key match
  const directKey = normalizedQuery.replace(/ /g, '_');
  const directEntry = LOGO_REGISTRY[directKey];
  if (directEntry) {
    return directEntry;
  }
  
  // Alias match
  const aliasKey = aliasMap.get(normalizedQuery);
  const aliasEntry = aliasKey ? LOGO_REGISTRY[aliasKey] : undefined;
  if (aliasEntry) {
    return aliasEntry;
  }
  
  return null;
}

/**
 * Get all logos in a category
 */
export function getLogosByCategory(category: LogoCategory): LogoEntry[] {
  return Object.values(LOGO_REGISTRY).filter(entry => entry.category === category);
}

/**
 * Search logos by keyword
 */
export function searchLogos(query: string): LogoEntry[] {
  const normalizedQuery = query.toLowerCase();
  const results: LogoEntry[] = [];
  const seen = new Set<string>();
  
  for (const [key, entry] of Object.entries(LOGO_REGISTRY)) {
    if (seen.has(key)) continue;
    
    // Check name, aliases, and keywords
    if (entry.name.toLowerCase().includes(normalizedQuery) ||
        entry.aliases.some(a => a.toLowerCase().includes(normalizedQuery)) ||
        entry.keywords.some(k => k.toLowerCase().includes(normalizedQuery))) {
      results.push(entry);
      seen.add(key);
    }
  }
  
  return results;
}

/**
 * Get all available logo categories
 */
export function getAllCategories(): LogoCategory[] {
  const categories = new Set<LogoCategory>();
  Object.values(LOGO_REGISTRY).forEach(entry => categories.add(entry.category));
  return Array.from(categories);
}
