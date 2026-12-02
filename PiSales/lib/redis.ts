/**
 * Redis Cache Utility for PiSales
 * Provides caching for API responses, sessions, and AI data
 */

import { createClient, RedisClientType } from 'redis';
import type { JWTPayload } from '@/lib/auth/jwt';

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379/1';

class RedisCache {
  private client: RedisClientType | null = null;
  private connected = false;
  private connecting = false;

  async connect(): Promise<boolean> {
    if (this.connected && this.client) {
      return true;
    }

    if (this.connecting) {
      // Wait for existing connection attempt
      await new Promise(resolve => setTimeout(resolve, 100));
      return this.connected;
    }

    this.connecting = true;

    try {
      this.client = createClient({
        url: REDIS_URL,
        socket: {
          connectTimeout: 5000,
          reconnectStrategy: (retries: number) => {
            if (retries > 3) {
              console.warn('Redis: Max reconnection attempts reached');
              return false;
            }
            return Math.min(retries * 100, 3000);
          }
        }
      });

      this.client.on('error', (err: Error) => {
        console.warn('Redis Client Error:', err.message);
        this.connected = false;
      });

      this.client.on('connect', () => {
        console.log('✅ Redis connected');
        this.connected = true;
      });

      this.client.on('disconnect', () => {
        console.log('Redis disconnected');
        this.connected = false;
      });

      await this.client.connect();
      this.connected = true;
      console.log(`✅ Redis connected: ${REDIS_URL}`);
      return true;
    } catch (error) {
      console.warn('⚠️ Redis connection failed:', error);
      this.connected = false;
      return false;
    } finally {
      this.connecting = false;
    }
  }

  async get<T>(key: string): Promise<T | null> {
    if (!this.connected || !this.client) {
      await this.connect();
    }
    if (!this.connected || !this.client) {
      return null;
    }

    try {
      const value = await this.client.get(key);
      if (value) {
        return JSON.parse(value) as T;
      }
      return null;
    } catch (error) {
      console.debug(`Cache get error for ${key}:`, error);
      return null;
    }
  }

  async set(key: string, value: unknown, ttlSeconds = 3600): Promise<boolean> {
    if (!this.connected || !this.client) {
      await this.connect();
    }
    if (!this.connected || !this.client) {
      return false;
    }

    try {
      const serialized = JSON.stringify(value);
      await this.client.setEx(key, ttlSeconds, serialized);
      return true;
    } catch (error) {
      console.debug(`Cache set error for ${key}:`, error);
      return false;
    }
  }

  async delete(key: string): Promise<boolean> {
    if (!this.connected || !this.client) {
      return false;
    }

    try {
      await this.client.del(key);
      return true;
    } catch (error) {
      console.debug(`Cache delete error for ${key}:`, error);
      return false;
    }
  }

  async deletePattern(pattern: string): Promise<number> {
    if (!this.connected || !this.client) {
      return 0;
    }

    try {
      const keys = await this.client.keys(pattern);
      if (keys.length > 0) {
        return await this.client.del(keys);
      }
      return 0;
    } catch (error) {
      console.debug(`Cache delete pattern error for ${pattern}:`, error);
      return 0;
    }
  }

  async exists(key: string): Promise<boolean> {
    if (!this.connected || !this.client) {
      return false;
    }

    try {
      return (await this.client.exists(key)) > 0;
    } catch (error) {
      return false;
    }
  }

  async incr(key: string, ttlSeconds = 3600): Promise<number> {
    if (!this.connected || !this.client) {
      return 0;
    }

    try {
      const value = await this.client.incr(key);
      await this.client.expire(key, ttlSeconds);
      return value;
    } catch (error) {
      return 0;
    }
  }

  get isConnected(): boolean {
    return this.connected;
  }

  async getStats(): Promise<Record<string, unknown>> {
    if (!this.connected || !this.client) {
      return { connected: false };
    }

    try {
      const info = await this.client.info('stats');
      const memory = await this.client.info('memory');
      const dbSize = await this.client.dbSize();
      
      // Parse info strings
      const parseInfo = (infoStr: string) => {
        const result: Record<string, string> = {};
        infoStr.split('\r\n').forEach(line => {
          const [key, value] = line.split(':');
          if (key && value) {
            result[key] = value;
          }
        });
        return result;
      };

      const statsInfo = parseInfo(info);
      const memoryInfo = parseInfo(memory);

      return {
        connected: true,
        hits: Number.parseInt(statsInfo.keyspace_hits || '0'),
        misses: Number.parseInt(statsInfo.keyspace_misses || '0'),
        usedMemory: memoryInfo.used_memory_human || '0B',
        keys: dbSize
      };
    } catch (error) {
      return { connected: false };
    }
  }
}

// Singleton instance
export const cache = new RedisCache();

// =============================================================================
// Cache Key Generators
// =============================================================================

export type CachePrincipal = Pick<JWTPayload, 'userId' | 'tenantId'>;

export function getAuthCachePrefix(principal: CachePrincipal): string {
  const tenant = principal.tenantId ?? 'no_tenant';
  const user = principal.userId || 'anonymous';
  return `tenant:${tenant}:user:${user}`;
}

