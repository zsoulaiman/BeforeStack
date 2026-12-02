import { NextRequest, NextResponse } from 'next/server';
import { platformPool } from '@/lib/db';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const query = searchParams.get('q')?.trim();

    if (!query || query.length < 2) {
      return NextResponse.json({ results: [] });
    }

    const searchPattern = `%${query}%`;
    const results: any[] = [];

    // Search architectures
    try {
      const { rows } = await platformPool.query(
        `SELECT id, name, updated_at as date 
         FROM designer_architectures 
         WHERE LOWER(name) ILIKE LOWER($1) 
         ORDER BY updated_at DESC LIMIT 5`,
        [searchPattern]
      );
      results.push(...rows.map((a: any) => ({
        id: a.id, title: a.name, type: 'architecture',
        subtitle: 'Architecture Design',
        path: `/design-architecture/designer?load=${a.id}`,
        date: a.date,
      })));
    } catch {}

    // Search presales deals
    try {
      const { rows } = await platformPool.query(
        `SELECT id, name, client_name, stage, updated_at as date 
         FROM presales_deals 
         WHERE name ILIKE $1 OR client_name ILIKE $1
         ORDER BY updated_at DESC LIMIT 5`,
        [searchPattern]
      );
      results.push(...rows.map((d: any) => ({
        id: d.id, title: d.name, type: 'deal',
        subtitle: `${d.client_name} · ${d.stage}`,
        path: `/platform/presales-cycle`,
        date: d.date,
      })));
    } catch {}

    // Search knowledge bank
    try {
      const { rows } = await platformPool.query(
        `SELECT id, question, short_answer, category, updated_at as date 
         FROM knowledge_bank 
         WHERE question ILIKE $1 OR answer ILIKE $1
         ORDER BY updated_at DESC LIMIT 5`,
        [searchPattern]
      );
      results.push(...rows.map((k: any) => ({
        id: k.id, title: k.question, type: 'knowledge',
        subtitle: k.short_answer || k.category || 'Knowledge Bank',
        path: `/platform/knowledge-bank`,
        date: k.date,
      })));
    } catch {}

    // Search solution patterns
    try {
      const { rows } = await platformPool.query(
        `SELECT id, name, industry, complexity, updated_at as date 
         FROM solution_patterns 
         WHERE name ILIKE $1 OR description ILIKE $1
         ORDER BY updated_at DESC LIMIT 5`,
        [searchPattern]
      );
      results.push(...rows.map((p: any) => ({
        id: p.id, title: p.name, type: 'pattern',
        subtitle: `${p.industry} · ${p.complexity}`,
        path: `/platform/knowledge-bank`,
        date: p.date,
      })));
    } catch {}

    // Search documentation
    try {
      const { rows } = await platformPool.query(
        `SELECT ad.id, da.name as arch_name, ad.updated_at as date 
         FROM architecture_documentations ad
         JOIN designer_architectures da ON ad.architecture_id = da.id
         WHERE ad.content ILIKE $1 OR da.name ILIKE $1
         ORDER BY ad.updated_at DESC LIMIT 3`,
        [searchPattern]
      );
      results.push(...rows.map((d: any) => ({
        id: d.id, title: `${d.arch_name} Documentation`, type: 'documentation',
        subtitle: 'Architecture Documentation',
        path: `/platform/documentation`,
        date: d.date,
      })));
    } catch {}

    // Search projects
    try {
      const { rows } = await platformPool.query(
        `SELECT id, name, client_name, updated_at as date 
         FROM projects 
         WHERE name ILIKE $1 OR client_name ILIKE $1
         ORDER BY updated_at DESC LIMIT 3`,
        [searchPattern]
      );
      results.push(...rows.map((p: any) => ({
        id: p.id, title: p.name, type: 'project',
        subtitle: p.client_name || 'Project',
        path: `/platform/dashboard`,
        date: p.date,
      })));
    } catch {}

    // Sort all results by date
    results.sort((a, b) => {
      const dateA = a.date ? new Date(a.date).getTime() : 0;
      const dateB = b.date ? new Date(b.date).getTime() : 0;
      return dateB - dateA;
    });

    return NextResponse.json({ results: results.slice(0, 20) });
  } catch (error) {
    console.error('Search error:', error);
    return NextResponse.json({ results: [] });
  }
}
