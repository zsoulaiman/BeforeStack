import { NextRequest, NextResponse } from 'next/server';
import { 
  parsePDF, 
  parseDOCX, 
  parseXLSX, 
  parseCSV, 
  parseTXT,
  detectDuplicates,
  getFileType,
  ExtractedQA,
  FileParseResult 
} from '@/lib/file-parsers';
import { modelFast } from '@/lib/ai/models';
import { platformPool } from '@/lib/db';
import { getAuthFromRequest } from '@/lib/auth/middleware';

interface AIExtractedQA {
  question: string;
  answer: string;
  category?: string;
  confidence: number;
}

// Extract Q&A using Claude API
async function extractWithClaude(content: string, fileName: string): Promise<ExtractedQA[]> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  
  if (!apiKey) {
    console.error('ANTHROPIC_API_KEY not configured');
    return [];
  }

  try {
    console.log(`[Claude] Extracting Q&A from ${fileName}, content length: ${content.length}`);
    
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: modelFast(),
        max_tokens: 4000,
        messages: [
          {
            role: 'user',
            content: `You are an expert at extracting question-answer pairs from RFP (Request for Proposal) documents.

Extract ALL question-answer pairs from this document. Look for:
1. Explicit questions with answers
2. Requirements that can be rephrased as questions
3. Compliance/security questionnaire items
4. Technical specifications that can become Q&A
5. Any statement that could be useful for future RFP responses

For each Q&A pair, provide:
- question: The question (rephrase if needed to be clear)
- answer: The complete answer
- category: One of: Security, Technical, Pricing, Support, Company, Implementation, Data, Compliance, General
- confidence: 0.0 to 1.0 (how confident you are this is a valid Q&A)

Return ONLY a valid JSON array, no other text or markdown:
[{"question": "...", "answer": "...", "category": "...", "confidence": 0.9}]

If you cannot find any Q&A pairs, return an empty array: []

Document content:
${content.substring(0, 30000)}`
          }
        ],
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`[Claude] API error ${response.status}: ${errorText}`);
      throw new Error(`Claude API error: ${response.status}`);
    }

    const data = await response.json();
    const responseContent = data.content?.[0]?.text;

    console.log(`[Claude] Response received, length: ${responseContent?.length || 0}`);

    if (responseContent) {
      // Extract JSON array from response
      const jsonMatch = responseContent.match(/\[[\s\S]*\]/);
      if (jsonMatch) {
        const parsed: AIExtractedQA[] = JSON.parse(jsonMatch[0]);
        console.log(`[Claude] Extracted ${parsed.length} Q&A pairs from ${fileName}`);
        
        return parsed.map((qa) => ({
          question: qa.question,
          answer: qa.answer,
          sourceFile: fileName,
          confidence: qa.confidence || 0.8,
          suggestedCategory: qa.category,
          suggestedTags: inferTags(qa.question + ' ' + qa.answer),
        }));
      }
    }

    console.log(`[Claude] No Q&A pairs found in response for ${fileName}`);
    return [];
  } catch (error) {
    console.error(`[Claude] Extraction error for ${fileName}:`, error);
    return [];
  }
}

// Infer tags from content
function inferTags(text: string): string[] {
  const lowerText = text.toLowerCase();
  const tags: string[] = [];
  
  const tagKeywords: Record<string, string[]> = {
    'cloud': ['cloud', 'aws', 'azure', 'gcp', 'saas'],
    'compliance': ['compliance', 'audit', 'gdpr', 'hipaa', 'soc2', 'iso'],
    'security': ['security', 'encryption', 'mfa', 'sso'],
    'integration': ['api', 'integration', 'webhook'],
    'enterprise': ['enterprise', 'scalability'],
  };
  
  for (const [tag, keywords] of Object.entries(tagKeywords)) {
    if (keywords.some(kw => lowerText.includes(kw))) {
      tags.push(tag);
    }
  }
  
  return tags.slice(0, 5);
}

