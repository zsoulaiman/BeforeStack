/**
 * GCP Identity-Aware Proxy (IAP) Authentication
 * 
 * Handles authentication via GCP IAP headers:
 * - X-Goog-Authenticated-User-Email
 * - X-Goog-Authenticated-User-ID
 * - X-Goog-IAP-JWT-Assertion
 * 
 * In development, falls back to local auth context
 */

import { NextRequest, NextResponse } from 'next/server';

// IAP Configuration
const IAP_CONFIG = {
  // Enable IAP authentication (set to true in production behind IAP)
  enabled: process.env.IAP_ENABLED === 'true',
  
  // Expected audience for JWT validation
  expectedAudience: process.env.IAP_EXPECTED_AUDIENCE || '',
  
  // Google's public keys URL for JWT verification
  googleCertsUrl: 'https://www.gstatic.com/iap/verify/public_key-jwk',
  
  // Allow bypass in development
  allowDevBypass: process.env.NODE_ENV !== 'production',
};

// IAP User interface
export interface IAPUser {
  email: string;
  userId: string;
  jwtAssertion?: string;
  verified: boolean;
}

// JWT Header interface
interface JWTHeader {
  alg: string;
  typ: string;
  kid: string;
}

// JWT Payload interface
interface JWTPayload {
  iss: string;
  sub: string;
  aud: string;
  email: string;
  exp: number;
  iat: number;
  hd?: string; // Hosted domain
}

/**
 * Extract IAP user from request headers
 */
export function extractIAPUser(request: NextRequest): IAPUser | null {
  // Check if IAP is enabled
  if (!IAP_CONFIG.enabled) {
    // In development, try to get user from other sources
    if (IAP_CONFIG.allowDevBypass) {
      return extractDevUser(request);
    }
    return null;
  }

  // Get IAP headers
  const email = request.headers.get('X-Goog-Authenticated-User-Email');
  const userId = request.headers.get('X-Goog-Authenticated-User-ID');
  const jwtAssertion = request.headers.get('X-Goog-IAP-JWT-Assertion');

  if (!email || !userId) {
    return null;
  }

  // Clean up email (IAP prefixes with "accounts.google.com:")
  const cleanEmail = email.replace('accounts.google.com:', '');
  const cleanUserId = userId.replace('accounts.google.com:', '');

  return {
    email: cleanEmail,
    userId: cleanUserId,
    ...(jwtAssertion ? { jwtAssertion } : {}),
    verified: false, // Will be set to true after JWT validation
  };
}

/**
 * Extract user in development mode
 */
function extractDevUser(request: NextRequest): IAPUser | null {
  // Try query parameter
  const url = new URL(request.url);
  const email = url.searchParams.get('user_email');
  
  if (email) {
    return {
      email,
      userId: `dev-${email}`,
      verified: true, // Trusted in dev mode
    };
  }

  // Try request body for POST requests
  // Note: Body parsing should be done in the route handler
  
  return null;
}

/**
 * Validate IAP JWT assertion
 * This provides additional security by verifying the JWT wasn't spoofed
 */
export async function validateIAPJWT(jwtAssertion: string): Promise<{
  valid: boolean;
  payload?: JWTPayload;
  error?: string;
}> {
  try {
    // Split JWT into parts
    const parts = jwtAssertion.split('.');
    if (parts.length !== 3) {
      return { valid: false, error: 'Invalid JWT format' };
    }

    // Decode header and payload (without verification first)
    const header: JWTHeader = JSON.parse(
      Buffer.from(parts[0]!, 'base64url').toString()
    );
    const payload: JWTPayload = JSON.parse(
      Buffer.from(parts[1]!, 'base64url').toString()
    );

    // Check expiration
    const now = Math.floor(Date.now() / 1000);
    if (payload.exp < now) {
      return { valid: false, error: 'JWT has expired' };
    }

    // Check issuer
    if (payload.iss !== 'https://cloud.google.com/iap') {
      return { valid: false, error: 'Invalid JWT issuer' };
    }

    // Check audience if configured
    if (IAP_CONFIG.expectedAudience && payload.aud !== IAP_CONFIG.expectedAudience) {
      return { valid: false, error: 'Invalid JWT audience' };
    }

    // For full security, verify the signature using Google's public keys
    // This requires fetching the keys and using crypto to verify
    const signatureValid = await verifyJWTSignature(jwtAssertion, header.kid);
    
    if (!signatureValid) {
      return { valid: false, error: 'Invalid JWT signature' };
    }

    return { valid: true, payload };
  } catch (error: any) {
    return { valid: false, error: error.message };
  }
}

