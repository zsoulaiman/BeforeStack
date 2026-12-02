/**
 * API Route: GET /api/patterns/{category}
 * Returns patterns by category or all patterns
 */

import { NextRequest, NextResponse } from 'next/server';
import {
  getPatternsByCategory,
  getAllPatterns,
  getPatternById,
  searchPatterns,
  suggestPatterns,
  getRelatedPatterns,
  getCategoryDisplayName,
  getCategoryDescription,
  getPatternStats,
  type PatternCategory,
} from '@/lib/patterns';

const VALID_CATEGORIES: PatternCategory[] = ['ddd', 'microservices', 'security', 'eai'];

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ category: string }> }
) {
  try {
    const { category } = await params;
    const { searchParams } = new URL(request.url);
    
    // Handle special routes
    if (category === 'all') {
      return NextResponse.json({
        success: true,
        data: getAllPatterns(),
        stats: getPatternStats(),
      });
    }
    
    if (category === 'stats') {
      return NextResponse.json({
        success: true,
        data: getPatternStats(),
      });
    }
    
    if (category === 'search') {
      const query = searchParams.get('q');
      if (!query) {
        return NextResponse.json(
          { success: false, error: 'Query parameter "q" is required for search' },
          { status: 400 }
        );
      }
      const results = searchPatterns(query);
      return NextResponse.json({
        success: true,
        query,
        count: results.length,
        data: results,
      });
    }
    
    if (category === 'suggest') {
      const message = searchParams.get('message');
      if (!message) {
        return NextResponse.json(
          { success: false, error: 'Query parameter "message" is required for suggestions' },
          { status: 400 }
        );
      }
      const suggestions = suggestPatterns(message);
      return NextResponse.json({
        success: true,
        message,
        count: suggestions.length,
        data: suggestions,
      });
    }
    
    if (category === 'pattern') {
      const id = searchParams.get('id');
      if (!id) {
        return NextResponse.json(
          { success: false, error: 'Query parameter "id" is required' },
          { status: 400 }
        );
      }
      const pattern = getPatternById(id);
      if (!pattern) {
        return NextResponse.json(
          { success: false, error: `Pattern with id "${id}" not found` },
          { status: 404 }
        );
      }
      const related = getRelatedPatterns(id);
      return NextResponse.json({
        success: true,
        data: pattern,
        related,
      });
    }
    
    // Validate category
    if (!VALID_CATEGORIES.includes(category as PatternCategory)) {
      return NextResponse.json(
        {
          success: false,
          error: `Invalid category "${category}". Valid categories: ${VALID_CATEGORIES.join(', ')}`,
          validCategories: VALID_CATEGORIES,
        },
        { status: 400 }
      );
    }
    
    const patterns = getPatternsByCategory(category as PatternCategory);
    
    // Optional provider filter
    const provider = searchParams.get('provider');
    let filteredPatterns = patterns;
    if (provider && ['gcp', 'aws', 'azure'].includes(provider)) {
      filteredPatterns = patterns.filter(p =>
        p.cloudImplementations.some(impl => impl.provider === provider)
      );
    }
    
    return NextResponse.json({
      success: true,
      category,
      displayName: getCategoryDisplayName(category as PatternCategory),
      description: getCategoryDescription(category as PatternCategory),
      count: filteredPatterns.length,
      data: filteredPatterns,
    });
    
  } catch (error) {
    console.error('Error fetching patterns:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    );
  }
}