function stableSearchParams(url: URL): string {
  const entries = Array.from(url.searchParams.entries()).sort((a, b) => {
    const keyCmp = a[0].localeCompare(b[0]);
    if (keyCmp !== 0) return keyCmp;
    return a[1].localeCompare(b[1]);
  });
  return entries
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');
}

function shortHash(input: string): string {
  const crypto = require('crypto');
  return crypto.createHash('sha256').update(input).digest('hex').slice(0, 16);
}

export function buildAuthRequestCacheKey(
  principal: CachePrincipal,
  requestUrl: string
): { key: string; pattern: string } {
  const url = new URL(requestUrl);
  const rawPath = url.pathname.startsWith('/api/') ? url.pathname.slice(5) : url.pathname;
  const pathKey = rawPath.replace(/^\/+/, '').replaceAll('/', ':') || 'root';
  const queryKey = stableSearchParams(url);
  const base = queryKey ? `${rawPath}?${queryKey}` : rawPath;
  const h = shortHash(base);
  const prefix = getAuthCachePrefix(principal);
  return {
    key: `${prefix}:api:${pathKey}:${h}`,
    pattern: `${prefix}:api:${pathKey}:*`,
  };
}

export async function invalidateAuthApiPath(
  principal: CachePrincipal,
  apiPath: string
): Promise<number> {
  const pathKey = apiPath.replace(/^\/+/, '').replaceAll('/', ':') || 'root';
  return cache.deletePattern(`${getAuthCachePrefix(principal)}:api:${pathKey}:*`);
}

export function generateUserCacheKey(userEmail: string, resource: string): string {
  return `user:${userEmail}:${resource}`;
}

export function generateProjectCacheKey(projectId: number | string, resource: string): string {
  return `project:${projectId}:${resource}`;
}

export function generateOrgCacheKey(orgId: number | string, resource: string): string {
  return `org:${orgId}:${resource}`;
}

export function generateAICacheKey(prompt: string, context = ''): string {
  const crypto = require('crypto');
  const hash = crypto.createHash('sha256').update(`${prompt}:${context}`).digest('hex').slice(0, 16);
  return `ai:${hash}`;
}

// =============================================================================
// Caching Functions
// =============================================================================

export async function cacheUserData(
  userEmail: string, 
  resource: string, 
  data: unknown, 
  ttl = 3600
): Promise<boolean> {
  const key = generateUserCacheKey(userEmail, resource);
  return cache.set(key, data, ttl);
}

export async function getCachedUserData<T>(
  userEmail: string, 
  resource: string
): Promise<T | null> {
  const key = generateUserCacheKey(userEmail, resource);
  return cache.get<T>(key);
}

export async function cacheProjectData(
  projectId: number | string, 
  resource: string, 
  data: unknown, 
  ttl = 3600
): Promise<boolean> {
  const key = generateProjectCacheKey(projectId, resource);
  return cache.set(key, data, ttl);
}

export async function getCachedProjectData<T>(
  projectId: number | string, 
  resource: string
): Promise<T | null> {
  const key = generateProjectCacheKey(projectId, resource);
  return cache.get<T>(key);
}

export async function cacheAIResponse(
  prompt: string, 
  response: string, 
  context = '', 
  ttl = 86400 // 24 hours
): Promise<boolean> {
  const key = generateAICacheKey(prompt, context);
  return cache.set(key, { response, cached: true, timestamp: Date.now() }, ttl);
}

export async function getCachedAIResponse(
  prompt: string, 
  context = ''
): Promise<string | null> {
  const key = generateAICacheKey(prompt, context);
  const result = await cache.get<{ response: string }>(key);
  return result?.response || null;
}

export async function invalidateUserCache(userEmail: string): Promise<number> {
  return cache.deletePattern(`user:${userEmail}:*`);
}

export async function invalidateProjectCache(projectId: number | string): Promise<number> {
  return cache.deletePattern(`project:${projectId}:*`);
}

export async function invalidateOrgCache(orgId: number | string): Promise<number> {
  return cache.deletePattern(`org:${orgId}:*`);
}

// =============================================================================
// Rate Limiting
// =============================================================================

export async function checkRateLimit(
  identifier: string, 
  action = 'api', 
  limit = 100, 
  windowSeconds = 60
): Promise<{ allowed: boolean; remaining: number }> {
  const key = `ratelimit:${action}:${identifier}`;
  const current = await cache.incr(key, windowSeconds);
  const remaining = Math.max(0, limit - current);
  return { allowed: current <= limit, remaining };
}

// =============================================================================
// Session Caching
// =============================================================================

export async function cacheSession(
  sessionId: string, 
  data: Record<string, unknown>, 
  ttl = 86400
): Promise<boolean> {
  return cache.set(`session:${sessionId}`, data, ttl);
}

export async function getSession<T extends Record<string, unknown>>(
  sessionId: string
): Promise<T | null> {
  return cache.get<T>(`session:${sessionId}`);
}

export async function invalidateSession(sessionId: string): Promise<boolean> {
  return cache.delete(`session:${sessionId}`);
}
