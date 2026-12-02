import { NextRequest, NextResponse } from 'next/server';
import { enterprisePool, platformPool } from '@/lib/db';
import { requireTenantAuth } from '@/lib/auth/middleware';
import { downloadTenantFile } from '@/lib/storage/gcs-storage';
import { promisify } from 'util';
import PizZip from 'pizzip';

export const runtime = 'nodejs';

function getDb(platform: string) {
  return platform === 'enterprise_platform' ? enterprisePool : platformPool;
}

function getStoragePlatform(platform: string): 'platform' | 'enterprise' {
  return platform === 'enterprise_platform' ? 'enterprise' : 'platform';
}

interface GeneratedProposal {
  title?: string;
  generated_docx_url?: string;
  generated_docx_path?: string;
  text_replacements?: Array<{ find: string; replace: string }>;
}

async function convertDocxToPdf(docxBuffer: Buffer): Promise<Buffer> {
  try {
    const libre = await import('libreoffice-convert');
    const convertAsync = promisify(libre.convert);
    const pdfBuffer = await convertAsync(docxBuffer, '.pdf', undefined);
    return pdfBuffer as Buffer;
  } catch (error: any) {
    console.error('LibreOffice conversion failed:', error.message);
    throw new Error(
      'PDF conversion requires LibreOffice. Please download the DOCX file instead, or install LibreOffice on the server.'
    );
  }
}

function stripEmbeddedFontsFromDocx(buffer: Buffer): Buffer {
  try {
    const zip = new PizZip(buffer);

    // 1) Remove embedded font binaries (word/fonts/*)
    for (const name of Object.keys(zip.files)) {
      if (name.startsWith('word/fonts/')) {
        delete (zip.files as any)[name];
      }
    }

    // 2) Remove embedding flags from settings.xml
    const settingsFile = zip.file('word/settings.xml');
    if (settingsFile) {
      const xml = settingsFile.asText();
      const next = xml
        .replace(/<w:embedTrueTypeFonts\b[^>]*\/?>/g, '')
        .replace(/<w:embedSystemFonts\b[^>]*\/?>/g, '')
        .replace(/<w:saveSubsetFonts\b[^>]*\/?>/g, '');
      zip.file('word/settings.xml', next);
    }

    // 3) Remove ALL font embedding relationships from fontTable.xml.rels
    const fontRelsFile = zip.file('word/_rels/fontTable.xml.rels');
    if (fontRelsFile) {
      const xml = fontRelsFile.asText();
      const next = xml.replace(/<Relationship\b[^>]*\/>/g, '');
      zip.file('word/_rels/fontTable.xml.rels', next);
    }

    // 4) Remove embed tags from fontTable.xml - SELF-CLOSING tags like <w:embedRegular ... />
    const fontTableFile = zip.file('word/fontTable.xml');
    if (fontTableFile) {
      const xml = fontTableFile.asText();
      const next = xml.replace(/<w:embed(?:Regular|Bold|Italic|BoldItalic)\b[^>]*\/>/g, '');
      zip.file('word/fontTable.xml', next);
    }

    // 5) Clean [Content_Types].xml - remove font-related content types
    const contentTypesFile = zip.file('[Content_Types].xml');
    if (contentTypesFile) {
      const xml = contentTypesFile.asText();
      const next = xml
        .replace(/<Default[^>]*Extension="ttf"[^>]*\/>/g, '')
        .replace(/<Default[^>]*Extension="odttf"[^>]*\/>/g, '')
        .replace(/<Default[^>]*ContentType="application\/x-font-ttf"[^>]*\/>/g, '')
        .replace(/<Default[^>]*ContentType="application\/vnd\.openxmlformats-officedocument\.obfuscatedFont"[^>]*\/>/g, '');
      zip.file('[Content_Types].xml', next);
    }

    return zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' }) as Buffer;
  } catch {
    return buffer;
  }
}

export async function GET(request: NextRequest) {
  const auth = await requireTenantAuth(request);
  if (auth instanceof NextResponse) return auth;

  const { tenantId } = auth;
  const { searchParams } = new URL(request.url);
  const platform = searchParams.get('platform') || 'custom_platform';
  const runId = searchParams.get('run_id');
  const format = searchParams.get('format') || 'docx';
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

    // Use the pre-generated DOCX if available (new approach - preserves formatting)
    let docxBuffer: Buffer;
    
    if (generated.generated_docx_path) {
      // Download the pre-generated DOCX that was created during proposal generation
      const downloadResult = await downloadTenantFile(generated.generated_docx_path, tenantId, storagePlatform);
      
      if (!downloadResult.success || !downloadResult.data) {
        return NextResponse.json({ error: downloadResult.error || 'Failed to download generated proposal' }, { status: 500 });
      }
      
      docxBuffer = downloadResult.data;
    } else {
      // Fallback: Download the original template (for older runs without pre-generated DOCX)
      if (!run.template_file_url) {
        return NextResponse.json({ error: 'Template file not found' }, { status: 404 });
      }
      
      const downloadResult = await downloadTenantFile(run.template_file_url, tenantId, storagePlatform);
      
      if (!downloadResult.success || !downloadResult.data) {
        return NextResponse.json({ error: downloadResult.error || 'Failed to download template file' }, { status: 500 });
      }
      
      docxBuffer = downloadResult.data;
    }

    if (format === 'pdf') {
      try {
        const pdfBuffer = await convertDocxToPdf(docxBuffer);
        const filename = `proposal_${runId}.pdf`;

        return new NextResponse(new Uint8Array(pdfBuffer), {
          headers: {
            'Content-Type': 'application/pdf',
            'Content-Disposition': `attachment; filename="${filename}"`,
          },
        });
      } catch (pdfError: any) {
        return NextResponse.json(
          {
            error: pdfError.message,
            fallback: 'docx',
            message: 'PDF conversion failed. Download DOCX instead.',
          },
          { status: 422 }
        );
      }
    }

    const filename = `proposal_${runId}.docx`;

    // Improve compatibility with Google Docs by removing embedded fonts.
    docxBuffer = stripEmbeddedFontsFromDocx(docxBuffer);

    return new NextResponse(new Uint8Array(docxBuffer), {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    });
  } catch (error: any) {
    console.error('Proposal export error:', error);
    return NextResponse.json({ error: error.message || 'Failed to export proposal' }, { status: 500 });
  }
}
