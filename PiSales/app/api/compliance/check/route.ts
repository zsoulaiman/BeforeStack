/**
 * Compliance Check API Route
 * POST /api/compliance/check - Run compliance check on content
 */

import { NextRequest, NextResponse } from 'next/server';
import { runComplianceCheck, getComplianceSummary } from '@/lib/services/compliance-engine';

// Helper to get user from request
function getUserFromRequest(request: NextRequest): string | null {
  const iapEmail = request.headers.get('X-Goog-Authenticated-User-Email');
  if (iapEmail) {
    return iapEmail.replace('accounts.google.com:', '');
  }
  const url = new URL(request.url);
  return url.searchParams.get('user_email');
}

// POST - Run compliance check
export async function POST(request: NextRequest) {
  const userEmail = getUserFromRequest(request);
  
  if (!userEmail) {
    return NextResponse.json({ error: 'User not authenticated' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { 
      tenant_id, 
      entity_type, 
      entity_id, 
      content,
      rule_ids
    } = body;

    if (!tenant_id) {
      return NextResponse.json({ error: 'tenant_id is required' }, { status: 400 });
    }

    if (!entity_type || !entity_id) {
      return NextResponse.json({ error: 'entity_type and entity_id are required' }, { status: 400 });
    }

    if (!content) {
      return NextResponse.json({ error: 'content is required' }, { status: 400 });
    }

    const result = await runComplianceCheck({
      tenantId: tenant_id,
      entityType: entity_type,
      entityId: entity_id,
      content,
      ruleIds: rule_ids,
      userId: userEmail,
    });

    return NextResponse.json(result);
  } catch (error: any) {
    console.error('Error running compliance check:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// GET - Get compliance summary for an entity
export async function GET(request: NextRequest) {
  const userEmail = getUserFromRequest(request);
  const url = new URL(request.url);
  const tenantId = url.searchParams.get('tenant_id');
  const entityType = url.searchParams.get('entity_type');
  const entityId = url.searchParams.get('entity_id');
  
  if (!userEmail) {
    return NextResponse.json({ error: 'User not authenticated' }, { status: 401 });
  }

  if (!tenantId || !entityType || !entityId) {
    return NextResponse.json({ error: 'tenant_id, entity_type, and entity_id are required' }, { status: 400 });
  }

  try {
    const summary = await getComplianceSummary(tenantId, entityType, Number.parseInt(entityId));

    if (!summary) {
      return NextResponse.json({ error: 'No compliance data found' }, { status: 404 });
    }

    return NextResponse.json(summary);
  } catch (error: any) {
    console.error('Error getting compliance summary:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
