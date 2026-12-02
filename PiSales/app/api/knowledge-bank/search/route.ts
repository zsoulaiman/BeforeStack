/**
 * Knowledge Bank Search API
 * POST /api/knowledge-bank/search - Hybrid semantic + text search
 */

import { NextRequest, NextResponse } from 'next/server';
import { platformPool } from '@/lib/database/platform-db';
import { getAuthFromRequest } from '@/lib/auth/middleware';

// POST - Hybrid search (semantic + text)
export async function POST(request: NextRequest) {
  const auth = await getAuthFromRequest(request);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { 
      query, 
      tenant_id, 
      mode = 'hybrid', // 'text', 'semantic', 'hybrid'
      limit = 20,
      category,
      tags,
      approved_only = false,
    } = body;

    if (!query || !tenant_id) {
      return NextResponse.json({ error: 'query and tenant_id are required' }, { status: 400 });
    }

    if (!auth.tenantId || auth.tenantId !== tenant_id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const client = await platformPool.connect();

    try {
      let results: any[] = [];

      if (mode === 'text' || mode === 'hybrid') {
        // Text search using trigram similarity
        let textQuery = `
          SELECT kb.*, 
                 u.name as created_by_name,
                 similarity(kb.question, $1) as text_score,
                 'text' as match_type
          FROM knowledge_bank kb
          INNER JOIN users u ON kb.created_by = u.id
          WHERE kb.tenant_id = $2
          AND (
            kb.question ILIKE $3 
            OR kb.answer ILIKE $3 
            OR similarity(kb.question, $1) > 0.1
          )
        `;
        const textValues: any[] = [query, tenant_id, `%${query}%`];
        let paramIndex = 4;

        if (approved_only) {
          textQuery += ` AND kb.approved = true`;
        }

        if (category) {
          textQuery += ` AND kb.category = $${paramIndex++}`;
          textValues.push(category);
        }

        if (tags && tags.length > 0) {
          textQuery += ` AND kb.tags && $${paramIndex++}`;
          textValues.push(tags);
        }

        textQuery += ` ORDER BY similarity(kb.question, $1) DESC LIMIT $${paramIndex}`;
        textValues.push(limit);

        const textResult = await client.query(textQuery, textValues);
        results = textResult.rows.map(row => ({
          ...row,
          score: row.text_score || 0.5,
          match_type: 'text',
        }));
      }

      if (mode === 'semantic' || mode === 'hybrid') {
        // For semantic search, we would use vector embeddings
        // This requires generating an embedding for the query first
        // For now, we'll use a placeholder that can be enhanced later
        
        // Check if embeddings exist
        const embeddingCheck = await client.query(
          `SELECT COUNT(*) FROM document_embeddings 
           WHERE tenant_id = $1 AND embedding IS NOT NULL`,
          [tenant_id]
        );

        if (Number.parseInt(embeddingCheck.rows[0].count) > 0) {
          // If embeddings exist, we could do vector search here
          // This would require calling OpenAI to generate query embedding
          // For now, we'll enhance text search results
          console.log('Vector search available but not yet implemented');
        }
      }

      // Calculate freshness for each result
      const now = new Date();
      results = results.map(entry => {
        const updated = new Date(entry.updated_at);
        const monthsDiff = (now.getTime() - updated.getTime()) / (1000 * 60 * 60 * 24 * 30);
        
        let freshness: 'fresh' | 'aging' | 'stale';
        if (monthsDiff < 3) freshness = 'fresh';
        else if (monthsDiff < 6) freshness = 'aging';
        else freshness = 'stale';

        return {
          ...entry,
          freshness,
        };
      });

      // Sort by score descending
      results.sort((a, b) => (b.score || 0) - (a.score || 0));

      return NextResponse.json({
        results,
        total: results.length,
        query,
        mode,
      });
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('Error searching knowledge bank:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
