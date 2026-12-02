/**
 * Security utilities for authentication and input validation
 */

import crypto from 'crypto';

// ============================================
// PASSWORD VALIDATION
// ============================================

export interface PasswordValidationResult {
  isValid: boolean;
  score: number; // 0-5
  errors: string[];
  suggestions: string[];
}

// Common passwords list (top 1000 - abbreviated for demo, use full list in production)
const COMMON_PASSWORDS = new Set([
  'password', '123456', '12345678', 'qwerty', 'abc123', 'monkey', '1234567',
  'letmein', 'trustno1', 'dragon', 'baseball', 'iloveyou', 'master', 'sunshine',
  'ashley', 'bailey', 'shadow', '123123', '654321', 'superman', 'qazwsx',
  'michael', 'football', 'password1', 'password123', 'batman', 'login',
  'admin', 'welcome', 'hello', 'charlie', 'donald', 'password1!', 'qwerty123',
  'passw0rd', 'p@ssword', 'p@ssw0rd', 'admin123', 'root', 'toor', 'pass',
  '12345', '1234567890', '0987654321', 'abcdef', 'abcd1234', '1q2w3e4r',
  '1qaz2wsx', 'zaq12wsx', 'qweasdzxc', 'q1w2e3r4', 'asdfgh', 'zxcvbn',
  'qwertyuiop', 'asdfghjkl', 'zxcvbnm', '1234qwer', 'love', 'god', 'secret',
]);

export function validatePassword(
  password: string,
  email?: string,
  name?: string
): PasswordValidationResult {
  const errors: string[] = [];
  const suggestions: string[] = [];
  let score = 0;

  // Minimum length check (12+ recommended)
  if (password.length < 12) {
    errors.push('Password must be at least 12 characters long');
  } else {
    score += 1;
    if (password.length >= 16) score += 1;
  }

  // Uppercase check
  if (!/[A-Z]/.test(password)) {
    errors.push('Password must contain at least one uppercase letter');
  } else {
    score += 0.5;
  }

  // Lowercase check
  if (!/[a-z]/.test(password)) {
    errors.push('Password must contain at least one lowercase letter');
  } else {
    score += 0.5;
  }

  // Number check
  if (!/[0-9]/.test(password)) {
    errors.push('Password must contain at least one number');
  } else {
    score += 0.5;
  }

  // Special character check
  if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?`~]/.test(password)) {
    errors.push('Password must contain at least one special character (!@#$%^&*...)');
  } else {
    score += 0.5;
  }

  // Check against common passwords
  const lowerPassword = password.toLowerCase();
  if (COMMON_PASSWORDS.has(lowerPassword)) {
    errors.push('This password is too common. Please choose a more unique password');
    score = Math.max(0, score - 2);
  }

  // Check if password contains email or name
  if (email) {
    const emailLocal = email.split('@')[0]?.toLowerCase() || '';
    if (emailLocal.length > 2 && lowerPassword.includes(emailLocal)) {
      errors.push('Password cannot contain your email address');
      score = Math.max(0, score - 1);
    }
  }

  if (name) {
    const nameParts = name.toLowerCase().split(/\s+/);
    for (const part of nameParts) {
      if (part.length > 2 && lowerPassword.includes(part)) {
        errors.push('Password cannot contain your name');
        score = Math.max(0, score - 1);
        break;
      }
    }
  }

  // Check for sequential characters
  if (/(.)\1{2,}/.test(password)) {
    suggestions.push('Avoid using repeated characters (e.g., "aaa")');
    score = Math.max(0, score - 0.5);
  }

  // Check for sequential numbers/letters
  if (/012|123|234|345|456|567|678|789|890|abc|bcd|cde|def|efg|fgh|ghi|hij|ijk|jkl|klm|lmn|mno|nop|opq|pqr|qrs|rst|stu|tuv|uvw|vwx|wxy|xyz/i.test(password)) {
    suggestions.push('Avoid sequential characters (e.g., "123", "abc")');
    score = Math.max(0, score - 0.5);
  }

  // Add suggestions based on missing criteria
  if (score < 3) {
    suggestions.push('Consider using a passphrase with random words');
  }

  return {
    isValid: errors.length === 0,
    score: Math.min(5, Math.round(score)),
    errors,
    suggestions,
  };
}

// ============================================
// EMAIL VALIDATION
// ============================================

// Disposable email domains (abbreviated list)
const DISPOSABLE_EMAIL_DOMAINS = new Set([
  'tempmail.com', 'throwaway.com', 'mailinator.com', 'guerrillamail.com',
  'temp-mail.org', '10minutemail.com', 'fakeinbox.com', 'trashmail.com',
  'mailnesia.com', 'tempr.email', 'dispostable.com', 'yopmail.com',
  'getnada.com', 'mohmal.com', 'tempail.com', 'maildrop.cc',
  'sharklasers.com', 'spam4.me', 'grr.la', 'guerrillamail.info',
]);

export interface EmailValidationResult {
  isValid: boolean;
  normalized: string;
  errors: string[];
  isDisposable: boolean;
}

export function validateEmail(email: string, checkDisposable = true): EmailValidationResult {
  const errors: string[] = [];
  
  // Normalize email
  const normalized = email.toLowerCase().trim();
  
  // RFC 5322 compliant email regex (simplified but robust)
  const emailRegex = /^[a-zA-Z0-9.!#$%&'*+\/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;
  
  if (!emailRegex.test(normalized)) {
    errors.push('Please enter a valid email address');
  }
  
  // Check length
  if (normalized.length > 254) {
    errors.push('Email address is too long');
  }
  
  // Check for disposable email
  const domain = normalized.split('@')[1] || '';
  const isDisposable = checkDisposable && DISPOSABLE_EMAIL_DOMAINS.has(domain);
  
  if (isDisposable) {
    errors.push('Disposable email addresses are not allowed');
  }
  
  return {
    isValid: errors.length === 0,
    normalized,
    errors,
    isDisposable,
  };
}

// ============================================
// INPUT SANITIZATION
// ============================================

export function sanitizeInput(input: string): string {
  if (typeof input !== 'string') return '';
  
  return input
    // Remove null bytes
    .replace(/\0/g, '')
    // Escape HTML entities to prevent XSS
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')
    .replace(/\//g, '&#x2F;')
    // Trim whitespace
    .trim();
}

export function sanitizeName(name: string): string {
  if (typeof name !== 'string') return '';
  
  // Allow Unicode characters for international names
  // Remove control characters and dangerous characters
  return name
    .replace(/[\x00-\x1F\x7F]/g, '') // Control characters
    .replace(/[<>'"`;\\]/g, '') // Dangerous chars
    .trim()
    .slice(0, 100); // Max length
}

