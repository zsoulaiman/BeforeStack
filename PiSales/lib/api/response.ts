/**
 * Standardized API Response Utilities
 * Provides consistent response format across all API routes
 */

import { NextResponse } from 'next/server';

// Response types
export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: ApiError;
  meta?: ApiMeta;
}

export interface ApiError {
  code: string;
  message: string;
  details?: unknown;
  field?: string;
}

export interface ApiMeta {
  timestamp: string;
  requestId: string;
  pagination?: PaginationMeta;
  version?: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

// Error codes
export const ErrorCodes = {
  // Client errors (4xx)
  BAD_REQUEST: 'BAD_REQUEST',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  RATE_LIMITED: 'RATE_LIMITED',
  
  // Server errors (5xx)
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  SERVICE_UNAVAILABLE: 'SERVICE_UNAVAILABLE',
  DATABASE_ERROR: 'DATABASE_ERROR',
  EXTERNAL_SERVICE_ERROR: 'EXTERNAL_SERVICE_ERROR',
} as const;

export type ErrorCode = typeof ErrorCodes[keyof typeof ErrorCodes];

// Generate unique request ID
function generateRequestId(): string {
  return `req_${Date.now()}_${crypto.randomUUID()}`;
}

// Create metadata
function createMeta(pagination?: PaginationMeta): ApiMeta {
  return {
    timestamp: new Date().toISOString(),
    requestId: generateRequestId(),
    version: '1.0',
    ...(pagination && { pagination })
  };
}

/**
 * Success response helper
 */
export function success<T>(
  data: T,
  options?: {
    pagination?: PaginationMeta;
    status?: number;
  }
): NextResponse<ApiResponse<T>> {
  const response: ApiResponse<T> = {
    success: true,
    data,
    meta: createMeta(options?.pagination)
  };

  return NextResponse.json(response, { status: options?.status || 200 });
}

/**
 * Error response helper
 */
export function error(
  code: ErrorCode,
  message: string,
  options?: {
    details?: unknown;
    field?: string;
    status?: number;
  }
): NextResponse<ApiResponse<never>> {
  const statusMap: Record<ErrorCode, number> = {
    [ErrorCodes.BAD_REQUEST]: 400,
    [ErrorCodes.UNAUTHORIZED]: 401,
    [ErrorCodes.FORBIDDEN]: 403,
    [ErrorCodes.NOT_FOUND]: 404,
    [ErrorCodes.CONFLICT]: 409,
    [ErrorCodes.VALIDATION_ERROR]: 422,
    [ErrorCodes.RATE_LIMITED]: 429,
    [ErrorCodes.INTERNAL_ERROR]: 500,
    [ErrorCodes.SERVICE_UNAVAILABLE]: 503,
    [ErrorCodes.DATABASE_ERROR]: 500,
    [ErrorCodes.EXTERNAL_SERVICE_ERROR]: 502,
  };

  const apiError: ApiError = {
    code,
    message,
  };
  
  if (options?.details) apiError.details = options.details;
  if (options?.field) apiError.field = options.field;

  const response: ApiResponse<never> = {
    success: false,
    error: apiError,
    meta: createMeta()
  };

  return NextResponse.json(response, { 
    status: options?.status || statusMap[code] || 500 
  });
}

/**
 * Paginated response helper
 */
export function paginated<T>(
  data: T[],
  options: {
    page: number;
    limit: number;
    total: number;
  }
): NextResponse<ApiResponse<T[]>> {
  const totalPages = Math.ceil(options.total / options.limit);
  
  const pagination: PaginationMeta = {
    page: options.page,
    limit: options.limit,
    total: options.total,
    totalPages,
    hasNext: options.page < totalPages,
    hasPrev: options.page > 1
  };

  return success(data, { pagination });
}

/**
 * Created response (201)
 */
export function created<T>(data: T): NextResponse<ApiResponse<T>> {
  return success(data, { status: 201 });
}

/**
 * No content response (204)
 */
export function noContent(): NextResponse {
  return new NextResponse(null, { status: 204 });
}

/**
 * Validation error helper
 */
export function validationError(
  errors: Array<{ field: string; message: string }>
): NextResponse<ApiResponse<never>> {
  return error(ErrorCodes.VALIDATION_ERROR, 'Validation failed', {
    details: errors,
    status: 422
  });
}

/**
 * Not found helper
 */
export function notFound(resource: string = 'Resource'): NextResponse<ApiResponse<never>> {
  return error(ErrorCodes.NOT_FOUND, `${resource} not found`, { status: 404 });
}

/**
 * Unauthorized helper
 */
export function unauthorized(message: string = 'Authentication required'): NextResponse<ApiResponse<never>> {
  return error(ErrorCodes.UNAUTHORIZED, message, { status: 401 });
}

/**
 * Forbidden helper
 */
export function forbidden(message: string = 'Access denied'): NextResponse<ApiResponse<never>> {
  return error(ErrorCodes.FORBIDDEN, message, { status: 403 });
}

/**
 * Internal server error helper
 */
export function serverError(
  message: string = 'An unexpected error occurred',
  details?: unknown
): NextResponse<ApiResponse<never>> {
  // Log the error for debugging (don't expose details in production)
  if (details) {
    console.error('Server error:', details);
  }
  
  return error(ErrorCodes.INTERNAL_ERROR, message, {
    status: 500,
    details: process.env.NODE_ENV === 'development' ? details : undefined
  });
}

/**
 * Database error helper
 */
export function databaseError(
  operation: string,
  details?: unknown
): NextResponse<ApiResponse<never>> {
  console.error(`Database error during ${operation}:`, details);
  
  return error(ErrorCodes.DATABASE_ERROR, `Database operation failed: ${operation}`, {
    status: 500
  });
}

/**
 * Rate limit error helper
 */
export function rateLimited(
  retryAfter?: number
): NextResponse<ApiResponse<never>> {
  const response = error(ErrorCodes.RATE_LIMITED, 'Too many requests', { status: 429 });
  
  if (retryAfter) {
    response.headers.set('Retry-After', String(retryAfter));
  }
  
  return response;
}

// Export all helpers
export default {
  success,
  error,
  paginated,
  created,
  noContent,
  validationError,
  notFound,
  unauthorized,
  forbidden,
  serverError,
  databaseError,
  rateLimited,
  ErrorCodes
};
