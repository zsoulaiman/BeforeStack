/**
 * API Route: GET /api/patterns
 * Returns pattern categories and overview
 */

import { NextResponse } from 'next/server';
import {
  getPatternStats,
  getCategoryDisplayName,
  getCategoryDescription,
  type PatternCategory,
} from '@/lib/patterns';

const CATEGORIES: PatternCategory[] = ['ddd', 'microservices', 'security', 'eai'];

export async function GET() {
  try {
    const stats = getPatternStats();
    
    const categories = CATEGORIES.map(category => ({
      id: category,
      name: getCategoryDisplayName(category),
      description: getCategoryDescription(category),
      patternCount: stats.byCategory[category],
      endpoint: `/api/patterns/${category}`,
    }));
    
    return NextResponse.json({
      success: true,
      totalPatterns: stats.total,
      categories,
      endpoints: {
        all: '/api/patterns/all',
        byCategory: '/api/patterns/{category}',
        search: '/api/patterns/search?q={query}',
        suggest: '/api/patterns/suggest?message={userMessage}',
        pattern: '/api/patterns/pattern?id={patternId}',
        stats: '/api/patterns/stats',
      },
    });
  } catch (error) {
    console.error('Error fetching pattern overview:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    );
  }
}