export function sanitizeUsername(username: string): string {
  if (typeof username !== 'string') return '';
  
  // Only allow alphanumeric, underscore, hyphen
  return username
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .trim()
    .slice(0, 50);
}

// ============================================
// RATE LIMITING (In-memory, use Redis in production)
// ============================================

interface RateLimitEntry {
  count: number;
  firstRequest: number;
  blockedUntil?: number;
}

const rateLimitStore = new Map<string, RateLimitEntry>();

export interface RateLimitConfig {
  maxRequests: number;
  windowMs: number;
  blockDurationMs?: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
  blockedUntil?: number;
}

export function checkRateLimit(
  identifier: string,
  config: RateLimitConfig = { maxRequests: 5, windowMs: 60000, blockDurationMs: 300000 }
): RateLimitResult {
  const now = Date.now();
  const entry = rateLimitStore.get(identifier);
  
  // Check if blocked
  if (entry?.blockedUntil && entry.blockedUntil > now) {
    return {
      allowed: false,
      remaining: 0,
      resetAt: entry.blockedUntil,
      blockedUntil: entry.blockedUntil,
    };
  }
  
  // Clean up expired entries
  if (entry && (now - entry.firstRequest > config.windowMs)) {
    rateLimitStore.delete(identifier);
  }
  
  const currentEntry = rateLimitStore.get(identifier);
  
  if (!currentEntry) {
    // First request in window
    rateLimitStore.set(identifier, { count: 1, firstRequest: now });
    return {
      allowed: true,
      remaining: config.maxRequests - 1,
      resetAt: now + config.windowMs,
    };
  }
  
  // Increment count
  currentEntry.count++;
  
  if (currentEntry.count > config.maxRequests) {
    // Block the IP
    currentEntry.blockedUntil = now + (config.blockDurationMs || 300000);
    return {
      allowed: false,
      remaining: 0,
      resetAt: currentEntry.blockedUntil,
      blockedUntil: currentEntry.blockedUntil,
    };
  }
  
  return {
    allowed: true,
    remaining: config.maxRequests - currentEntry.count,
    resetAt: currentEntry.firstRequest + config.windowMs,
  };
}

// ============================================
// CSRF TOKEN GENERATION
// ============================================

const csrfTokenStore = new Map<string, { token: string; expiresAt: number }>();

export function generateCSRFToken(sessionId: string): string {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = Date.now() + 3600000; // 1 hour
  
  csrfTokenStore.set(sessionId, { token, expiresAt });
  
  return token;
}

export function validateCSRFToken(sessionId: string, token: string): boolean {
  const entry = csrfTokenStore.get(sessionId);
  
  if (!entry) return false;
  if (Date.now() > entry.expiresAt) {
    csrfTokenStore.delete(sessionId);
    return false;
  }
  
  // Timing-safe comparison
  const entryBuffer = Buffer.from(entry.token);
  const tokenBuffer = Buffer.from(token);
  
  if (entryBuffer.length !== tokenBuffer.length) {
    return false;
  }
  
  const valid = crypto.timingSafeEqual(
    new Uint8Array(entryBuffer),
    new Uint8Array(tokenBuffer)
  );
  
  // Invalidate token after use (one-time use)
  if (valid) {
    csrfTokenStore.delete(sessionId);
  }
  
  return valid;
}

// ============================================
// EMAIL VERIFICATION TOKEN
// ============================================

export function generateVerificationToken(): { token: string; hash: string; expiresAt: Date } {
  const token = crypto.randomBytes(32).toString('hex');
  const hash = crypto.createHash('sha256').update(token).digest('hex');
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours
  
  return { token, hash, expiresAt };
}

export function hashVerificationToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

// ============================================
// TIMING ATTACK PREVENTION
// ============================================

export async function constantTimeDelay(minMs: number = 100, maxMs: number = 300): Promise<void> {
  const delay = minMs + Math.random() * (maxMs - minMs);
  await new Promise(resolve => setTimeout(resolve, delay));
}

// ============================================
// HONEYPOT VALIDATION
// ============================================

export function validateHoneypot(honeypotValue: string | undefined | null): boolean {
  // Honeypot should be empty - if it has a value, it's likely a bot
  return !honeypotValue || honeypotValue.trim() === '';
}

