import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcrypt';
import pool from '@/lib/db';
import { createUserFolder, PlatformType } from '@/lib/gcs-storage';
// Email verification disabled - users are auto-verified on registration
import {
  validatePassword,
  validateEmail,
  sanitizeName,
  sanitizeUsername,
  checkRateLimit,
  validateHoneypot,
  constantTimeDelay,
} from '@/lib/security';

// BCRYPT_ROUNDS: 12 is recommended for production (higher = more secure but slower)
const BCRYPT_ROUNDS = 12;

export async function POST(request: NextRequest) {
  const startTime = Date.now();
  
  try {
    // Get client IP for rate limiting
    const forwarded = request.headers.get('x-forwarded-for');
    const clientIP = forwarded?.split(',')[0]?.trim() || 
                     request.headers.get('x-real-ip') || 
                     'unknown';

    // Rate limiting: 5 requests per minute per IP
    const rateLimitResult = checkRateLimit(`register:${clientIP}`, {
      maxRequests: 5,
      windowMs: 60000, // 1 minute
      blockDurationMs: 300000, // 5 minutes block after exceeding
    });

    if (!rateLimitResult.allowed) {
      // Add constant delay to prevent timing attacks
      await constantTimeDelay(100, 200);
      return NextResponse.json(
        { error: 'Too many registration attempts. Please try again later.' },
        { 
          status: 429,
          headers: {
            'Retry-After': String(Math.ceil((rateLimitResult.resetAt - Date.now()) / 1000)),
            'X-RateLimit-Remaining': '0',
          }
        }
      );
    }

    const body = await request.json();
    const { 
      email, 
      password, 
      name, 
      username, 
      platform = 'custom_platform',
      honeypot, // Honeypot field - should be empty
    } = body;

    // Honeypot validation (bot detection)
    if (!validateHoneypot(honeypot)) {
      // Silently reject but return generic success to not alert bots
      await constantTimeDelay(500, 1000);
      return NextResponse.json(
        { message: 'Registration successful. Please check your email to verify your account.' },
        { status: 201 }
      );
    }

    // Validate required fields (generic error message)
    if (!email || !password || !name || !username) {
      await constantTimeDelay(100, 200);
      return NextResponse.json(
        { error: 'All fields are required' },
        { status: 400 }
      );
    }

    // Sanitize inputs
    const sanitizedName = sanitizeName(name);
    const sanitizedUsername = sanitizeUsername(username);

    // Validate name length (2-100 chars, Unicode supported)
    if (sanitizedName.length < 2 || sanitizedName.length > 100) {
      await constantTimeDelay(100, 200);
      return NextResponse.json(
        { error: 'Name must be between 2 and 100 characters' },
        { status: 400 }
      );
    }

    // Validate username (3-50 chars, alphanumeric + underscore/hyphen)
    if (sanitizedUsername.length < 3 || sanitizedUsername.length > 50) {
      await constantTimeDelay(100, 200);
      return NextResponse.json(
        { error: 'Username must be between 3 and 50 characters (letters, numbers, underscore, hyphen only)' },
        { status: 400 }
      );
    }

    // Validate email (format, disposable check, normalize)
    const emailValidation = validateEmail(email, true);
    if (!emailValidation.isValid) {
      await constantTimeDelay(100, 200);
      return NextResponse.json(
        { error: emailValidation.errors[0] || 'Invalid email address' },
        { status: 400 }
      );
    }
    const normalizedEmail = emailValidation.normalized;

    // Validate password strength
    const passwordValidation = validatePassword(password, normalizedEmail, sanitizedName);
    if (!passwordValidation.isValid) {
      await constantTimeDelay(100, 200);
      return NextResponse.json(
        { 
          error: 'Password does not meet security requirements',
          passwordErrors: passwordValidation.errors,
          suggestions: passwordValidation.suggestions,
        },
        { status: 400 }
      );
    }

    // Check if user already exists - use constant time to prevent user enumeration
    const existingUser = await pool.query(
      'SELECT id, email, username FROM users WHERE email = $1 OR username = $2',
      [normalizedEmail, sanitizedUsername]
    );

    // Always perform password hashing to maintain constant time
    // This prevents timing attacks that could reveal if email exists
    const hashedPassword = await bcrypt.hash(password, BCRYPT_ROUNDS);

    if (existingUser.rows.length > 0) {
      // Add delay to match successful registration timing
      await constantTimeDelay(100, 200);
      // Generic error message - don't reveal which field is taken
      return NextResponse.json(
        { error: 'Unable to create account. Please try different credentials.' },
        { status: 400 }
      );
    }

    // Insert user into database with email_verified = true (no verification required) and 10 free Diana credits
    const result = await pool.query(
      `INSERT INTO users (
        username, 
        email, 
        password, 
        name, 
        email_verified,
        diana_credits,
        diana_credits_used,
        subscription_status
      ) 
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8) 
      RETURNING id, username, email, name, created_at, email_verified, diana_credits`,
      [
        sanitizedUsername, 
        normalizedEmail, 
        hashedPassword, 
        sanitizedName,
        true,
        10,
        0,
        'free',
      ]
    );

    const newUser = result.rows[0];

    // Auto-create a personal tenant for the new user
    try {
      const tenantSlug = sanitizedUsername.toLowerCase().replace(/[^a-z0-9]/g, '-');
      const tenantResult = await pool.query(`
        INSERT INTO tenants (id, name, slug, status, subscription_tier)
        VALUES (gen_random_uuid()::text, $1, $2, 'active', 'free')
        RETURNING id
      `, [`${sanitizedName}'s Workspace`, tenantSlug]);

      const tenantId = tenantResult.rows[0].id;

      // Add user as owner of their tenant
      await pool.query(`
        INSERT INTO tenant_users (tenant_id, user_id, role, status)
        VALUES ($1, $2, 'owner', 'active')
      `, [tenantId, newUser.id]);

      console.log(`Created tenant ${tenantId} for new user ${normalizedEmail}`);
    } catch (tenantError: any) {
      // If tenants table doesn't exist, skip tenant creation
      if (tenantError.code === '42P01') {
        console.log('Tenants table not found, skipping tenant creation');
      } else {
        console.error('Error creating tenant for user:', tenantError);
      }
    }

    // Create user folder in GCS with images and files subfolders
    const platformType = (platform === 'enterprise_platform' ? 'enterprise_platform' : 'custom_platform') as PlatformType;
    const storageResult = await createUserFolder(normalizedEmail, platformType);
    if (!storageResult.success) {
      console.warn(`Failed to create GCS folder for user ${normalizedEmail}`);
    } else {
      console.log(`Created GCS folders for user ${normalizedEmail}: images=${storageResult.imagesPath}, files=${storageResult.filesPath}`);
    }

    // Ensure minimum response time to prevent timing attacks
    const elapsedTime = Date.now() - startTime;
    if (elapsedTime < 500) {
      await new Promise(resolve => setTimeout(resolve, 500 - elapsedTime));
    }

    return NextResponse.json(
      { 
        message: 'Registration successful. You can now log in.',
        user: {
          id: newUser.id,
          username: newUser.username,
          email: newUser.email,
          name: newUser.name,
          emailVerified: true,
        },
        // Only include in development
        ...(process.env.NODE_ENV === 'development' && {
          storagePath: storageResult.path,
          imagesPath: storageResult.imagesPath,
          filesPath: storageResult.filesPath,
        }),
      },
      { 
        status: 201,
        headers: {
          'X-RateLimit-Remaining': String(rateLimitResult.remaining),
        }
      }
    );
  } catch (error) {
    console.error('Registration error:', error);
    
    // Ensure minimum response time even on errors
    const elapsedTime = Date.now() - startTime;
    if (elapsedTime < 500) {
      await new Promise(resolve => setTimeout(resolve, 500 - elapsedTime));
    }
    
    return NextResponse.json(
      { error: 'An error occurred. Please try again later.' },
      { status: 500 }
    );
  }
}