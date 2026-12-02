// Terraform Parser Utility
// Parses Terraform (.tf) files and extracts resources, connections, and configurations

export interface TerraformResource {
  id: string;
  type: string; // e.g., "google_compute_instance", "aws_ec2_instance"
  name: string; // resource name
  displayName: string; // human-readable name
  provider: 'aws' | 'azure' | 'gcp';
  category: string; // Compute, Storage, Database, Network, etc.
  icon: string; // icon name for the service
  config: Record<string, any>; // all configuration parameters
  dependencies: string[]; // IDs of resources this depends on
  x?: number;
  y?: number;
}

export interface TerraformConnection {
  from: string;
  to: string;
  label?: string;
  type: 'solid' | 'dashed';
}

// Map Terraform resource types to cloud providers and categories
// isMainService: true means it will be shown on canvas, false means it's a sub-resource (only in config)
const RESOURCE_MAPPING: Record<string, { provider: 'aws' | 'azure' | 'gcp', category: string, icon: string, displayName: string, isMainService: boolean }> = {
  // GCP Compute - MAIN SERVICES
  'google_compute_instance': { provider: 'gcp', category: 'Compute', icon: 'Compute-Engine', displayName: 'Compute Engine', isMainService: true },
  'google_compute_instance_group': { provider: 'gcp', category: 'Compute', icon: 'Compute-Engine', displayName: 'Instance Group', isMainService: false },
  
  // GCP Load Balancing - MAIN SERVICE (only show the forwarding rule as main LB)
  'google_compute_backend_service': { provider: 'gcp', category: 'Network', icon: 'Cloud-Load-Balancing', displayName: 'Backend Service', isMainService: false },
  'google_compute_url_map': { provider: 'gcp', category: 'Network', icon: 'Cloud-Load-Balancing', displayName: 'URL Map', isMainService: false },
  'google_compute_target_http_proxy': { provider: 'gcp', category: 'Network', icon: 'Cloud-Load-Balancing', displayName: 'HTTP Proxy', isMainService: false },
  'google_compute_global_forwarding_rule': { provider: 'gcp', category: 'Network', icon: 'Cloud-Load-Balancing', displayName: 'Cloud Load Balancing', isMainService: true },
  'google_compute_health_check': { provider: 'gcp', category: 'Network', icon: 'Cloud-Load-Balancing', displayName: 'Health Check', isMainService: false },
  
  // GCP Database - MAIN SERVICE (only show the instance)
  'google_sql_database_instance': { provider: 'gcp', category: 'Database', icon: 'Cloud-SQL', displayName: 'Cloud SQL', isMainService: true },
  'google_sql_database': { provider: 'gcp', category: 'Database', icon: 'Cloud-SQL', displayName: 'SQL Database', isMainService: false },
  'google_sql_user': { provider: 'gcp', category: 'Database', icon: 'Cloud-SQL', displayName: 'SQL User', isMainService: false },
  
  // GCP Network
  'google_compute_firewall': { provider: 'gcp', category: 'Network', icon: 'Cloud-Firewall-Rules', displayName: 'Cloud Firewall', isMainService: false },
  'google_compute_network': { provider: 'gcp', category: 'Network', icon: 'Virtual-Private-Cloud', displayName: 'VPC', isMainService: true },
  
  // GCP Storage
  'google_storage_bucket': { provider: 'gcp', category: 'Storage', icon: 'Cloud-Storage', displayName: 'Cloud Storage', isMainService: true },
  
  // AWS Compute
  'aws_instance': { provider: 'aws', category: 'Compute', icon: 'EC2', displayName: 'EC2 Instance', isMainService: true },
  'aws_autoscaling_group': { provider: 'aws', category: 'Compute', icon: 'Auto Scaling', displayName: 'Auto Scaling Group', isMainService: true },
  
  // AWS Load Balancing
  'aws_lb': { provider: 'aws', category: 'Network', icon: 'Elastic Load Balancing', displayName: 'Load Balancer', isMainService: true },
  'aws_lb_target_group': { provider: 'aws', category: 'Network', icon: 'Elastic Load Balancing', displayName: 'Target Group', isMainService: false },
  
  // AWS Database
  'aws_db_instance': { provider: 'aws', category: 'Database', icon: 'RDS', displayName: 'RDS Instance', isMainService: true },
  'aws_dynamodb_table': { provider: 'aws', category: 'Database', icon: 'DynamoDB', displayName: 'DynamoDB', isMainService: true },
  
  // AWS Storage
  'aws_s3_bucket': { provider: 'aws', category: 'Storage', icon: 'S3', displayName: 'S3 Bucket', isMainService: true },
  
  // AWS Network
  'aws_vpc': { provider: 'aws', category: 'Network', icon: 'VPC', displayName: 'VPC', isMainService: true },
  'aws_security_group': { provider: 'aws', category: 'Network', icon: 'VPC', displayName: 'Security Group', isMainService: false },
  
  // Azure Compute
  'azurerm_virtual_machine': { provider: 'azure', category: 'Compute', icon: 'Virtual Machines', displayName: 'Virtual Machine', isMainService: true },
  'azurerm_linux_virtual_machine': { provider: 'azure', category: 'Compute', icon: 'Virtual Machines', displayName: 'Linux VM', isMainService: true },
  
  // Azure Database
  'azurerm_sql_database': { provider: 'azure', category: 'Database', icon: 'SQL Database', displayName: 'SQL Database', isMainService: true },
  'azurerm_cosmosdb_account': { provider: 'azure', category: 'Database', icon: 'Cosmos DB', displayName: 'Cosmos DB', isMainService: true },
  
  // Azure Storage
  'azurerm_storage_account': { provider: 'azure', category: 'Storage', icon: 'Storage Accounts', displayName: 'Storage Account', isMainService: true },
  
  // Azure Network
  'azurerm_virtual_network': { provider: 'azure', category: 'Network', icon: 'Virtual Networks', displayName: 'Virtual Network', isMainService: true },
  'azurerm_load_balancer': { provider: 'azure', category: 'Network', icon: 'Load Balancer', displayName: 'Load Balancer', isMainService: true },
};

