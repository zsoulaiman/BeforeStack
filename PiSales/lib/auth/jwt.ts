import jwt, { type SignOptions, type Secret } from 'jsonwebtoken';
import { getJwtSecretString } from './jwt-secret';

type ExpiresIn = Exclude<SignOptions['expiresIn'], undefined>;

let cachedSecret: Secret | null = null;

function getJwtSecret(): Secret {
  if (cachedSecret) return cachedSecret;
  cachedSecret = getJwtSecretString();
  return cachedSecret;
}

function getJwtExpiresIn(): ExpiresIn {
  return (process.env.JWT_EXPIRES_IN as ExpiresIn | undefined) ?? '7d';
}

export interface JWTPayload {
  userId: string;
  email: string;
  tenantId: string | null;
  role: string | null;
  iat?: number;
  exp?: number;
}

function normalizePayload(decoded: unknown): JWTPayload | null {
  if (!decoded || typeof decoded !== 'object') return null;
  const obj = decoded as Record<string, unknown>;

  const userId = obj.userId;
  const email = obj.email;
  const tenantId = obj.tenantId;
  const role = obj.role;

  if (typeof userId !== 'string' || typeof email !== 'string') return null;
  if (tenantId !== null && tenantId !== undefined && typeof tenantId !== 'string') return null;
  if (role !== null && role !== undefined && typeof role !== 'string') return null;

  const iat = obj.iat;
  const exp = obj.exp;

  return {
    userId,
    email,
    tenantId: (tenantId ?? null) as string | null,
    role: (role ?? null) as string | null,
    ...(typeof iat === 'number' ? { iat } : {}),
    ...(typeof exp === 'number' ? { exp } : {}),
  };
}

export function generateToken(payload: Omit<JWTPayload, 'iat' | 'exp'>): string {
  const options: SignOptions = { expiresIn: getJwtExpiresIn() };
  return jwt.sign(payload, getJwtSecret(), options);
}

export function verifyToken(token: string): JWTPayload | null {
  try {
    const decoded = jwt.verify(token, getJwtSecret());
    return normalizePayload(decoded);
  } catch (error) {
    console.error('JWT verification failed:', error);
    return null;
  }
}

export function decodeToken(token: string): JWTPayload | null {
  try {
    const decoded = jwt.decode(token);
    return normalizePayload(decoded);
  } catch (error) {
    return null;
  }
}
