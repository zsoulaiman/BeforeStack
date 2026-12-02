/**
 * Diana Context API
 * Provides project and organization context for Diana
 */

import { NextRequest, NextResponse } from 'next/server';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const projectId = searchParams.get('projectId');
    const userEmail = searchParams.get('userEmail');

    if (!projectId) {
      return NextResponse.json(
        { error: 'projectId is required' },
        { status: 400 }
      );
    }

    if (!userEmail) {
      return NextResponse.json(
        { error: 'userEmail is required' },
        { status: 400 }
      );
    }

    // Fetch project details
    const projectResponse = await fetch(
      `${API_BASE_URL}/api/projects/${projectId}?user_email=${encodeURIComponent(userEmail)}`
    );
    
    let project = null;
    if (projectResponse.ok) {
      project = await projectResponse.json();
    }

    // Fetch organization details
    let organization = null;
    if (project?.organization_id) {
      const orgResponse = await fetch(
        `${API_BASE_URL}/api/organizations/${project.organization_id}?user_email=${encodeURIComponent(userEmail)}`
      );
      if (orgResponse.ok) {
        organization = await orgResponse.json();
      }
    }

    // Fetch architecture data (if available)
    let architecture = null;
    const archResponse = await fetch(
      `${API_BASE_URL}/api/architectures?user_email=${encodeURIComponent(userEmail)}&project_id=${projectId}`
    );
    if (archResponse.ok) {
      const architectures = await archResponse.json();
      if (architectures.length > 0) {
        // Get the most recent architecture
        architecture = architectures[0];
      }
    }

    // Fetch cost estimates (if available)
    let estimates = null;
    const estimatesResponse = await fetch(
      `${API_BASE_URL}/api/estimates?user_email=${encodeURIComponent(userEmail)}&project_id=${projectId}`
    );
    if (estimatesResponse.ok) {
      estimates = await estimatesResponse.json();
    }

    // Build the context response
    const context = {
      project: project ? {
        name: project.name,
        description: project.description,
        client_name: project.client_name,
        provider: project.provider,
        purpose: project.purpose,
      } : null,
      organization: organization ? {
        name: organization.name,
        industry: organization.industry,
        size: organization.size,
      } : null,
      architecture: architecture ? {
        services: architecture.services || [],
        estimatedMonthlyCost: architecture.estimated_cost,
      } : null,
      estimates: estimates ? {
        scenarios: estimates.scenarios || [],
      } : null,
      recentActivity: [], // Could be populated from activity logs
    };

    return NextResponse.json(context);
  } catch (error) {
    console.error('Error fetching Diana context:', error);
    return NextResponse.json(
      { error: 'Failed to fetch context' },
      { status: 500 }
    );
  }
}