/**
 * Parse Terraform file content and extract resources
 */
export function parseTerraformFile(content: string): { resources: TerraformResource[], connections: TerraformConnection[] } {
  const allResources: TerraformResource[] = [];
  const mainResources: TerraformResource[] = [];
  const connections: TerraformConnection[] = [];
  
  // Remove comments
  const cleanContent = content
    .split('\n')
    .filter(line => !line.trim().startsWith('#') && !line.trim().startsWith('//'))
    .join('\n');
  
  // Extract resource blocks using regex
  const resourceRegex = /resource\s+"([^"]+)"\s+"([^"]+)"\s*\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}/gs;
  let match;
  
  while ((match = resourceRegex.exec(cleanContent)) !== null) {
    const resourceType = match[1];
    const resourceName = match[2];
    const resourceBody = match[3];
    
    if (!resourceType || !resourceName || !resourceBody) continue;
    
    // Get resource mapping
    const mapping = RESOURCE_MAPPING[resourceType];
    if (!mapping) {
      console.warn(`Unknown resource type: ${resourceType}`);
      continue;
    }
    
    // Parse configuration from resource body
    const config = parseResourceConfig(resourceBody);
    
    // Extract dependencies from references
    const dependencies = extractDependencies(resourceBody);
    
    // Create resource ID
    const resourceId = `${resourceType}.${resourceName}`;
    
    // Create resource object
    const resource: TerraformResource = {
      id: resourceId,
      type: resourceType,
      name: resourceName,
      displayName: (config.name as string) || mapping.displayName,
      provider: mapping.provider,
      category: mapping.category,
      icon: mapping.icon,
      config,
      dependencies,
    };
    
    allResources.push(resource);
    
    // Only add main services to the canvas
    if (mapping.isMainService) {
      mainResources.push(resource);
    }
  }
  
  // Create smart connections between main services only
  // We'll trace through sub-resources to find connections between main services
  mainResources.forEach(mainResource => {
    const connectedMainServices = findConnectedMainServices(mainResource, allResources, mainResources);
    
    connectedMainServices.forEach(targetId => {
      // Avoid duplicate connections
      const existingConnection = connections.find(c => 
        (c.from === mainResource.id && c.to === targetId) ||
        (c.from === targetId && c.to === mainResource.id)
      );
      
      if (!existingConnection) {
        connections.push({
          from: mainResource.id,
          to: targetId,
          label: '',
          type: 'solid',
        });
      }
    });
  });
  
  // Auto-layout main resources
  layoutResources(mainResources);
  
  // Store all resources (including sub-resources) in main resources for config modal access
  mainResources.forEach(mainRes => {
    const relatedSubResources = allResources.filter(r => 
      !RESOURCE_MAPPING[r.type]?.isMainService && 
      (r.dependencies.includes(mainRes.id) || mainRes.dependencies.includes(r.id))
    );
    (mainRes as any).subResources = relatedSubResources;
  });
  
  return { resources: mainResources, connections };
}

