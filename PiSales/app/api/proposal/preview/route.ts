import { NextRequest, NextResponse } from 'next/server';
import { enterprisePool, platformPool } from '@/lib/db';
import { requireTenantAuth } from '@/lib/auth/middleware';
import { downloadTenantFile } from '@/lib/storage/gcs-storage';
import { editDocxBuffer } from '@/lib/docx-editor';
import { promisify } from 'util';

export const runtime = 'nodejs';

function getDb(platform: string) {
  return platform === 'enterprise_platform' ? enterprisePool : platformPool;
}

function getStoragePlatform(platform: string): 'platform' | 'enterprise' {
  return platform === 'enterprise_platform' ? 'enterprise' : 'platform';
}

interface SectionReplacement {
  heading: string;
  content: string;
}

interface GeneratedProposal {
  title?: string;
  summary?: string;
  markdown?: string;
  section_replacements?: SectionReplacement[];
  generated_docx_url?: string;
  generated_docx_path?: string;
  text_replacements?: Array<{ find: string; replace: string }>;
}

async function convertDocxToPdf(docxBuffer: Buffer): Promise<Buffer> {
  try {
    const libre = await import('libreoffice-convert');
    const convertAsync = promisify(libre.convert);
    const pdfBuffer = await convertAsync(docxBuffer, '.pdf', undefined) as Buffer;
    return pdfBuffer;
  } catch (error: any) {
    console.error('LibreOffice PDF conversion error:', error);
    throw new Error(`PDF conversion failed: ${error.message}`);
  }
}

function buildReplacementsFromGenerated(generated: GeneratedProposal): SectionReplacement[] {
  if (generated.section_replacements && Array.isArray(generated.section_replacements)) {
    return generated.section_replacements
      .map(r => ({
        heading: String(r.heading || ''),
        content: String(r.content || ''),
      }))
      .filter(r => r.heading.trim().length > 0);
  }
  return [];
}

export async function GET(request: NextRequest) {
  const auth = await requireTenantAuth(request);
  if (auth instanceof NextResponse) return auth;

  const { tenantId } = auth;
  const { searchParams } = new URL(request.url);
  const platform = searchParams.get('platform') || 'custom_platform';
  const runId = searchParams.get('run_id');
  const db = getDb(platform);

  if (!runId) {
    return NextResponse.json({ error: 'run_id is required' }, { status: 400 });
  }

  try {
    const runResult = await db.query(
      `SELECT pr.*, pt.file_url as template_file_url, pt.mime_type as template_mime_type
       FROM proposal_runs pr
       JOIN proposal_templates pt ON pr.template_id = pt.id
       WHERE pr.id = $1 AND pr.tenant_id = $2`,
      [runId, tenantId]
    );

    if (runResult.rows.length === 0) {
      return NextResponse.json({ error: 'Proposal run not found' }, { status: 404 });
    }

    const run = runResult.rows[0];
    const generated: GeneratedProposal = run.generated_json || {};

    const storagePlatform = getStoragePlatform(platform);

    let docxBuffer: Buffer;

    // New approach: if generation produced a fully edited DOCX, use it for preview.
    if (generated.generated_docx_path) {
      const downloadResult = await downloadTenantFile(generated.generated_docx_path, tenantId, storagePlatform);
      if (!downloadResult.success || !downloadResult.data) {
        return NextResponse.json(
          { error: downloadResult.error || 'Failed to download generated proposal file' },
          { status: 500 }
        );
      }
      docxBuffer = downloadResult.data;
    } else {
      // Fallback for older runs: download template and apply section replacements.
      if (!run.template_file_url) {
        return NextResponse.json({ error: 'Template file not found' }, { status: 404 });
      }

      const downloadResult = await downloadTenantFile(run.template_file_url, tenantId, storagePlatform);
      if (!downloadResult.success || !downloadResult.data) {
        return NextResponse.json({ error: downloadResult.error || 'Failed to download template file' }, { status: 500 });
      }

      const templateBuffer = downloadResult.data;
      const replacements = buildReplacementsFromGenerated(generated);

      if (replacements.length > 0) {
        docxBuffer = editDocxBuffer(templateBuffer, replacements);
      } else {
        docxBuffer = templateBuffer;
      }
    }

    // Convert DOCX to PDF to preserve ALL formatting (colors, backgrounds, logos, layouts, tables)
    try {
      const pdfBuffer = await convertDocxToPdf(docxBuffer);
      
      return new NextResponse(new Uint8Array(pdfBuffer), {
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': 'inline',
        },
      });
    } catch (pdfError: any) {
      console.error('PDF conversion failed for preview:', pdfError);
      return NextResponse.json(
        { error: `PDF conversion failed: ${pdfError.message}` },
        { status: 500 }
      );
    }
  } catch (error: any) {
    console.error('Proposal preview error:', error);
    return NextResponse.json({ error: error.message || 'Failed to generate preview' }, { status: 500 });
  }
}
