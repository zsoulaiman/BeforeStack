import mammoth from 'mammoth';
import * as XLSX from 'xlsx';
import Papa from 'papaparse';
import path from 'path';

// pdf-parse types
type PdfParseResult = { text: string; numpages: number; info: Record<string, unknown> };
type PdfParser = (buffer: Buffer) => Promise<PdfParseResult>;

// Lazy-loaded pdf parser (compatible with pdf-parse v2)
let pdfParserFn: PdfParser | null = null;

async function getPdfParser(): Promise<PdfParser | null> {
  if (pdfParserFn) return pdfParserFn;

  try {
    const mod: any = await import('pdf-parse');
    const PDFParse = mod?.PDFParse;
    const VerbosityLevel = mod?.VerbosityLevel;

    if (typeof PDFParse !== 'function') {
      console.error('[PDF] pdf-parse module loaded but PDFParse class is missing');
      return null;
    }

    try {
      const workerPath = path.join(
        process.cwd(),
        'node_modules',
        'pdf-parse',
        'node_modules',
        'pdfjs-dist',
        'build',
        'pdf.worker.mjs'
      );
      if (typeof (PDFParse as any).setWorker === 'function') {
        (PDFParse as any).setWorker(workerPath);
      }
    } catch {
      // ignore
    }

    pdfParserFn = async (buffer: Buffer): Promise<PdfParseResult> => {
      const parser = new PDFParse({
        data: buffer,
        verbosity: VerbosityLevel?.ERRORS,
      });

      try {
        await parser.load();
        
        // pdf-parse v2.x getText() returns TextResult object with .text and .total properties
        const textResult = await parser.getText();
        
        // Extract actual text string from TextResult object
        let text = '';
        if (textResult && typeof textResult === 'object') {
          // v2.x returns { text: string, pages: [...], total: number }
          text = (textResult as any).text || '';
          // If still empty, try to concatenate page texts
          if (!text && Array.isArray((textResult as any).pages)) {
            text = (textResult as any).pages
              .map((p: any) => p?.text || '')
              .join('\n');
          }
        } else if (typeof textResult === 'string') {
          text = textResult;
        }

        let info: Record<string, unknown> = {};
        let numpages = 0;
        try {
          const res = await parser.getInfo();
          if (res && typeof res === 'object') {
            info = res as Record<string, unknown>;
            const n = (res as any).numpages ?? (res as any).numPages ?? (res as any).pages ?? (res as any).numPagesInDocument;
            const asNum = Number(n);
            numpages = Number.isFinite(asNum) ? asNum : 0;
          }
        } catch {
          // ignore
        }
        
        // Also get page count from textResult if available
        if (numpages === 0 && textResult && typeof textResult === 'object') {
          const total = (textResult as any).total;
          if (typeof total === 'number' && total > 0) {
            numpages = total;
          }
        }

        console.log(`[PDF Parser] Extracted: ${text.length} chars, ${numpages} pages`);
        return { text: String(text || ''), numpages, info };
      } finally {
        await parser.destroy().catch(() => undefined);
      }
    };

    return pdfParserFn;
  } catch (err) {
    console.error('[PDF] Failed to load pdf-parse module:', err);
    return null;
  }
}

export interface ExtractedQA {
  question: string;
  answer: string;
  sourceFile: string;
  sourcePage?: number | undefined;
  sourceRow?: number | undefined;
  confidence: number;
  suggestedCategory?: string | undefined;
  suggestedTags?: string[] | undefined;
  isDuplicate?: boolean | undefined;
  duplicateOf?: string | undefined;
}

export interface FileParseResult {
  fileName: string;
  fileType: string;
  success: boolean;
  error?: string;
  rawText?: string;
  extractedQAs: ExtractedQA[];
  pageCount?: number;
}