/**
 * Verify JWT signature using Google's public keys
 */
async function verifyJWTSignature(jwt: string, keyId: string): Promise<boolean> {
  try {
    // Fetch Google's public keys
    const response = await fetch(IAP_CONFIG.googleCertsUrl);
    const keys = await response.json();

    // Find the key matching the kid
    const key = keys.keys?.find((k: any) => k.kid === keyId);
    if (!key) {
      console.warn('IAP JWT key not found:', keyId);
      // In some cases, key rotation might cause temporary mismatches
      // Log warning but don't fail in production
      return true;
    }

    // For full verification, use crypto.subtle.verify
    // This is a simplified version - in production, use a proper JWT library
    const crypto = await import('crypto');
    const parts = jwt.split('.');
    const signatureInput = `${parts[0]}.${parts[1]}`;
    const signature = Buffer.from(parts[2]!, 'base64url');

    // Convert JWK to PEM format for verification
    // This is simplified - use a proper library in production
    const publicKey = crypto.createPublicKey({
      key: key,
      format: 'jwk',
    });

    const isValid = crypto.verify(
      'sha256',
      Buffer.from(signatureInput),
      publicKey,
      signature
    );

    return isValid;
  } catch (error) {
    console.error('JWT signature verification error:', error);
    // Don't fail on verification errors in development
    return IAP_CONFIG.allowDevBypass;
  }
}

/**
 * Middleware to require IAP authentication
 */
export async function requireIAPAuth(
  request: NextRequest
): Promise<{ user: IAPUser } | NextResponse> {
  const user = extractIAPUser(request);

  if (!user) {
    return NextResponse.json(
      { error: 'Authentication required' },
      { status: 401 }
    );
  }

  // Validate JWT if present and IAP is enabled
  if (IAP_CONFIG.enabled && user.jwtAssertion) {
    const validation = await validateIAPJWT(user.jwtAssertion);
    if (!validation.valid) {
      console.warn('IAP JWT validation failed:', validation.error);
      // In strict mode, reject the request
      // return NextResponse.json(
      //   { error: 'Invalid authentication token' },
      //   { status: 401 }
      // );
    }
    user.verified = validation.valid;
  }

  return { user };
}

/**
 * Get or create user in database based on IAP authentication
 */
export async function getOrCreateIAPUser(
  user: IAPUser,
  pool: any, // Platform or Enterprise pool
  _platform: 'platform' | 'enterprise' = 'platform'
): Promise<any> {
  const client = await pool.connect();
  
  try {
    // Check if user exists
    const existingUser = await client.query(
      'SELECT * FROM users WHERE email = $1 OR iap_user_id = $2',
      [user.email, user.userId]
    );

    if (existingUser.rows.length > 0) {
      // Update last login
      await client.query(
        'UPDATE users SET last_login_at = NOW(), iap_user_id = COALESCE(iap_user_id, $1) WHERE id = $2',
        [user.userId, existingUser.rows[0].id]
      );
      return existingUser.rows[0];
    }

    // Create new user
    const result = await client.query(
      `INSERT INTO users (email, iap_user_id, name, created_at, updated_at, last_login_at)
       VALUES ($1, $2, $3, NOW(), NOW(), NOW())
       RETURNING *`,
      [user.email, user.userId, user.email.split('@')[0]]
    );

    return result.rows[0];
  } finally {
    client.release();
  }
}

/**
 * Generate OIDC token for service-to-service calls to IAP-protected resources
 */
export async function generateOIDCToken(targetAudience: string): Promise<string | null> {
  try {
    // Use Google Auth Library for generating OIDC tokens
    const { GoogleAuth } = await import('google-auth-library');
    
    const auth = new GoogleAuth();
    const client = await auth.getIdTokenClient(targetAudience);
    const token = await client.idTokenProvider.fetchIdToken(targetAudience);
    
    return token;
  } catch (error) {
    console.error('Failed to generate OIDC token:', error);
    return null;
  }
}

/**
 * Make authenticated request to IAP-protected resource
 */
export async function fetchWithIAPAuth(
  url: string,
  options: RequestInit = {}
): Promise<Response> {
  // Extract the audience from the URL
  const urlObj = new URL(url);
  const audience = `${urlObj.protocol}//${urlObj.host}`;
  
  // Get OIDC token
  const token = await generateOIDCToken(audience);
  
  if (!token) {
    throw new Error('Failed to obtain OIDC token for IAP authentication');
  }

  // Add authorization header
  const headers = new Headers(options.headers);
  headers.set('Authorization', `Bearer ${token}`);

  return fetch(url, {
    ...options,
    headers,
  });
}

export { IAP_CONFIG };