export async function POST(request: NextRequest) {
  const auth = await getAuthFromRequest(request);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const formData = await request.formData();
    const files = formData.getAll('files') as File[];
    const tenantId = formData.get('tenant_id') as string;
    const checkDuplicates = formData.get('check_duplicates') === 'true';

    if (!tenantId) {
      return NextResponse.json({ error: 'tenant_id is required' }, { status: 400 });
    }

    if (!auth.tenantId || auth.tenantId !== tenantId) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    if (!files || files.length === 0) {
      return NextResponse.json({ error: 'No files provided' }, { status: 400 });
    }

    console.log(`[Extract] Processing ${files.length} files`);

    // Check if Claude API is available
    if (!process.env.ANTHROPIC_API_KEY) {
      console.error('[Extract] ANTHROPIC_API_KEY not configured');
      return NextResponse.json({ 
        error: 'AI API key not configured. Please set ANTHROPIC_API_KEY in environment variables.',
        success: false,
        fileResults: [],
        extractedQAs: [],
        summary: { totalFiles: files.length, successfulFiles: 0, failedFiles: files.length, totalQAs: 0, duplicates: 0, highConfidence: 0, mediumConfidence: 0, lowConfidence: 0, suggestedCategories: [], suggestedTags: [] }
      }, { status: 500 });
    }

    // Process all files
    const fileResults: { fileName: string; success: boolean; error?: string | undefined; qaCount: number; rawText?: string }[] = [];
    let allQAs: ExtractedQA[] = [];

    for (const file of files) {
      const fileName = file.name;
      const fileType = getFileType(fileName);
      const buffer = Buffer.from(await file.arrayBuffer());

      console.log(`[Extract] Processing file: ${fileName} (${fileType})`);

      let parseResult: FileParseResult;

      // Step 1: Parse the file to get raw text
      switch (fileType) {
        case 'pdf':
          parseResult = await parsePDF(buffer, fileName);
          break;
        case 'docx':
          parseResult = await parseDOCX(buffer, fileName);
          break;
        case 'xlsx':
          parseResult = await parseXLSX(buffer, fileName);
          break;
        case 'csv':
          parseResult = await parseCSV(buffer.toString('utf-8'), fileName);
          break;
        case 'txt':
          parseResult = await parseTXT(buffer.toString('utf-8'), fileName);
          break;
        default:
          parseResult = {
            fileName,
            fileType: 'unknown',
            success: false,
            error: `Unsupported file type: ${fileType}`,
            extractedQAs: [],
          };
      }

      if (!parseResult.success) {
        console.error(`[Extract] Failed to parse ${fileName}: ${parseResult.error}`);
        fileResults.push({
          fileName,
          success: false,
          error: parseResult.error,
          qaCount: 0,
        });
        continue;
      }

      const rawText = parseResult.rawText || '';
      console.log(`[Extract] Parsed ${fileName}, raw text length: ${rawText.length}`);

      if (rawText.length < 50) {
        console.warn(`[Extract] ${fileName} has very little text (${rawText.length} chars)`);
        fileResults.push({
          fileName,
          success: true,
          qaCount: 0,
          rawText: rawText.substring(0, 500),
          error: 'Document has very little extractable text',
        });
        continue;
      }

      // Step 2: Use Claude AI to extract Q&A pairs
      let extractedQAs: ExtractedQA[] = [];
      
      // For spreadsheets, use the already extracted Q&As (they're structured)
      if (fileType === 'xlsx' || fileType === 'csv') {
        extractedQAs = parseResult.extractedQAs;
        console.log(`[Extract] Using ${extractedQAs.length} Q&As from structured file ${fileName}`);
      } else {
        // For documents, use Claude AI
        extractedQAs = await extractWithClaude(rawText, fileName);
      }

      fileResults.push({
        fileName,
        success: true,
        qaCount: extractedQAs.length,
        rawText: rawText.substring(0, 500),
      });

      allQAs = allQAs.concat(extractedQAs);
    }

    console.log(`[Extract] Total Q&As extracted: ${allQAs.length}`);

    // Check for duplicates if requested
    if (checkDuplicates && allQAs.length > 0) {
      try {
        const result = await platformPool.query(
          'SELECT question FROM knowledge_bank WHERE tenant_id = $1',
          [tenantId]
        );
        const existingQuestions = (result.rows || []).map((e: { question: string }) => e.question);
        allQAs = detectDuplicates(allQAs, existingQuestions);
      } catch (err) {
        console.error('[Extract] Failed to check duplicates:', err);
      }
    }

    // Group by confidence level
    const highConfidence = allQAs.filter(qa => qa.confidence >= 0.7);
    const mediumConfidence = allQAs.filter(qa => qa.confidence >= 0.5 && qa.confidence < 0.7);
    const lowConfidence = allQAs.filter(qa => qa.confidence < 0.5);

    // Get unique categories and tags
    const suggestedCategories = [...new Set(allQAs.map(qa => qa.suggestedCategory).filter(Boolean))];
    const suggestedTags = [...new Set(allQAs.flatMap(qa => qa.suggestedTags || []))];

    return NextResponse.json({
      success: true,
      fileResults,
      extractedQAs: allQAs,
      summary: {
        totalFiles: files.length,
        successfulFiles: fileResults.filter(f => f.success).length,
        failedFiles: fileResults.filter(f => !f.success).length,
        totalQAs: allQAs.length,
        duplicates: allQAs.filter(qa => qa.isDuplicate).length,
        highConfidence: highConfidence.length,
        mediumConfidence: mediumConfidence.length,
        lowConfidence: lowConfidence.length,
        suggestedCategories,
        suggestedTags,
      },
    });
  } catch (error) {
    console.error('[Extract] Error:', error);
    return NextResponse.json(
      { 
        error: error instanceof Error ? error.message : 'Failed to process files',
        success: false,
        fileResults: [],
        extractedQAs: [],
        summary: { totalFiles: 0, successfulFiles: 0, failedFiles: 0, totalQAs: 0, duplicates: 0, highConfidence: 0, mediumConfidence: 0, lowConfidence: 0, suggestedCategories: [], suggestedTags: [] }
      },
      { status: 500 }
    );
  }
}
