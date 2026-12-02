"use client";

import { useState, useRef, useEffect } from "react";

interface Props {
  value: string;
  onChange: (val: string) => void;
  suggestions: string[];
  placeholder?: string;
  className?: string;
}

export default function AutocompleteInput({ value, onChange, suggestions, placeholder, className }: Props) {
  const [open, setOpen] = useState(false);
  const [filtered, setFiltered] = useState<string[]>([]);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (value.length > 0) {
      const lower = value.toLowerCase();
      setFiltered(suggestions.filter(s => s.toLowerCase().includes(lower) && s.toLowerCase() !== lower).slice(0, 8));
    } else {
      setFiltered(suggestions.slice(0, 8));
    }
  }, [value, suggestions]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  return (
    <div ref={ref} className="relative flex-1">
      <input
        type="text"
        value={value}
        onChange={e => { onChange(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        placeholder={placeholder}
        className={className}
      />
      {open && filtered.length > 0 && (
        <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-lg max-h-48 overflow-y-auto">
          {filtered.map((s, i) => (
            <button
              key={i}
              type="button"
              onClick={() => { onChange(s); setOpen(false); }}
              className="w-full text-left px-3 py-2 text-xs text-slate-700 hover:bg-amber-50 hover:text-amber-800 transition-colors border-b border-slate-50 last:border-0"
            >
              {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// === Suggestion Data ===

export const TECH_STACK_SUGGESTIONS = [
  // Compute
  'Cloud Run', 'Cloud Functions', 'GKE (Google Kubernetes Engine)', 'Compute Engine', 'App Engine',
  'AWS Lambda', 'Amazon ECS', 'Amazon EKS', 'AWS Fargate', 'EC2',
  'Azure Functions', 'Azure Kubernetes Service (AKS)', 'Azure Container Apps', 'Azure App Service',
  // Data
  'BigQuery', 'Cloud SQL', 'Cloud Spanner', 'Firestore', 'Cloud Storage', 'Bigtable',
  'Amazon RDS', 'Amazon DynamoDB', 'Amazon S3', 'Amazon Redshift', 'Amazon Aurora',
  'Azure SQL Database', 'Cosmos DB', 'Azure Blob Storage',
  // Messaging
  'Pub/Sub', 'Cloud Tasks', 'Eventarc',
  'Amazon SQS', 'Amazon SNS', 'Amazon EventBridge', 'Amazon Kinesis',
  'Azure Service Bus', 'Azure Event Grid', 'Azure Event Hubs',
  // AI/ML
  'Vertex AI', 'Cloud AI Platform', 'Document AI', 'Vision AI', 'Speech-to-Text',
  'Amazon SageMaker', 'Amazon Bedrock', 'Amazon Comprehend',
  'Azure OpenAI Service', 'Azure Machine Learning', 'Azure Cognitive Services',
  // Networking
  'Cloud Load Balancing', 'Cloud CDN', 'Cloud Armor', 'VPC',
  'Elastic Load Balancing', 'CloudFront', 'AWS WAF',
  'Azure Front Door', 'Azure Application Gateway',
  // DevOps
  'Cloud Build', 'Artifact Registry', 'Cloud Deploy',
  'AWS CodePipeline', 'AWS CodeBuild', 'Amazon ECR',
  'Azure DevOps', 'Azure Container Registry',
  // Monitoring
  'Cloud Monitoring', 'Cloud Logging', 'Cloud Trace',
  'Amazon CloudWatch', 'AWS X-Ray',
  'Azure Monitor', 'Application Insights',
  // Security
  'Cloud IAM', 'Secret Manager', 'Cloud KMS', 'Cloud Armor',
  'AWS IAM', 'AWS Secrets Manager', 'AWS KMS',
  'Azure AD', 'Azure Key Vault',
  // Open Source / Other
  'Kubernetes', 'Docker', 'Terraform', 'Helm', 'Istio', 'Envoy',
  'PostgreSQL', 'MongoDB', 'Redis', 'Elasticsearch', 'Kafka', 'RabbitMQ',
  'React', 'Next.js', 'Node.js', 'Python', 'Go', 'Java', 'Spring Boot',
  'GraphQL', 'gRPC', 'REST API', 'OpenAPI',
];

export const RISK_SUGGESTIONS = [
  'Vendor lock-in', 'Data migration complexity', 'Integration complexity',
  'Performance bottleneck', 'Cost overrun', 'Security vulnerability',
  'Skill gap in team', 'Regulatory non-compliance', 'Data loss risk',
  'Downtime during migration', 'API rate limiting', 'Latency issues',
  'Scalability limits', 'Single point of failure', 'Third-party dependency',
  'Network bandwidth constraints', 'Data consistency challenges',
  'Certificate/credential management', 'Multi-region complexity',
  'Schema migration risk', 'Backward compatibility issues',
  'Monitoring blind spots', 'Disaster recovery gaps',
  'Budget approval delays', 'Resource availability risk',
  'Change management resistance', 'Technical debt accumulation',
];

export const WHEN_TO_USE_SUGGESTIONS = [
  'High-traffic web applications needing auto-scaling',
  'Event-driven microservices architecture',
  'Real-time data processing pipelines',
  'Machine learning inference at scale',
  'Multi-region global deployment',
  'Serverless cost-optimized workloads',
  'Containerized application modernization',
  'Batch processing / ETL workloads',
  'IoT data ingestion and processing',
  'Hybrid cloud deployments',
  'API-first platform architecture',
  'Legacy system modernization',
  'Data lake / data warehouse solutions',
  'Content delivery and media streaming',
  'CI/CD pipeline automation',
  'B2B SaaS platform architecture',
  'E-commerce high-availability platform',
  'Financial transaction processing',
  'Healthcare data compliance workloads',
  'Multi-tenant platform architecture',
];

export const WHEN_TO_AVOID_SUGGESTIONS = [
  'Simple static websites with low traffic',
  'Budget-constrained projects under €50K',
  'Teams without cloud expertise',
  'Strict on-premise regulatory requirements',
  'Single-user internal tools',
  'Prototype / proof-of-concept only',
  'Legacy monolith with no refactoring budget',
  'Sub-second latency requirements',
  'Air-gapped / offline environments',
  'Very small data volumes (< 1GB)',
  'Short-lived projects (< 3 months)',
  'When existing solution meets requirements',
  'No DevOps team available for operations',
  'Client requires specific vendor exclusion',
  'Highly regulated environment without compliance certification',
];
