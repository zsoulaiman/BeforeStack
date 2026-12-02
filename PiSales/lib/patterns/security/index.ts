/**
 * Security Patterns
 * Enterprise security patterns for authentication, authorization, and protection
 */

import type { SecurityPattern } from '../types';

export const securityPatterns: SecurityPattern[] = [
  {
    id: 'oauth2-authorization-code',
    name: 'OAuth2 Authorization Code Flow',
    category: 'security',
    description: 'The most secure OAuth2 flow for web applications. User authenticates via authorization server, receives authorization code, which is exchanged for tokens server-side.',
    authType: 'oauth2',
    securityLevel: 'enterprise',
    whenToUse: [
      'Web applications with backend servers',
      'Need to access APIs on behalf of users',
      'Long-lived sessions required',
      'Refresh token support needed',
      'Enterprise SSO integration'
    ],
    flows: [
      {
        id: 'auth-code-standard',
        name: 'Standard Authorization Code',
        steps: [
          'User clicks login',
          'App redirects to authorization server with client_id, redirect_uri, scope',
          'User authenticates and consents',
          'Authorization server redirects back with authorization code',
          'Backend exchanges code for access_token and refresh_token',
          'Backend stores tokens securely'
        ],
        useCases: ['Traditional web apps', 'Server-rendered applications']
      }
    ],
    cloudImplementations: [
      {
        provider: 'gcp',
        services: ['Identity Platform', 'Cloud IAM', 'Secret Manager', 'Cloud Run'],
        description: 'Identity Platform as authorization server, tokens stored in Secret Manager',
        iconKeys: ['secret_manager', 'cloud_run']
      },
      {
        provider: 'aws',
        services: ['Cognito', 'IAM', 'Secrets Manager', 'Lambda'],
        description: 'Cognito User Pools for OAuth2, Secrets Manager for client secrets',
        iconKeys: ['cognito', 'secrets_manager', 'lambda']
      },
      {
        provider: 'azure',
        services: ['Azure AD', 'Key Vault', 'App Service', 'Azure Functions'],
        description: 'Azure AD as identity provider, Key Vault for secrets',
        iconKeys: ['azure_ad', 'azure_key_vault', 'azure_app_service', 'azure_functions']
      }
    ],
    components: [
      { name: 'Web Application', role: 'Client', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'Identity Provider', role: 'Authorization Server', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'API Server', role: 'Resource Server', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'Secret Store', role: 'Credential storage', serviceKey: 'secret_manager', provider: 'gcp' }
    ],
    connections: [
      { from: 'cloud_run', to: 'cloud_run', label: 'authorization request' },
      { from: 'cloud_run', to: 'secret_manager', label: 'store tokens' },
      { from: 'cloud_run', to: 'cloud_run', label: 'API call with token' }
    ],
    tradeoffs: [
      { advantage: 'Most secure for web apps', disadvantage: 'Requires backend server' },
      { advantage: 'Tokens never exposed to browser', disadvantage: 'More complex implementation' },
      { advantage: 'Supports refresh tokens', disadvantage: 'Additional redirect latency' }
    ],
    relatedPatterns: ['oauth2-pkce', 'openid-connect'],
    diagramType: 'sequence',
    tags: ['security', 'oauth2', 'authentication', 'web']
  },
  {
    id: 'oauth2-pkce',
    name: 'OAuth2 PKCE Flow',
    category: 'security',
    description: 'Proof Key for Code Exchange - secure OAuth2 flow for public clients (SPAs, mobile apps) that cannot securely store client secrets.',
    authType: 'oauth2',
    securityLevel: 'enterprise',
    whenToUse: [
      'Single Page Applications (SPAs)',
      'Mobile applications',
      'Desktop applications',
      'Any client that cannot store secrets securely',
      'Public clients requiring OAuth2'
    ],
    flows: [
      {
        id: 'pkce-flow',
        name: 'PKCE Authorization Code',
        steps: [
          'Client generates code_verifier (random string)',
          'Client creates code_challenge = SHA256(code_verifier)',
          'User redirected to auth server with code_challenge',
          'User authenticates and consents',
          'Auth server returns authorization code',
          'Client exchanges code + code_verifier for tokens',
          'Auth server verifies SHA256(code_verifier) == code_challenge'
        ],
        useCases: ['SPAs', 'React/Vue/Angular apps', 'Mobile apps', 'Electron apps']
      }
    ],
    cloudImplementations: [
      {
        provider: 'gcp',
        services: ['Identity Platform', 'Firebase Auth', 'Cloud CDN', 'Cloud Run'],
        description: 'Firebase Auth or Identity Platform with PKCE, SPA hosted on Cloud CDN',
        iconKeys: ['cloud_cdn', 'cloud_run']
      },
      {
        provider: 'aws',
        services: ['Cognito', 'CloudFront', 'Amplify', 'S3'],
        description: 'Cognito with PKCE support, SPA on CloudFront/S3 or Amplify',
        iconKeys: ['cognito', 'cloudfront', 's3']
      },
      {
        provider: 'azure',
        services: ['Azure AD B2C', 'Static Web Apps', 'Front Door', 'Blob Storage'],
        description: 'Azure AD B2C with PKCE, SPA on Static Web Apps',
        iconKeys: ['azure_ad', 'azure_front_door', 'blob_storage']
      }
    ],
    components: [
      { name: 'SPA/Mobile App', role: 'Public Client', serviceKey: 'cloud_cdn', provider: 'gcp' },
      { name: 'Identity Provider', role: 'Authorization Server', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'API Gateway', role: 'Token validation', serviceKey: 'apigee', provider: 'gcp' },
      { name: 'Backend API', role: 'Resource Server', serviceKey: 'cloud_run', provider: 'gcp' }
    ],
    connections: [
      { from: 'cloud_cdn', to: 'cloud_run', label: 'auth + code_challenge' },
      { from: 'cloud_cdn', to: 'apigee', label: 'API call + access_token' },
      { from: 'apigee', to: 'cloud_run', label: 'validated request' }
    ],
    tradeoffs: [
      { advantage: 'Secure for public clients', disadvantage: 'No refresh tokens in browser (security risk)' },
      { advantage: 'No client secret needed', disadvantage: 'Token storage in browser requires care' },
      { advantage: 'Standard for SPAs', disadvantage: 'Short-lived tokens mean frequent re-auth' }
    ],
    relatedPatterns: ['oauth2-authorization-code', 'openid-connect'],
    diagramType: 'sequence',
    tags: ['security', 'oauth2', 'pkce', 'spa', 'mobile']
  },
  {
    id: 'oauth2-client-credentials',
    name: 'OAuth2 Client Credentials Flow',
    category: 'security',
    description: 'Machine-to-machine authentication where the application authenticates as itself, not on behalf of a user. Used for service accounts and backend integrations.',
    authType: 'oauth2',
    securityLevel: 'enterprise',
    whenToUse: [
      'Service-to-service communication',
      'Backend batch jobs',
      'Microservice authentication',
      'No user context needed',
      'Automated systems and daemons'
    ],
    flows: [
      {
        id: 'client-credentials',
        name: 'Client Credentials',
        steps: [
          'Service retrieves client_id and client_secret from secure storage',
          'Service requests token from auth server with credentials',
          'Auth server validates credentials',
          'Auth server returns access_token',
          'Service uses token to call target API'
        ],
        useCases: ['Microservices', 'Batch jobs', 'Backend integrations', 'IoT devices']
      }
    ],
    cloudImplementations: [
      {
        provider: 'gcp',
        services: ['Service Account', 'Secret Manager', 'Workload Identity', 'Cloud Run'],
        description: 'GCP Service Accounts with Workload Identity, secrets in Secret Manager',
        iconKeys: ['secret_manager', 'cloud_run']
      },
      {
        provider: 'aws',
        services: ['IAM Roles', 'Secrets Manager', 'STS', 'Lambda'],
        description: 'IAM roles for service identity, Secrets Manager for credentials',
        iconKeys: ['secrets_manager', 'lambda']
      },
      {
        provider: 'azure',
        services: ['Managed Identity', 'Key Vault', 'Service Principal', 'Functions'],
        description: 'Azure Managed Identities eliminate credential management',
        iconKeys: ['azure_key_vault', 'azure_functions']
      }
    ],
    components: [
      { name: 'Service A', role: 'Client service', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'Secret Store', role: 'Credentials', serviceKey: 'secret_manager', provider: 'gcp' },
      { name: 'Auth Server', role: 'Token issuer', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'Service B', role: 'Resource server', serviceKey: 'cloud_run', provider: 'gcp' }
    ],
    connections: [
      { from: 'cloud_run', to: 'secret_manager', label: 'get credentials' },
      { from: 'cloud_run', to: 'cloud_run', label: 'request token' },
      { from: 'cloud_run', to: 'cloud_run', label: 'API call + token' }
    ],
    tradeoffs: [
      { advantage: 'Simple for M2M auth', disadvantage: 'No user context' },
      { advantage: 'Easy to automate', disadvantage: 'Credential rotation required' },
      { advantage: 'Standard OAuth2 flow', disadvantage: 'Secrets must be protected' }
    ],
    relatedPatterns: ['mtls', 'api-key-management'],
    diagramType: 'sequence',
    tags: ['security', 'oauth2', 'm2m', 'service-accounts']
  },
  {
    id: 'oauth2-device-flow',
    name: 'OAuth2 Device Authorization Flow',
    category: 'security',
    description: 'OAuth2 flow for devices with limited input capabilities (smart TVs, IoT devices, CLI tools). User authenticates on a separate device.',
    authType: 'oauth2',
    securityLevel: 'standard',
    whenToUse: [
      'Smart TVs and streaming devices',
      'IoT devices without browsers',
      'CLI tools and terminal applications',
      'Devices with limited input (no keyboard)',
      'Gaming consoles'
    ],
    flows: [
      {
        id: 'device-flow',
        name: 'Device Authorization',
        steps: [
          'Device requests device_code and user_code from auth server',
          'Device displays user_code and verification URL',
          'User navigates to URL on phone/computer',
          'User enters user_code and authenticates',
          'Device polls auth server for token',
          'Auth server returns access_token when user completes auth'
        ],
        useCases: ['Smart TVs', 'CLI tools', 'IoT devices', 'Embedded systems']
      }
    ],
    cloudImplementations: [
      {
        provider: 'gcp',
        services: ['Identity Platform', 'IoT Core', 'Cloud Functions', 'Firestore'],
        description: 'Identity Platform for auth, IoT Core for device management',
        iconKeys: ['cloud_functions', 'firestore']
      },
      {
        provider: 'aws',
        services: ['Cognito', 'IoT Core', 'Lambda', 'DynamoDB'],
        description: 'Cognito for device flow, IoT Core for device registry',
        iconKeys: ['cognito', 'lambda', 'dynamodb']
      },
      {
        provider: 'azure',
        services: ['Azure AD', 'IoT Hub', 'Functions', 'Cosmos DB'],
        description: 'Azure AD device code flow, IoT Hub for device management',
        iconKeys: ['azure_ad', 'azure_functions', 'cosmos_db']
      }
    ],
    components: [
      { name: 'IoT Device', role: 'Client', serviceKey: 'compute_engine', provider: 'gcp' },
      { name: 'Auth Server', role: 'Token issuer', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'User Device', role: 'Authentication', serviceKey: 'cloud_cdn', provider: 'gcp' },
      { name: 'Backend API', role: 'Resource server', serviceKey: 'cloud_run', provider: 'gcp' }
    ],
    connections: [
      { from: 'compute_engine', to: 'cloud_run', label: 'request device_code' },
      { from: 'cloud_cdn', to: 'cloud_run', label: 'user authenticates' },
      { from: 'compute_engine', to: 'cloud_run', label: 'poll for token' }
    ],
    tradeoffs: [
      { advantage: 'Works on input-limited devices', disadvantage: 'Requires second device' },
      { advantage: 'No browser needed on device', disadvantage: 'Polling adds latency' },
      { advantage: 'User-friendly experience', disadvantage: 'User must complete auth promptly' }
    ],
    relatedPatterns: ['oauth2-client-credentials'],
    diagramType: 'sequence',
    tags: ['security', 'oauth2', 'iot', 'device', 'cli']
  },
  {
    id: 'openid-connect',
    name: 'OpenID Connect (OIDC)',
    category: 'security',
    description: 'Identity layer on top of OAuth2. Provides standardized user authentication and identity tokens (ID tokens) with user claims.',
    authType: 'oidc',
    securityLevel: 'enterprise',
    whenToUse: [
      'Need user identity information',
      'Single Sign-On (SSO) required',
      'Federated identity scenarios',
      'User profile information needed',
      'Standardized authentication required'
    ],
    flows: [
      {
        id: 'oidc-auth-code',
        name: 'OIDC Authorization Code',
        steps: [
          'Client redirects user to OIDC provider',
          'User authenticates',
          'Provider returns authorization code',
          'Client exchanges code for id_token + access_token',
          'Client validates id_token signature and claims',
          'Client extracts user information from id_token'
        ],
        useCases: ['Enterprise SSO', 'Social login', 'B2B applications']
      }
    ],
    cloudImplementations: [
      {
        provider: 'gcp',
        services: ['Identity Platform', 'Cloud Identity', 'IAP', 'Cloud Run'],
        description: 'Identity Platform as OIDC provider, IAP for application protection',
        iconKeys: ['cloud_run']
      },
      {
        provider: 'aws',
        services: ['Cognito', 'IAM Identity Center', 'ALB', 'Lambda'],
        description: 'Cognito as OIDC provider, ALB OIDC integration',
        iconKeys: ['cognito', 'alb', 'lambda']
      },
      {
        provider: 'azure',
        services: ['Azure AD', 'Azure AD B2C', 'App Service', 'Functions'],
        description: 'Azure AD as enterprise OIDC provider, B2C for consumer apps',
        iconKeys: ['azure_ad', 'azure_app_service', 'azure_functions']
      }
    ],
    components: [
      { name: 'Application', role: 'Relying Party', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'OIDC Provider', role: 'Identity Provider', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'User Directory', role: 'User store', serviceKey: 'cloud_sql', provider: 'gcp' },
      { name: 'Token Validator', role: 'Verification', serviceKey: 'cloud_functions', provider: 'gcp' }
    ],
    connections: [
      { from: 'cloud_run', to: 'cloud_run', label: 'auth request' },
      { from: 'cloud_run', to: 'cloud_sql', label: 'lookup user' },
      { from: 'cloud_run', to: 'cloud_functions', label: 'validate token' }
    ],
    tradeoffs: [
      { advantage: 'Standardized identity protocol', disadvantage: 'More complex than simple auth' },
      { advantage: 'Rich user claims', disadvantage: 'Token size can be large' },
      { advantage: 'Wide provider support', disadvantage: 'Claim mapping across providers varies' }
    ],
    relatedPatterns: ['oauth2-authorization-code', 'saml2'],
    diagramType: 'sequence',
    tags: ['security', 'oidc', 'identity', 'sso']
  },
  {
    id: 'saml2',
    name: 'SAML 2.0',
    category: 'security',
    description: 'Security Assertion Markup Language - XML-based protocol for enterprise SSO. Widely used for enterprise federation and legacy system integration.',
    authType: 'saml',
    securityLevel: 'enterprise',
    whenToUse: [
      'Enterprise SSO with legacy IdPs',
      'Integration with corporate directories',
      'B2B federation scenarios',
      'Government and compliance requirements',
      'When partners mandate SAML'
    ],
    flows: [
      {
        id: 'saml-sp-initiated',
        name: 'SP-Initiated SSO',
        steps: [
          'User accesses Service Provider (SP)',
          'SP generates SAML AuthnRequest',
          'User redirected to Identity Provider (IdP)',
          'User authenticates at IdP',
          'IdP generates SAML Response with assertions',
          'User redirected back to SP with SAML Response',
          'SP validates response and creates session'
        ],
        useCases: ['Enterprise apps', 'SaaS applications', 'Corporate portals']
      },
      {
        id: 'saml-idp-initiated',
        name: 'IdP-Initiated SSO',
        steps: [
          'User logs into IdP portal',
          'User clicks application tile',
          'IdP generates unsolicited SAML Response',
          'User redirected to SP with SAML Response',
          'SP validates and creates session'
        ],
        useCases: ['Enterprise dashboards', 'App launchers']
      }
    ],
    cloudImplementations: [
      {
        provider: 'gcp',
        services: ['Cloud Identity', 'Identity Platform', 'IAP', 'Cloud Run'],
        description: 'Cloud Identity as IdP, Identity Platform for SAML SP integration',
        iconKeys: ['cloud_run']
      },
      {
        provider: 'aws',
        services: ['IAM Identity Center', 'Cognito', 'ALB', 'Lambda'],
        description: 'IAM Identity Center for enterprise SSO, Cognito SAML integration',
        iconKeys: ['cognito', 'alb', 'lambda']
      },
      {
        provider: 'azure',
        services: ['Azure AD', 'Enterprise Applications', 'App Service', 'Functions'],
        description: 'Azure AD Enterprise Applications for SAML SSO',
        iconKeys: ['azure_ad', 'azure_app_service', 'azure_functions']
      }
    ],
    components: [
      { name: 'Service Provider', role: 'Application', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'Identity Provider', role: 'Authentication', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'User Directory', role: 'Identity store', serviceKey: 'cloud_sql', provider: 'gcp' },
      { name: 'Metadata Store', role: 'Configuration', serviceKey: 'cloud_storage', provider: 'gcp' }
    ],
    connections: [
      { from: 'cloud_run', to: 'cloud_run', label: 'SAML Request' },
      { from: 'cloud_run', to: 'cloud_sql', label: 'authenticate user' },
      { from: 'cloud_run', to: 'cloud_run', label: 'SAML Response' }
    ],
    tradeoffs: [
      { advantage: 'Enterprise standard', disadvantage: 'XML complexity' },
      { advantage: 'Wide legacy support', disadvantage: 'Larger payload than JWT' },
      { advantage: 'Strong security model', disadvantage: 'More complex to implement' }
    ],
    relatedPatterns: ['openid-connect', 'ws-security'],
    diagramType: 'sequence',
    tags: ['security', 'saml', 'sso', 'enterprise', 'federation']
  },
  {
    id: 'mtls',
    name: 'Mutual TLS (mTLS)',
    category: 'security',
    description: 'Both client and server authenticate each other using X.509 certificates. Provides strong authentication and encryption for service-to-service communication.',
    authType: 'mtls',
    securityLevel: 'zero-trust',
    whenToUse: [
      'Zero-trust architecture',
      'Service mesh authentication',
      'High-security environments',
      'Replacing VPN for service access',
      'Compliance requirements (PCI, HIPAA)'
    ],
    cloudImplementations: [
      {
        provider: 'gcp',
        services: ['Certificate Authority Service', 'GKE with Istio', 'Cloud Load Balancing', 'Secret Manager'],
        description: 'GCP CA Service for certificate management, Istio for automatic mTLS',
        iconKeys: ['gke', 'cloud_load_balancing', 'secret_manager']
      },
      {
        provider: 'aws',
        services: ['ACM Private CA', 'App Mesh', 'ALB', 'Secrets Manager'],
        description: 'ACM Private CA for certificates, App Mesh for automatic mTLS',
        iconKeys: ['alb', 'secrets_manager']
      },
      {
        provider: 'azure',
        services: ['Key Vault', 'AKS with Istio', 'Application Gateway', 'Managed HSM'],
        description: 'Key Vault for certificate management, AKS with service mesh',
        iconKeys: ['azure_key_vault', 'aks', 'azure_app_gateway']
      }
    ],
    components: [
      { name: 'Certificate Authority', role: 'CA', serviceKey: 'cloud_kms', provider: 'gcp' },
      { name: 'Client Service', role: 'mTLS client', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'Server Service', role: 'mTLS server', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'Certificate Store', role: 'Key management', serviceKey: 'secret_manager', provider: 'gcp' }
    ],
    connections: [
      { from: 'cloud_kms', to: 'cloud_run', label: 'issue cert' },
      { from: 'cloud_run', to: 'cloud_run', label: 'mTLS handshake' },
      { from: 'cloud_run', to: 'secret_manager', label: 'retrieve cert' }
    ],
    tradeoffs: [
      { advantage: 'Strong mutual authentication', disadvantage: 'Certificate management overhead' },
      { advantage: 'Encrypted communication', disadvantage: 'Certificate rotation complexity' },
      { advantage: 'No passwords to manage', disadvantage: 'Initial setup complexity' }
    ],
    relatedPatterns: ['service-mesh', 'oauth2-client-credentials'],
    diagramType: 'sequence',
    tags: ['security', 'mtls', 'certificates', 'zero-trust']
  },
  {
    id: 'api-key-management',
    name: 'API Key Management',
    category: 'security',
    description: 'Simple authentication using API keys. Best for low-security scenarios, rate limiting, and identifying clients rather than authenticating users.',
    authType: 'apikey',
    securityLevel: 'basic',
    whenToUse: [
      'Public APIs with rate limiting',
      'Developer portal access',
      'Simple client identification',
      'Legacy system integration',
      'Internal tools and scripts'
    ],
    cloudImplementations: [
      {
        provider: 'gcp',
        services: ['Apigee', 'API Gateway', 'Cloud Endpoints', 'Secret Manager'],
        description: 'Apigee for API key management and policies, Secret Manager for storage',
        iconKeys: ['apigee', 'api_gateway', 'secret_manager']
      },
      {
        provider: 'aws',
        services: ['API Gateway', 'Secrets Manager', 'Lambda Authorizer', 'DynamoDB'],
        description: 'API Gateway API keys with usage plans, Lambda for custom validation',
        iconKeys: ['api_gateway', 'secrets_manager', 'lambda', 'dynamodb']
      },
      {
        provider: 'azure',
        services: ['API Management', 'Key Vault', 'Functions', 'Cosmos DB'],
        description: 'Azure API Management subscriptions and keys',
        iconKeys: ['azure_api_management', 'azure_key_vault', 'azure_functions', 'cosmos_db']
      }
    ],
    components: [
      { name: 'Developer Portal', role: 'Key provisioning', serviceKey: 'cloud_cdn', provider: 'gcp' },
      { name: 'API Gateway', role: 'Key validation', serviceKey: 'apigee', provider: 'gcp' },
      { name: 'Key Store', role: 'Key storage', serviceKey: 'secret_manager', provider: 'gcp' },
      { name: 'Backend API', role: 'Protected resource', serviceKey: 'cloud_run', provider: 'gcp' }
    ],
    connections: [
      { from: 'cloud_cdn', to: 'apigee', label: 'request + API key' },
      { from: 'apigee', to: 'secret_manager', label: 'validate key' },
      { from: 'apigee', to: 'cloud_run', label: 'proxy request' }
    ],
    tradeoffs: [
      { advantage: 'Simple to implement', disadvantage: 'Weak security (key can be stolen)' },
      { advantage: 'Easy client identification', disadvantage: 'No user context' },
      { advantage: 'Good for rate limiting', disadvantage: 'Keys don\'t expire automatically' }
    ],
    relatedPatterns: ['oauth2-client-credentials', 'api-gateway'],
    diagramType: 'sequence',
    tags: ['security', 'api-key', 'authentication', 'simple']
  },
  {
    id: 'waf-patterns',
    name: 'Web Application Firewall (WAF)',
    category: 'security',
    description: 'Protects web applications from common attacks like SQL injection, XSS, and DDoS. Applies security rules at the edge before traffic reaches the application.',
    authType: 'waf',
    securityLevel: 'enterprise',
    whenToUse: [
      'Public-facing web applications',
      'API protection from attacks',
      'DDoS mitigation needed',
      'OWASP Top 10 protection',
      'Compliance requirements'
    ],
    cloudImplementations: [
      {
        provider: 'gcp',
        services: ['Cloud Armor', 'Cloud CDN', 'Cloud Load Balancing', 'reCAPTCHA Enterprise'],
        description: 'Cloud Armor WAF rules with Cloud CDN, reCAPTCHA for bot protection',
        iconKeys: ['cloud_armor', 'cloud_cdn', 'cloud_load_balancing']
      },
      {
        provider: 'aws',
        services: ['WAF', 'Shield', 'CloudFront', 'Firewall Manager'],
        description: 'AWS WAF with Shield for DDoS, CloudFront for edge protection',
        iconKeys: ['waf', 'shield', 'cloudfront']
      },
      {
        provider: 'azure',
        services: ['Azure WAF', 'Front Door', 'DDoS Protection', 'Application Gateway'],
        description: 'Azure WAF on Front Door or Application Gateway',
        iconKeys: ['azure_waf', 'azure_front_door', 'azure_app_gateway']
      }
    ],
    components: [
      { name: 'CDN Edge', role: 'First line defense', serviceKey: 'cloud_cdn', provider: 'gcp' },
      { name: 'WAF', role: 'Attack filtering', serviceKey: 'cloud_armor', provider: 'gcp' },
      { name: 'Load Balancer', role: 'Traffic distribution', serviceKey: 'cloud_load_balancing', provider: 'gcp' },
      { name: 'Application', role: 'Protected resource', serviceKey: 'cloud_run', provider: 'gcp' },
      { name: 'Logging', role: 'Security monitoring', serviceKey: 'cloud_logging', provider: 'gcp' }
    ],
    connections: [
      { from: 'cloud_cdn', to: 'cloud_armor', label: 'filter traffic' },
      { from: 'cloud_armor', to: 'cloud_load_balancing', label: 'allowed traffic' },
      { from: 'cloud_load_balancing', to: 'cloud_run', label: 'route' },
      { from: 'cloud_armor', to: 'cloud_logging', label: 'security logs' }
    ],
    tradeoffs: [
      { advantage: 'Protection from common attacks', disadvantage: 'False positives possible' },
      { advantage: 'DDoS mitigation', disadvantage: 'Rule tuning required' },
      { advantage: 'Centralized security', disadvantage: 'Additional latency' }
    ],
    relatedPatterns: ['api-gateway', 'circuit-breaker'],
    diagramType: 'component',
    tags: ['security', 'waf', 'ddos', 'firewall', 'protection']
  }
];

export default securityPatterns;