/**
 * Find main services that are connected to this main service through sub-resources
 */
function findConnectedMainServices(
  mainResource: TerraformResource,
  allResources: TerraformResource[],
  mainResources: TerraformResource[]
): string[] {
  const connected = new Set<string>();
  
  // Check direct dependencies
  mainResource.dependencies.forEach(depId => {
    const depResource = allResources.find(r => r.id === depId);
    if (depResource) {
      const mapping = RESOURCE_MAPPING[depResource.type];
      if (mapping?.isMainService) {
        connected.add(depId);
      } else {
        // It's a sub-resource, check what main services it connects to
        depResource.dependencies.forEach(subDepId => {
          const subDepResource = allResources.find(r => r.id === subDepId);
          if (subDepResource && RESOURCE_MAPPING[subDepResource.type]?.isMainService) {
            connected.add(subDepId);
          }
        });
      }
    }
  });
  
  // Check resources that depend on this one
  allResources.forEach(resource => {
    if (resource.dependencies.includes(mainResource.id)) {
      const mapping = RESOURCE_MAPPING[resource.type];
      if (mapping?.isMainService) {
        connected.add(resource.id);
      }
    }
  });
  
  // Remove self
  connected.delete(mainResource.id);
  
  return Array.from(connected);
}

/**
 * Parse configuration from resource body
 */
function parseResourceConfig(body: string): Record<string, any> {
  const config: Record<string, any> = {};
  
  // Extract simple key-value pairs
  const simpleRegex = /(\w+)\s*=\s*"([^"]*)"/g;
  let match;
  
  while ((match = simpleRegex.exec(body)) !== null) {
    if (match[1] && match[2] !== undefined) {
      config[match[1]] = match[2];
    }
  }
  
  // Extract numeric values
  const numericRegex = /(\w+)\s*=\s*(\d+)/g;
  while ((match = numericRegex.exec(body)) !== null) {
    if (match[1] && match[2]) {
      config[match[1]] = Number.parseInt(match[2]);
    }
  }
  
  // Extract boolean values
  const boolRegex = /(\w+)\s*=\s*(true|false)/g;
  while ((match = boolRegex.exec(body)) !== null) {
    if (match[1] && match[2]) {
      config[match[1]] = match[2] === 'true';
    }
  }
  
  // Extract lists
  const listRegex = /(\w+)\s*=\s*\[(.*?)\]/gs;
  while ((match = listRegex.exec(body)) !== null) {
    if (match[1] && match[2]) {
      const items = match[2].split(',').map(item => item.trim().replace(/"/g, ''));
      config[match[1]] = items;
    }
  }
  
  return config;
}

/**
 * Extract resource dependencies from references
 */
function extractDependencies(body: string): string[] {
  const dependencies: string[] = [];
  
  // Match references like: google_compute_instance.vm1.self_link
  const refRegex = /(\w+\.\w+)\.[\w.]+/g;
  let match;
  
  while ((match = refRegex.exec(body)) !== null) {
    const depId = match[1];
    if (depId && !dependencies.includes(depId)) {
      dependencies.push(depId);
    }
  }
  
  return dependencies;
}

/**
 * Auto-layout resources on canvas
 */
function layoutResources(resources: TerraformResource[]): void {
  // Group resources by category
  const categories: Record<string, TerraformResource[]> = {};
  
  resources.forEach(resource => {
    const category = resource.category;
    if (!categories[category]) {
      categories[category] = [];
    }
    categories[category]?.push(resource);
  });
  
  // Layout each category in columns
  let columnX = 150;
  const columnSpacing = 300;
  const rowSpacing = 200;
  
  Object.keys(categories).forEach(category => {
    let rowY = 150;
    
    const categoryResources = categories[category];
    if (categoryResources) {
      categoryResources.forEach(resource => {
        resource.x = columnX;
        resource.y = rowY;
        rowY += rowSpacing;
      });
    }
    
    columnX += columnSpacing;
  });
}

/**
 * Format configuration for display
 */
export function formatConfig(config: Record<string, any>): string {
  return Object.entries(config)
    .map(([key, value]) => {
      if (Array.isArray(value)) {
        return `${key}: [${value.join(', ')}]`;
      }
      return `${key}: ${value}`;
    })
    .join('\n');
}