const CATEGORY_KEYWORDS: Record<string, string[]> = {
  'Security': ['security', 'encryption', 'authentication', 'authorization', 'firewall', 'vulnerability', 'penetration', 'soc2', 'iso27001', 'gdpr', 'hipaa', 'pci', 'compliance'],
  'Technical': ['api', 'integration', 'architecture', 'infrastructure', 'database', 'server', 'cloud', 'aws', 'azure', 'gcp', 'kubernetes', 'docker'],
  'Pricing': ['price', 'pricing', 'cost', 'fee', 'license', 'subscription', 'payment', 'invoice', 'discount'],
  'Support': ['support', 'sla', 'uptime', 'availability', 'maintenance', 'helpdesk', 'ticket', '24/7', 'response time'],
  'Company': ['company', 'history', 'founded', 'employees', 'headquarters', 'revenue', 'clients', 'customers', 'references'],
  'Implementation': ['implementation', 'deployment', 'migration', 'onboarding', 'training', 'timeline', 'project plan'],
  'Data': ['data', 'backup', 'recovery', 'retention', 'privacy', 'storage', 'export', 'import'],
};

const TAG_KEYWORDS: Record<string, string[]> = {
  'cloud': ['cloud', 'aws', 'azure', 'gcp', 'saas', 'paas', 'iaas'],
  'compliance': ['compliance', 'audit', 'certification', 'regulatory', 'gdpr', 'hipaa', 'soc2', 'iso'],
  'security': ['security', 'encryption', 'mfa', '2fa', 'sso', 'oauth'],
  'integration': ['api', 'integration', 'webhook', 'rest', 'graphql', 'soap'],
  'enterprise': ['enterprise', 'scalability', 'high-availability', 'disaster-recovery'],
  'pricing': ['pricing', 'cost', 'license', 'subscription'],
};

function suggestCategory(text: string): string | undefined {
  const lowerText = text.toLowerCase();
  let bestMatch: string | undefined;
  let bestScore = 0;

  for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    const score = keywords.filter(kw => lowerText.includes(kw)).length;
    if (score > bestScore) {
      bestScore = score;
      bestMatch = category;
    }
  }

  return bestScore > 0 ? bestMatch : undefined;
}

function suggestTags(text: string): string[] {
  const lowerText = text.toLowerCase();
  const tags: string[] = [];

  for (const [tag, keywords] of Object.entries(TAG_KEYWORDS)) {
    if (keywords.some(kw => lowerText.includes(kw))) {
      tags.push(tag);
    }
  }

  return tags.slice(0, 5);
}

function extractQAPairsFromText(text: string, fileName: string, pageNum?: number): ExtractedQA[] {
  const qaPairs: ExtractedQA[] = [];
  
  // Pattern 1: Numbered questions (1. Question? Answer...)
  const numberedPattern = /(\d+[\.\)]\s*[^\n?]+\?)\s*\n+([^0-9\n][^\n]+(?:\n(?![0-9]+[\.\)])[^\n]+)*)/gi;
  let match;
  
  while ((match = numberedPattern.exec(text)) !== null) {
    if (!match[1] || !match[2]) continue;
    const question = match[1].replace(/^\d+[\.\)]\s*/, '').trim();
    const answer = match[2].trim();
    
    if (question.length > 10 && answer.length > 10) {
      const combinedText = question + ' ' + answer;
      qaPairs.push({
        question,
        answer,
        sourceFile: fileName,
        sourcePage: pageNum,
        confidence: calculateConfidence(question, answer),
        suggestedCategory: suggestCategory(combinedText),
        suggestedTags: suggestTags(combinedText),
      });
    }
  }

  // Pattern 2: Q: / A: format
  const qaPattern = /(?:Q(?:uestion)?[:.]?\s*)([^\n?]+\??)\s*\n+(?:A(?:nswer)?[:.]?\s*)([^\n]+(?:\n(?!Q(?:uestion)?[:.])[^\n]+)*)/gi;
  
  while ((match = qaPattern.exec(text)) !== null) {
    if (!match[1] || !match[2]) continue;
    const question = match[1].trim();
    const answer = match[2].trim();
    
    if (question.length > 10 && answer.length > 10) {
      const combinedText = question + ' ' + answer;
      qaPairs.push({
        question: question.endsWith('?') ? question : question + '?',
        answer,
        sourceFile: fileName,
        sourcePage: pageNum,
        confidence: calculateConfidence(question, answer),
        suggestedCategory: suggestCategory(combinedText),
        suggestedTags: suggestTags(combinedText),
      });
    }
  }

  // Pattern 3: Bold/Header questions followed by paragraphs
  const headerPattern = /(?:^|\n)([A-Z][^.!?\n]{10,}\?)\s*\n+([^\n]+(?:\n(?![A-Z][^.!?\n]{10,}\?)[^\n]+)*)/g;
  
  while ((match = headerPattern.exec(text)) !== null) {
    if (!match[1] || !match[2]) continue;
    const question = match[1].trim();
    const answer = match[2].trim();
    
    if (question.length > 10 && answer.length > 20) {
      const combinedText = question + ' ' + answer;
      qaPairs.push({
        question,
        answer,
        sourceFile: fileName,
        sourcePage: pageNum,
        confidence: calculateConfidence(question, answer) * 0.8,
        suggestedCategory: suggestCategory(combinedText),
        suggestedTags: suggestTags(combinedText),
      });
    }
  }

  return qaPairs;
}

