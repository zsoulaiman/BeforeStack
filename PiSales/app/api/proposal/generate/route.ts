import { NextRequest, NextResponse } from 'next/server';
import { enterprisePool, platformPool } from '@/lib/db';
import { requireTenantAuth } from '@/lib/auth/middleware';
import { uploadTenantFile, downloadTenantFile } from '@/lib/storage/gcs-storage';
import { extractDocxText } from '@/lib/docx-text-replacer';
import { parsePDF } from '@/lib/file-parsers';
import { generateProposal } from '@/lib/proposal';

export const runtime = 'nodejs';

function getDb(platform: string) {
  return platform === 'enterprise_platform' ? enterprisePool : platformPool;
}

function getStoragePlatform(platform: string): 'platform' | 'enterprise' {
  return platform === 'enterprise_platform' ? 'enterprise' : 'platform';
}

type UploadedDocMeta = {
  filename: string;
  size: number;
  mimeType: string;
  url: string;
  path: string;
};

async function extractTextFromPdfBuffer(buffer: Buffer, filename = 'document.pdf'): Promise<string> {
  const result = await parsePDF(buffer, filename);
  if (!result.success || !result.rawText) {
    console.error('[PDF extraction] Failed:', result.error);
    return '';
  }
  console.log(`[PDF extraction] Extracted ${result.rawText.length} chars from ${filename}`);
  return result.rawText;
}

type ContextSourcesSelection = {
  kb_ids?: number[];
  qa_question_ids?: string[];
  rfp_analysis_id?: number | null;
  document_ids?: number[];
};

const CONTEXT_BLOCK_MAX_CHARS = 30000;

/**
 * Resolve user-selected optional context sources (Knowledge Bank entries,
 * project Q&A answers, an RFP analysis, Document Creator docs) into a single
 * bounded text block that is passed to the generation pipeline.
 * All lookups are scoped to the authenticated user / resolved project.
 */
async function resolveContextSources(
  db: any,
  selection: ContextSourcesSelection,
  userEmail: string,
  projectId: number | null
): Promise<string> {
  const sections: string[] = [];

  // Knowledge Bank (shared catalog, selected by id)
  if (Array.isArray(selection.kb_ids) && selection.kb_ids.length > 0) {
    const ids = selection.kb_ids.filter((n) => Number.isFinite(Number(n))).slice(0, 25);
    if (ids.length > 0) {
      const res = await db.query(
        `SELECT question, answer, short_answer, category FROM knowledge_bank WHERE id = ANY($1::int[])`,
        [ids]
      );
      if (res.rows.length > 0) {
        const lines = res.rows.map((r: any) =>
          `Q: ${r.question}\nA: ${r.short_answer || r.answer}`
        );
        sections.push(`### KNOWLEDGE BANK (curated company knowledge)\n${lines.join('\n\n')}`);
      }
    }
  }

  // Project Q&A (answers gathered for this project)
  if (Array.isArray(selection.qa_question_ids) && selection.qa_question_ids.length > 0 && projectId) {
    try {
      const res = await db.query(`SELECT qa_sections FROM project_qa WHERE project_id = $1`, [projectId]);
      const qaSections = res.rows[0]?.qa_sections || [];
      const wanted = new Set(selection.qa_question_ids.map(String));
      const lines: string[] = [];
      for (const section of qaSections) {
        for (const q of section?.questions || []) {
          if (wanted.has(String(q.id)) && (q.answer || '').trim()) {
            lines.push(`[${section.name}] Q: ${q.question}\nA: ${q.answer}`);
          }
        }
      }
      if (lines.length > 0) {
        sections.push(`### PROJECT Q&A (client requirements gathered for this project)\n${lines.join('\n\n')}`);
      }
    } catch (e) {
      console.warn('[proposal/generate] project_qa lookup failed:', e);
    }
  }

  // RFP analysis (one per proposal)
  const rfpId = Number(selection.rfp_analysis_id);
  if (Number.isFinite(rfpId) && rfpId > 0) {
    const res = await db.query(
      `SELECT file_name, analysis, proposal_outline FROM rfp_analyses WHERE id = $1 AND user_email = $2`,
      [rfpId, userEmail]
    );
    const row = res.rows[0];
    if (row?.analysis) {
      const a = row.analysis;
      const parts = [
        `RFP: ${a.projectTitle || row.file_name} (client: ${a.clientName || 'n/a'}, deadline: ${a.submissionDeadline || 'n/a'}, budget: ${a.budget || 'n/a'})`,
        a.summary ? `Summary: ${a.summary}` : '',
        Array.isArray(a.sections)
          ? `Key requirement sections:\n${a.sections.map((s: any) => `- ${s.title}: ${(s.items || []).map((i: any) => i.title).join(', ')}`).join('\n')}`
          : '',
        row.proposal_outline ? `Proposal outline:\n${row.proposal_outline}` : '',
      ].filter(Boolean);
      sections.push(`### RFP ANALYSIS\n${parts.join('\n\n')}`);
    }
  }

  // Document Creator documents
  if (Array.isArray(selection.document_ids) && selection.document_ids.length > 0) {
    const ids = selection.document_ids.filter((n) => Number.isFinite(Number(n))).slice(0, 10);
    if (ids.length > 0) {
      const res = await db.query(
        `SELECT name, content FROM user_documents WHERE id = ANY($1::int[]) AND user_email = $2`,
        [ids, userEmail]
      );
      const docs = res.rows
        .filter((r: any) => (r.content || '').trim())
        .map((r: any) => `--- DOCUMENT: ${r.name} ---\n${String(r.content).slice(0, 8000)}`);
      if (docs.length > 0) {
        sections.push(`### CREATED DOCUMENTS\n${docs.join('\n\n')}`);
      }
    }
  }

  const block = sections.join('\n\n');
  return block.length > CONTEXT_BLOCK_MAX_CHARS
    ? block.slice(0, CONTEXT_BLOCK_MAX_CHARS) + '\n[... context truncated ...]'
    : block;
}

