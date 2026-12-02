import { NextRequest, NextResponse } from 'next/server';
import path from 'path';
import fs from 'fs';

const LOCAL_STORAGE_ROOT = process.env.LOCAL_STORAGE_ROOT || path.join(process.cwd(), 'uploads');

const MIME_TYPES: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.csv': 'text/csv',
  '.txt': 'text/plain',
  '.md': 'text/markdown',
  '.rtf': 'application/rtf',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
};

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const filePath = searchParams.get('path');

    if (!filePath) {
      return NextResponse.json({ error: 'path parameter is required' }, { status: 400 });
    }

    // Prevent path traversal
    const normalized = path.normalize(filePath).replace(/^(\.\.[/\\])+/, '');
    if (normalized.includes('..')) {
      return NextResponse.json({ error: 'Invalid path' }, { status: 400 });
    }

    const absPath = path.join(LOCAL_STORAGE_ROOT, normalized);

    // Ensure the resolved path is within LOCAL_STORAGE_ROOT
    if (!absPath.startsWith(LOCAL_STORAGE_ROOT)) {
      return NextResponse.json({ error: 'Invalid path' }, { status: 400 });
    }

    if (!fs.existsSync(absPath)) {
      return NextResponse.json({ error: 'File not found' }, { status: 404 });
    }

    const stat = fs.statSync(absPath);
    if (!stat.isFile()) {
      return NextResponse.json({ error: 'Not a file' }, { status: 400 });
    }

    // Determine content type
    const ext = path.extname(absPath).toLowerCase();
    let contentType = MIME_TYPES[ext] || 'application/octet-stream';

    // Try to read from metadata sidecar
    try {
      const metaPath = absPath + '.meta.json';
      if (fs.existsSync(metaPath)) {
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8'));
        if (meta.contentType) contentType = meta.contentType;
      }
    } catch {}

    const fileBuffer = fs.readFileSync(absPath);

    return new NextResponse(new Uint8Array(fileBuffer), {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Length': stat.size.toString(),
        'Content-Disposition': `inline; filename="${path.basename(absPath)}"`,
        'Cache-Control': 'public, max-age=3600',
      },
    });
  } catch (error) {
    console.error('Serve file error:', error);
    return NextResponse.json({ error: 'Failed to serve file' }, { status: 500 });
  }
}