function calculateConfidence(question: string, answer: string): number {
  let confidence = 0.5;
  
  // Question ends with ?
  if (question.endsWith('?')) confidence += 0.1;
  
  // Question has reasonable length
  if (question.length >= 20 && question.length <= 200) confidence += 0.1;
  
  // Answer has reasonable length
  if (answer.length >= 50 && answer.length <= 2000) confidence += 0.15;
  
  // Question starts with interrogative word
  const interrogatives = ['what', 'how', 'why', 'when', 'where', 'who', 'which', 'do', 'does', 'can', 'will', 'is', 'are'];
  if (interrogatives.some(w => question.toLowerCase().startsWith(w))) confidence += 0.1;
  
  // Answer doesn't look like a question
  if (!answer.endsWith('?')) confidence += 0.05;
  
  return Math.min(confidence, 1);
}

export async function parsePDF(buffer: Buffer, fileName: string): Promise<FileParseResult> {
  try {
    // Dynamic import for pdf-parse
    const pdfParser = await getPdfParser();
    if (!pdfParser) {
      return {
        fileName,
        fileType: 'pdf',
        success: false,
        error: 'PDF parser not available',
        extractedQAs: [],
      };
    }
    
    const data = await pdfParser(buffer);
    const text = data.text;
    const pageCount = data.numpages;
    
    console.log(`[PDF] Parsed ${fileName}: ${text.length} chars, ${pageCount} pages`);
    
    // Try to extract Q&A pairs
    const extractedQAs = extractQAPairsFromText(text, fileName);
    
    return {
      fileName,
      fileType: 'pdf',
      success: true,
      rawText: text,
      extractedQAs,
      pageCount,
    };
  } catch (error) {
    console.error(`[PDF] Error parsing ${fileName}:`, error);
    return {
      fileName,
      fileType: 'pdf',
      success: false,
      error: error instanceof Error ? error.message : 'Failed to parse PDF',
      extractedQAs: [],
    };
  }
}

export async function parseDOCX(buffer: Buffer, fileName: string): Promise<FileParseResult> {
  try {
    const result = await mammoth.extractRawText({ buffer });
    const text = result.value;
    
    const extractedQAs = extractQAPairsFromText(text, fileName);
    
    return {
      fileName,
      fileType: 'docx',
      success: true,
      rawText: text,
      extractedQAs,
    };
  } catch (error) {
    return {
      fileName,
      fileType: 'docx',
      success: false,
      error: error instanceof Error ? error.message : 'Failed to parse DOCX',
      extractedQAs: [],
    };
  }
}

export async function parseXLSX(buffer: Buffer, fileName: string): Promise<FileParseResult> {
  try {
    const workbook = XLSX.read(buffer, { type: 'buffer' });
    const extractedQAs: ExtractedQA[] = [];
    
    for (const sheetName of workbook.SheetNames) {
      const sheet = workbook.Sheets[sheetName];
      if (!sheet) continue;
      const data = XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1 });
      
      if (data.length < 2) continue;
      
      const firstRow = data[0];
      if (!firstRow) continue;
      // Try to find question/answer columns
      const headers = firstRow.map(h => String(h || '').toLowerCase());
      let questionCol = headers.findIndex(h => h.includes('question') || h.includes('q'));
      let answerCol = headers.findIndex(h => h.includes('answer') || h.includes('a') || h.includes('response'));
      
      // If no headers found, assume first two columns
      if (questionCol === -1) questionCol = 0;
      if (answerCol === -1) answerCol = 1;
      
      for (let i = 1; i < data.length; i++) {
        const row = data[i];
        if (!row) continue;
        const question = String(row[questionCol] || '').trim();
        const answer = String(row[answerCol] || '').trim();
        
        if (question.length > 5 && answer.length > 5) {
          const combinedText = question + ' ' + answer;
          extractedQAs.push({
            question: question.endsWith('?') ? question : question + '?',
            answer,
            sourceFile: fileName,
            sourceRow: i + 1,
            confidence: 0.9,
            suggestedCategory: suggestCategory(combinedText),
            suggestedTags: suggestTags(combinedText),
          });
        }
      }
    }
    
    return {
      fileName,
      fileType: 'xlsx',
      success: true,
      extractedQAs,
    };
  } catch (error) {
    return {
      fileName,
      fileType: 'xlsx',
      success: false,
      error: error instanceof Error ? error.message : 'Failed to parse XLSX',
      extractedQAs: [],
    };
  }
}

