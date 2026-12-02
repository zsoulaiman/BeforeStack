import { NextRequest, NextResponse } from 'next/server';
import { platformPool } from '@/lib/db';
import { getAuthFromRequest } from '@/lib/auth/middleware';

// POST /api/integrations/connect - Initiate OAuth flow for an integration
export async function POST(request: NextRequest) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth?.email) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { provider } = body;
    // Identity and tenant come from the verified session, never the body.
    const user_email = auth.email;
    const tenant_id = auth.tenantId || body.tenant_id;

    if (!provider || !user_email || !tenant_id) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      );
    }

    // Generate OAuth URLs based on provider
    let authUrl = '';
    const redirectUri = `${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/api/integrations/callback`;
    
    switch (provider) {
      case 'google_workspace':
        authUrl = `https://accounts.google.com/o/oauth2/v2/auth?` +
          `client_id=${process.env.GOOGLE_CLIENT_ID}&` +
          `redirect_uri=${encodeURIComponent(redirectUri)}&` +
          `response_type=code&` +
          `scope=${encodeURIComponent('https://www.googleapis.com/auth/drive.readonly https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/calendar.readonly')}&` +
          `state=${encodeURIComponent(JSON.stringify({ provider, tenant_id, user_email }))}`;
        break;
        
      case 'microsoft_azure':
        authUrl = `https://login.microsoftonline.com/common/oauth2/v2.0/authorize?` +
          `client_id=${process.env.AZURE_CLIENT_ID}&` +
          `redirect_uri=${encodeURIComponent(redirectUri)}&` +
          `response_type=code&` +
          `scope=${encodeURIComponent('Files.Read.All Mail.Read Calendars.Read offline_access')}&` +
          `state=${encodeURIComponent(JSON.stringify({ provider, tenant_id, user_email }))}`;
        break;
        
      case 'salesforce':
        authUrl = `https://login.salesforce.com/services/oauth2/authorize?` +
          `client_id=${process.env.SALESFORCE_CLIENT_ID}&` +
          `redirect_uri=${encodeURIComponent(redirectUri)}&` +
          `response_type=code&` +
          `state=${encodeURIComponent(JSON.stringify({ provider, tenant_id, user_email }))}`;
        break;
        
      case 'custom_agent':
        // For custom agents, return a flag to show configuration modal
        return NextResponse.json({
          custom_config_required: true,
          message: 'Custom agent requires manual configuration',
        });
        
      default:
        return NextResponse.json(
          { error: 'Unsupported provider' },
          { status: 400 }
        );
    }

    // Store pending integration in database
    await platformPool.query(
      `INSERT INTO integrations (tenant_id, provider, name, status, config, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, NOW(), NOW())
       ON CONFLICT (tenant_id, provider) DO UPDATE 
       SET status = 'pending', updated_at = NOW()`,
      [tenant_id, provider, provider, 'pending', JSON.stringify({ user_email })]
    );

    return NextResponse.json({
      auth_url: authUrl,
      message: 'OAuth flow initiated',
    });
  } catch (error) {
    console.error('Error initiating OAuth:', error);
    return NextResponse.json(
      { error: 'Failed to initiate connection' },
      { status: 500 }
    );
  }
}
