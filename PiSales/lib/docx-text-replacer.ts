import PizZip from 'pizzip';

export interface TextReplacement {
  find: string;
  replace: string;
}

/**
 * Escapes special XML characters in text
 */
function escapeXml(text: string): string {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Extracts all text content from a DOCX for analysis
 * Returns the raw text without any XML
 */
export function extractDocxText(buffer: Buffer): string {
  const zip = new PizZip(buffer);
  const documentFile = zip.file('word/document.xml');
  if (!documentFile) return '';
  
  const xml = documentFile.asText();
  
  // Extract text from all <w:t> tags
  const textMatches = xml.match(/<w:t[^>]*>([^<]*)<\/w:t>/g) || [];
  const texts: string[] = [];
  
  for (const match of textMatches) {
    const textMatch = match.match(/<w:t[^>]*>([^<]*)<\/w:t>/);
    if (textMatch && textMatch[1]) {
      texts.push(textMatch[1]
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'"));
    }
  }
  
  return texts.join('');
}

/**
 * Identifies placeholder patterns in the template
 * Looks for patterns like:
 * - <Placeholder>
 * - [Placeholder]
 * - {{Placeholder}}
 * - {Placeholder}
 * - Words in Title Case that look like placeholders
 */
export function findPlaceholders(text: string): string[] {
  const placeholders: Set<string> = new Set();
  
  // Pattern: <Something>
  const angleMatches = text.match(/<[A-Za-z][A-Za-z0-9\s_-]*>/g) || [];
  for (const m of angleMatches) {
    placeholders.add(m);
  }
  
  // Pattern: [Something]
  const bracketMatches = text.match(/\[[A-Za-z][A-Za-z0-9\s_-]*\]/g) || [];
  for (const m of bracketMatches) {
    placeholders.add(m);
  }
  
  // Pattern: {{Something}}
  const doubleBraceMatches = text.match(/\{\{[A-Za-z][A-Za-z0-9\s_-]*\}\}/g) || [];
  for (const m of doubleBraceMatches) {
    placeholders.add(m);
  }
  
  // Pattern: {Something}
  const braceMatches = text.match(/\{[A-Za-z][A-Za-z0-9\s_-]*\}/g) || [];
  for (const m of braceMatches) {
    placeholders.add(m);
  }
  
  return Array.from(placeholders);
}

/**
 * Performs TEXT-ONLY replacement in a DOCX buffer.
 * This function ONLY replaces text content within <w:t> tags.
 * It does NOT modify any XML structure, preserving ALL formatting.
 * 
 * The key insight: DOCX files split text across multiple <w:t> tags.
 * For example, "Project Name" might be:
 *   <w:t>Pro</w:t><w:t>ject </w:t><w:t>Name</w:t>
 * 
 * This function handles this by:
 * 1. Collecting all text runs in a paragraph
 * 2. Finding the placeholder in the combined text
 * 3. Replacing within the appropriate <w:t> tag(s)
 */
export function replaceTextInDocx(buffer: Buffer, replacements: TextReplacement[]): Buffer {
  const zip = new PizZip(buffer);
  
  // Process document.xml
  const documentFile = zip.file('word/document.xml');
  if (documentFile) {
    let xml = documentFile.asText();
    xml = replaceTextInXml(xml, replacements);
    zip.file('word/document.xml', xml);
  }
  
  // Process headers
  const headerFiles = Object.keys(zip.files).filter(name => name.match(/word\/header\d+\.xml/));
  for (const headerFile of headerFiles) {
    const file = zip.file(headerFile);
    if (file) {
      let xml = file.asText();
      xml = replaceTextInXml(xml, replacements);
      zip.file(headerFile, xml);
    }
  }
  
  // Process footers
  const footerFiles = Object.keys(zip.files).filter(name => name.match(/word\/footer\d+\.xml/));
  for (const footerFile of footerFiles) {
    const file = zip.file(footerFile);
    if (file) {
      let xml = file.asText();
      xml = replaceTextInXml(xml, replacements);
      zip.file(footerFile, xml);
    }
  }
  
  return zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' }) as Buffer;
}

/**
 * Replaces text in XML content while preserving structure.
 * Handles the case where text is split across multiple <w:t> tags.
 */
function replaceTextInXml(xml: string, replacements: TextReplacement[]): string {
  let result = xml;
  
  for (const { find, replace } of replacements) {
    if (!find || find.trim() === '') continue;
    
    // First, try simple replacement within single <w:t> tags
    const escapedFind = escapeXml(find);
    const escapedReplace = escapeXml(replace);
    
    // Simple case: text is in a single <w:t> tag
    result = result.split(escapedFind).join(escapedReplace);
    
    // Also try unescaped version (for text that wasn't escaped)
    if (find !== escapedFind) {
      result = result.split(find).join(replace);
    }
  }
  
  // Handle split text runs (text split across multiple <w:t> tags in same paragraph)
  // This is more complex - we need to handle cases like:
  // <w:t>Pro</w:t></w:r><w:r><w:t>ject Name</w:t>
  
  for (const { find, replace } of replacements) {
    if (!find || find.trim() === '') continue;
    result = replaceSplitText(result, find, replace);
  }
  
  return result;
}

/**
 * Handles replacement when text is split across multiple <w:t> elements.
 * Uses a paragraph-level approach to reconstruct and replace text.
 */
function replaceSplitText(xml: string, find: string, replace: string): string {
  // Find all paragraphs
  const paragraphRegex = /<w:p\b[^>]*>[\s\S]*?<\/w:p>/g;
  
  return xml.replace(paragraphRegex, (paragraph) => {
    // Extract all text from this paragraph
    const textParts: Array<{match: string; text: string; start: number; end: number}> = [];
    const textRegex = /<w:t[^>]*>([^<]*)<\/w:t>/g;
    let textMatch;
    
    while ((textMatch = textRegex.exec(paragraph)) !== null) {
      textParts.push({
        match: textMatch[0],
        text: (textMatch[1] || '')
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&quot;/g, '"')
          .replace(/&apos;/g, "'"),
        start: textMatch.index,
        end: textMatch.index + textMatch[0].length
      });
    }
    
    if (textParts.length === 0) return paragraph;
    
    // Combine all text
    const combinedText = textParts.map(p => p.text).join('');
    
    // Check if the find string exists in combined text
    if (!combinedText.includes(find)) return paragraph;
    
    const findPos = combinedText.indexOf(find);
    if (findPos === -1) return paragraph;
    
    // Calculate which text parts contain the find string
    let charCount = 0;
    let startPartIdx = -1;
    let endPartIdx = -1;
    let startOffset = 0;
    let endOffset = 0;
    
    for (let i = 0; i < textParts.length; i++) {
      const part = textParts[i];
      if (!part) continue;
      const partLen = part.text.length;
      
      if (startPartIdx === -1 && charCount + partLen > findPos) {
        startPartIdx = i;
        startOffset = findPos - charCount;
      }
      
      if (startPartIdx !== -1 && charCount + partLen >= findPos + find.length) {
        endPartIdx = i;
        endOffset = findPos + find.length - charCount;
        break;
      }
      
      charCount += partLen;
    }
    
    if (startPartIdx === -1 || endPartIdx === -1) return paragraph;
    
    // If text is within a single part, do simple replacement
    if (startPartIdx === endPartIdx) {
      const part = textParts[startPartIdx];
      if (!part) return paragraph;
      const newText = part.text.slice(0, startOffset) + replace + part.text.slice(endOffset);
      const escapedNewText = escapeXml(newText);
      const newMatch = part.match.replace(/<w:t([^>]*)>[^<]*<\/w:t>/, `<w:t$1>${escapedNewText}</w:t>`);
      return paragraph.slice(0, part.start) + newMatch + paragraph.slice(part.end);
    }
    
    // Text spans multiple parts - put all content in first part, empty the rest
    let result = paragraph;
    
    // Process from end to start to maintain positions
    for (let i = endPartIdx; i >= startPartIdx; i--) {
      const part = textParts[i];
      if (!part) continue;
      let newText = '';
      
      if (i === startPartIdx) {
        // First part: keep text before find, add replacement
        newText = part.text.slice(0, startOffset) + replace;
        if (i === endPartIdx) {
          // Also add text after find if same part
          newText += part.text.slice(endOffset);
        }
      } else if (i === endPartIdx) {
        // Last part: keep text after find
        newText = part.text.slice(endOffset);
      } else {
        // Middle parts: clear them
        newText = '';
      }
      
      const escapedNewText = escapeXml(newText);
      const newMatch = part.match.replace(/<w:t([^>]*)>[^<]*<\/w:t>/, `<w:t$1>${escapedNewText}</w:t>`);
      result = result.slice(0, part.start) + newMatch + result.slice(part.end);
    }
    
    return result;
  });
}

/**
 * Gets a list of all unique text strings in the document
 * that could be placeholders (for Gemini to analyze)
 */
export function getDocxTextForAnalysis(buffer: Buffer): {
  fullText: string;
  potentialPlaceholders: string[];
} {
  const fullText = extractDocxText(buffer);
  const potentialPlaceholders = findPlaceholders(fullText);
  
  return { fullText, potentialPlaceholders };
}