function summarizeArchitecture(arch: any): { name: string; services: Array<{ provider?: string; name?: string; category?: string }> } {
  const name = String(arch?.name || 'Selected Architecture');
  const shapes = Array.isArray(arch?.shapes) ? arch.shapes : [];

  const key = (x: { provider?: string; name?: string; category?: string }) => {
    return `${String(x.provider || '')}|${String(x.name || '')}|${String(x.category || '')}`;
  };

  const seen = new Set<string>();
  const services: Array<{ provider?: string; name?: string; category?: string }> = [];

  for (const s of shapes) {
    const cloudIcon = s?.cloudIcon || s?.data?.cloudIcon || s?.nodeData?.cloudIcon;
    if (!cloudIcon) continue;
    const item = {
      provider: cloudIcon.provider,
      name: cloudIcon.name,
      category: cloudIcon.category,
    };
    const k = key(item);
    if (!seen.has(k)) {
      seen.add(k);
      services.push(item);
    }
  }

  return { name, services };
}

export async function POST(request: NextRequest) {
  const auth = await requireTenantAuth(request);
  if (auth instanceof NextResponse) return auth;

  const { user, tenantId } = auth;
  const { searchParams } = new URL(request.url);
  const platform = searchParams.get('platform') || 'custom_platform';
  const db = getDb(platform);

  try {
    const formData = await request.formData();

    const templateIdRaw = formData.get('template_id');
    const architectureIdRaw = formData.get('architecture_id');
    const projectIdRaw = formData.get('project_id');
    
    // Structured proposal fields
    const clientName = (formData.get('client_name') as string | null) || '';
    const projectObjective = (formData.get('project_objective') as string | null) || '';
    const proposalDate = (formData.get('proposal_date') as string | null) || '';
    const clientAddress = (formData.get('client_address') as string | null) || '';
    const additionalConsiderations = (formData.get('additional_considerations') as string | null) || '';
    const clientLogo = formData.get('client_logo') as File | null;

    // Optional context sources (Knowledge Bank / project Q&A / RFP analysis / created docs)
    let contextSelection: ContextSourcesSelection = {};
    const contextSourcesRaw = formData.get('context_sources');
    if (contextSourcesRaw) {
      try {
        contextSelection = JSON.parse(String(contextSourcesRaw)) || {};
      } catch {
        console.warn('[proposal/generate] Invalid context_sources JSON, ignoring');
      }
    }

    const ref1 = formData.get('reference_1') as File | null;
    const ref2 = formData.get('reference_2') as File | null;

    const parseOptionalId = (v: FormDataEntryValue | null): number | null => {
      if (v == null) return null;
      const s = String(v).trim();
      if (!s || s === 'null' || s === 'undefined') return null;
      const n = Number(s);
      if (!Number.isFinite(n) || n <= 0) return null;
      return n;
    };

    const templateId = Number(String(templateIdRaw || '').trim());
    const requestedArchitectureId = parseOptionalId(architectureIdRaw);
    const requestedProjectId = parseOptionalId(projectIdRaw);

    if (!templateId || !Number.isFinite(templateId)) {
      return NextResponse.json({ error: 'template_id is required' }, { status: 400 });
    }

    if (!ref1 || !ref2) {
      return NextResponse.json({ error: 'Exactly 2 reference PDF files are required' }, { status: 400 });
    }

    if (ref1.type !== 'application/pdf' || ref2.type !== 'application/pdf') {
      return NextResponse.json({ error: 'Reference files must be PDFs' }, { status: 400 });
    }

    const tplRes = await db.query(
      `SELECT id, tenant_id, name, description, file_url, file_path, mime_type, file_size
       FROM proposal_templates
       WHERE id = $1 AND tenant_id = $2`,
      [templateId, tenantId]
    );
    if (tplRes.rows.length === 0) {
      return NextResponse.json({ error: 'Template not found' }, { status: 404 });
    }
    const template = tplRes.rows[0];

    let architecture: any | null = null;
    let resolvedProjectId: number | null = requestedProjectId;
    let resolvedArchitectureId: number | null = null;

    if (requestedArchitectureId) {
      const accessWhere = `(
        da.user_email = $2
        OR p.user_email = $2
        OR p.architects ILIKE '%' || $2 || '%'
        OR ($3::text IS NOT NULL AND p.tenant_id = $3)
      )`;

      let archRes = null as any;

      if (resolvedProjectId) {
        archRes = await db.query(
          `SELECT da.*
           FROM designer_architectures da
           LEFT JOIN projects p ON da.project_id = p.id
           WHERE da.id = $1 AND da.project_id = $4
             AND ${accessWhere}
           LIMIT 1`,
          [requestedArchitectureId, user.email, tenantId, resolvedProjectId]
        );
      }

      if (!archRes || archRes.rows.length === 0) {
        archRes = await db.query(
          `SELECT da.*
           FROM designer_architectures da
           LEFT JOIN projects p ON da.project_id = p.id
           WHERE da.id = $1
             AND ${accessWhere}
           LIMIT 1`,
          [requestedArchitectureId, user.email, tenantId]
        );
      }

      if (archRes.rows.length > 0) {
        architecture = archRes.rows[0];
        resolvedArchitectureId = Number(architecture.id);
        if (!resolvedProjectId && Number.isFinite(Number(architecture.project_id))) {
          resolvedProjectId = Number(architecture.project_id);
        }
      }
    }

    let totalMonthlyCost = 0;
    let cloudServices: any[] = [];
    if (resolvedProjectId) {
      const pricingRes = await db.query(
        `SELECT services, total_monthly_cost, last_synced
         FROM project_cloud_services
         WHERE project_id = $1
         ORDER BY last_synced DESC
         LIMIT 1`,
        [resolvedProjectId]
      );

      const pricingRow = pricingRes.rows[0] || null;
      totalMonthlyCost = pricingRow ? Number(pricingRow.total_monthly_cost || 0) : 0;
      cloudServices = pricingRow?.services || [];
    }

    const templateDownload = await downloadTenantFile(
      String(template.file_path),
      tenantId,
      getStoragePlatform(platform)
    );

    if (!templateDownload.success || !templateDownload.data) {
      return NextResponse.json({ error: templateDownload.error || 'Failed to download template' }, { status: 500 });
    }

    const templateBuffer = templateDownload.data;

    // Extract full text from template for Gemini to analyze placeholders
    let templateText = '';
    if (template.mime_type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
      templateText = extractDocxText(templateBuffer);
    } else if (template.mime_type === 'application/pdf') {
      templateText = await extractTextFromPdfBuffer(templateBuffer);
    }

    console.log('[proposal/generate] template:', template.name, 'mime:', template.mime_type, 'textLength:', templateText.length);

    const ref1Buf = Buffer.from(await ref1.arrayBuffer());
    const ref2Buf = Buffer.from(await ref2.arrayBuffer());

    const ref1Text = await extractTextFromPdfBuffer(ref1Buf, ref1.name);
    const ref2Text = await extractTextFromPdfBuffer(ref2Buf, ref2.name);

    console.log('[proposal/generate] ref1:', ref1.name, 'textLength:', ref1Text.length);
    console.log('[proposal/generate] ref2:', ref2.name, 'textLength:', ref2Text.length);

    // Hard guard: without real extracted reference text, the benchmark/comparison step becomes meaningless.
    // Returning 422 forces the user to fix inputs/extraction instead of silently generating low-quality output.
    if (ref1Text.length < 500 || ref2Text.length < 500) {
      return NextResponse.json(
        {
          error: 'Reference PDF text extraction failed (too little text extracted). Please upload selectable-text PDFs (not scanned images), or provide DOCX references.',
          details: {
            ref1: { filename: ref1.name, extractedChars: ref1Text.length },
            ref2: { filename: ref2.name, extractedChars: ref2Text.length },
          },
        },
        { status: 422 }
      );
    }

    const ref1Upload = await uploadTenantFile(
      ref1Buf,
      ref1.name,
      ref1.type,
      'document',
      resolvedProjectId ? { tenantId, projectId: String(resolvedProjectId) } : { tenantId },
      getStoragePlatform(platform)
    );

    const ref2Upload = await uploadTenantFile(
      ref2Buf,
      ref2.name,
      ref2.type,
      'document',
      resolvedProjectId ? { tenantId, projectId: String(resolvedProjectId) } : { tenantId },
      getStoragePlatform(platform)
    );

    if (!ref1Upload.success || !ref2Upload.success) {
      return NextResponse.json({ error: 'Failed to store reference documents' }, { status: 500 });
    }

    const ref1Meta: UploadedDocMeta = {
      filename: ref1.name,
      size: ref1.size,
      mimeType: ref1.type,
      url: ref1Upload.url,
      path: ref1Upload.path,
    };

    const ref2Meta: UploadedDocMeta = {
      filename: ref2.name,
      size: ref2.size,
      mimeType: ref2.type,
      url: ref2Upload.url,
      path: ref2Upload.path,
    };

    const archSummary = architecture
      ? summarizeArchitecture(architecture)
      : { name: 'No architecture provided', services: [] };

    // Resolve the optional context sources into one bounded text block
    let contextSourcesBlock = '';
    try {
      contextSourcesBlock = await resolveContextSources(db, contextSelection, user.email, resolvedProjectId);
      if (contextSourcesBlock) {
        console.log(`[proposal/generate] Context sources resolved: ${contextSourcesBlock.length} chars`);
      }
    } catch (e) {
      console.warn('[proposal/generate] Failed to resolve context sources (continuing without):', e);
    }

    // Build client data object for the new pipeline
    const pipelineClientData = {
      clientName: clientName || 'Not specified',
      clientAddress: clientAddress || '',
      projectName: projectObjective || '',
      projectObjective: projectObjective || '',
      proposalDate: proposalDate || new Date().toISOString().split('T')[0] || '',
      authorName: (user as any).name || user.email.split('@')[0],
      authorEmail: user.email,
      authorCompany: user.email.split('@')[1] || 'Cloud Solutions Company',
      architecture: architecture ? {
        name: archSummary.name,
        services: archSummary.services.slice(0, 50),
      } : undefined,
      pricing: totalMonthlyCost > 0 ? {
        totalMonthlyCost,
        currency: 'USD',
      } : undefined,
      additionalInfo: {
        additionalConsiderations: additionalConsiderations || 'None',
        cloudServicesCount: Array.isArray(cloudServices) ? cloudServices.length : 0,
        ...(contextSourcesBlock
          ? { contextSources: `Use the following verified client/company context when writing the proposal. Prefer it over generic content; never contradict it:\n\n${contextSourcesBlock}` }
          : {}),
      },
    };

    // Prepare client logo if provided
    let clientLogoData: { buffer: Buffer; filename: string } | undefined;
    if (clientLogo) {
      try {
        clientLogoData = {
          buffer: Buffer.from(await clientLogo.arrayBuffer()),
          filename: clientLogo.name,
        };
      } catch {
        console.warn('[proposal/generate] Failed to read client logo');
      }
    }

    // Run the multi-phase proposal generation pipeline
    console.log('[proposal/generate] Starting pipeline...');
    const pipelineResult = await generateProposal(
      templateBuffer,
      templateText,
      ref1Text,
      ref2Text,
      pipelineClientData,
      clientLogoData
    );

    if (!pipelineResult.success) {
      console.error('[proposal/generate] Pipeline failed:', pipelineResult.errors);
      return NextResponse.json({ 
        error: pipelineResult.errors.join('; ') || 'Proposal generation failed',
        warnings: pipelineResult.warnings,
      }, { status: 502 });
    }

    // Extract text replacements for response
    const textReplacements = pipelineResult.replacements.map(r => ({
      find: r.find,
      replace: r.replace,
    }));

    console.log('[proposal/generate] Pipeline complete:', textReplacements.length, 'replacements, quality:', pipelineResult.qualityScore);

    // Use the buffer from the pipeline (already has replacements applied)
    const modifiedBuffer = pipelineResult.buffer || templateBuffer;

    // Store the modified DOCX
    const modifiedDocxUpload = await uploadTenantFile(
      modifiedBuffer,
      `proposal_${Date.now()}.docx`,
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'document',
      resolvedProjectId ? { tenantId, projectId: String(resolvedProjectId) } : { tenantId },
      getStoragePlatform(platform)
    );

    // Build normalized response with the new format
    const normalized = {
      title: `${pipelineClientData.clientName} - ${pipelineClientData.projectName || 'Proposal'}`,
      text_replacements: textReplacements,
      generated_docx_url: modifiedDocxUpload.success ? modifiedDocxUpload.url : null,
      generated_docx_path: modifiedDocxUpload.success ? modifiedDocxUpload.path : null,
      quality_score: pipelineResult.qualityScore,
      warnings: pipelineResult.warnings,
    };

    // Build markdown from replacements for preview
    const markdown = textReplacements
      .map((r: { find: string; replace: string }) => `**${r.find}** → ${r.replace}`)
      .join('\n\n');

    const runInsert = await db.query(
      `INSERT INTO proposal_runs (
        tenant_id, project_id, architecture_id, template_id,
        template_snapshot, reference_doc_1, reference_doc_2,
        guidance, total_monthly_cost,
        generated_json, generated_markdown,
        created_by
      ) VALUES (
        $1, $2, $3, $4,
        $5::jsonb, $6::jsonb, $7::jsonb,
        $8, $9,
        $10::jsonb, $11,
        $12
      )
      RETURNING id, created_at`,
      [
        tenantId,
        resolvedProjectId,
        resolvedArchitectureId,
        templateId,
        JSON.stringify({
          id: template.id,
          name: template.name,
          description: template.description,
          file_url: template.file_url,
          mime_type: template.mime_type,
          file_size: template.file_size,
        }),
        JSON.stringify(ref1Meta),
        JSON.stringify(ref2Meta),
        JSON.stringify({
          clientName,
          projectObjective,
          proposalDate,
          clientAddress,
          additionalConsiderations,
          hasClientLogo: !!clientLogo,
          contextSources: contextSelection,
        }),
        totalMonthlyCost,
        JSON.stringify(normalized),
        markdown,
        user.email,
      ]
    );

    return NextResponse.json({
      run: runInsert.rows[0],
      generated: normalized,
      markdown,
    });
  } catch (error: any) {
    console.error('Proposal generation error:', error);
    return NextResponse.json({ error: error.message || 'Failed to generate proposal' }, { status: 500 });
  }
}