export async function parseCSV(text: string, fileName: string): Promise<FileParseResult> {
  try {
    const result = Papa.parse<string[]>(text, { header: false, skipEmptyLines: true });
    const data = result.data;
    const extractedQAs: ExtractedQA[] = [];
    
    if (data.length < 2) {
      return { fileName, fileType: 'csv', success: true, extractedQAs: [] };
    }
    
    const firstRow = data[0];
    if (!firstRow) {
      return { fileName, fileType: 'csv', success: true, extractedQAs: [] };
    }
    // Try to find question/answer columns
    const headers = firstRow.map(h => String(h || '').toLowerCase());
    let questionCol = headers.findIndex(h => h.includes('question') || h === 'q');
    let answerCol = headers.findIndex(h => h.includes('answer') || h === 'a' || h.includes('response'));
    
    // If no headers found, assume first two columns
    if (questionCol === -1) questionCol = 0;
    if (answerCol === -1) answerCol = 1;
    
    for (let i = 1; i < data.length; i++) {
      const row = data[i];
      if (!row) continue;
      const question = String(row[questionCol] || '').trim();
      const answer = String(row[answerCol] || '').trim();
      
      if (question.length > 5 && answer.length > 5) {
        const combinedText = question + ' ' + answer;
        extractedQAs.push({
          question: question.endsWith('?') ? question : question + '?',
          answer,
          sourceFile: fileName,
          sourceRow: i + 1,
          confidence: 0.9,
          suggestedCategory: suggestCategory(combinedText),
          suggestedTags: suggestTags(combinedText),
        });
      }
    }
    
    return {
      fileName,
      fileType: 'csv',
      success: true,
      extractedQAs,
    };
  } catch (error) {
    return {
      fileName,
      fileType: 'csv',
      success: false,
      error: error instanceof Error ? error.message : 'Failed to parse CSV',
      extractedQAs: [],
    };
  }
}

export async function parseTXT(text: string, fileName: string): Promise<FileParseResult> {
  try {
    const extractedQAs = extractQAPairsFromText(text, fileName);
    
    return {
      fileName,
      fileType: 'txt',
      success: true,
      rawText: text,
      extractedQAs,
    };
  } catch (error) {
    return {
      fileName,
      fileType: 'txt',
      success: false,
      error: error instanceof Error ? error.message : 'Failed to parse TXT',
      extractedQAs: [],
    };
  }
}

export function detectDuplicates(qaPairs: ExtractedQA[], existingQuestions: string[]): ExtractedQA[] {
  const seen = new Map<string, string>();
  const existingSet = new Set(existingQuestions.map(q => q.toLowerCase().trim()));
  
  return qaPairs.map(qa => {
    const normalizedQ = qa.question.toLowerCase().trim();
    
    // Check against existing KB
    if (existingSet.has(normalizedQ)) {
      return { ...qa, isDuplicate: true, duplicateOf: 'Existing in Knowledge Bank' };
    }
    
    // Check against other extracted Q&As
    if (seen.has(normalizedQ)) {
      return { ...qa, isDuplicate: true, duplicateOf: seen.get(normalizedQ) };
    }
    
    seen.set(normalizedQ, qa.sourceFile);
    return qa;
  });
}

export function getFileType(fileName: string): string {
  const ext = fileName.toLowerCase().split('.').pop() || '';
  const typeMap: Record<string, string> = {
    'pdf': 'pdf',
    'docx': 'docx',
    'doc': 'docx',
    'xlsx': 'xlsx',
    'xls': 'xlsx',
    'csv': 'csv',
    'txt': 'txt',
  };
  return typeMap[ext] || 'unknown';
}
