import PizZip from 'pizzip';

interface DocxSection {
  heading: string;
  level: number;
  headingIndex: number;
  contentStart: number;
  contentEnd: number;
  originalContent: string;
}

export interface SectionReplacement {
  heading: string;
  content: string;
}

export interface DocxOutlineItem {
  heading: string;
  level: number;
  contentExcerpt: string;
}

function escapeXml(text: string): string {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function unescapeXml(text: string): string {
  return String(text)
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

export function extractTextFromXml(xml: string): string {
  const textMatches = xml.match(/<w:t[^>]*>([^<]*)<\/w:t>/g) || [];
  return textMatches
    .map(match => {
      const textMatch = match.match(/<w:t[^>]*>([^<]*)<\/w:t>/);
      const inner = textMatch?.[1];
      return inner != null ? unescapeXml(inner) : '';
    })
    .join('');
}

export function parseDocxSections(documentXml: string, stylesXml?: string): DocxSection[] {
  const sections: DocxSection[] = [];
  
  const paragraphRegex = /<w:p\b[^>]*>[\s\S]*?<\/w:p>/g;
  const paragraphs: { start: number; end: number; content: string; text: string }[] = [];
  
  let match;
  while ((match = paragraphRegex.exec(documentXml)) !== null) {
    const content = match[0];
    const text = extractTextFromXml(content);
    paragraphs.push({
      start: match.index,
      end: match.index + content.length,
      content,
      text: text.trim(),
    });
  }

  const styleIdRegex = /<w:pStyle\s+w:val="([^"]+)"\s*\/>/i;
  const outlineLvlRegex = /<w:outlineLvl\s+w:val="(\d+)"\s*\/>/i;

  const styleOutlineLevelById = new Map<string, number>();

  if (stylesXml) {
    const styleRegex = /<w:style\b[^>]*w:type="paragraph"[^>]*w:styleId="([^"]+)"[^>]*>([\s\S]*?)<\/w:style>/g;
    const basedOnRegex = /<w:basedOn\b[^>]*w:val="([^"]+)"\s*\/>/i;
    const styleOutlineRegex = /<w:outlineLvl\b[^>]*w:val="(\d+)"\s*\/>/i;

    const basedOnById = new Map<string, string>();
    const directOutlineById = new Map<string, number>();

    let sm: RegExpExecArray | null;
    while ((sm = styleRegex.exec(stylesXml)) !== null) {
      const styleId = sm[1];
      if (!styleId) continue;
      const body = sm[2] || '';
      const based = body.match(basedOnRegex)?.[1];
      if (based) basedOnById.set(styleId, based);
      const ol = body.match(styleOutlineRegex)?.[1];
      if (ol != null && String(ol).trim() !== '') {
        const n = Number(ol);
        if (Number.isFinite(n)) directOutlineById.set(styleId, n);
      }
    }

    const resolving = new Set<string>();
    const resolved = new Map<string, number | null>();

    const resolveOutline = (styleId: string): number | null => {
      if (resolved.has(styleId)) return resolved.get(styleId)!;
      if (resolving.has(styleId)) return null;
      resolving.add(styleId);

      const direct = directOutlineById.get(styleId);
      if (direct != null) {
        resolving.delete(styleId);
        resolved.set(styleId, direct);
        return direct;
      }

      const parent = basedOnById.get(styleId);
      const r = parent ? resolveOutline(parent) : null;
      resolving.delete(styleId);
      resolved.set(styleId, r);
      return r;
    };

    for (const id of new Set([...basedOnById.keys(), ...directOutlineById.keys()])) {
      const ol = resolveOutline(id);
      if (ol != null) styleOutlineLevelById.set(id, ol);
    }
  }

  for (let i = 0; i < paragraphs.length; i++) {
    const p = paragraphs[i]!;
    const styleId = p.content.match(styleIdRegex)?.[1] || '';
    const paraOutline = p.content.match(outlineLvlRegex)?.[1];
    const styleOutline = styleId ? styleOutlineLevelById.get(styleId) : undefined;

    let level: number | null = null;
    if (paraOutline != null && String(paraOutline).trim() !== '') {
      const n = Number(paraOutline);
      if (Number.isFinite(n)) level = n + 1;
    } else if (styleOutline != null) {
      level = styleOutline + 1;
    }

    const isDotNumberHeading = /^\d+\.\d+(?:\.\d+)*\s+\S/.test(p.text);
    if (level == null && isDotNumberHeading) level = 2;
    if (level == null && styleId) {
      const m = styleId.match(/^Heading\s*([1-9])$/i);
      if (m && m[1]) {
        const n = Number(m[1]);
        if (Number.isFinite(n) && n > 0) level = n;
      }
    }

    const looksLikeHeading = Boolean(level != null) && p.text.length > 0 && p.text.length < 160;

    if (looksLikeHeading && p.text.length > 2) {
      let contentEnd = documentXml.length;
      for (let j = i + 1; j < paragraphs.length; j++) {
        const nextP = paragraphs[j]!;
        const nextStyleId = nextP.content.match(styleIdRegex)?.[1] || '';
        const nextParaOutline = nextP.content.match(outlineLvlRegex)?.[1];
        const nextStyleOutline = nextStyleId ? styleOutlineLevelById.get(nextStyleId) : undefined;

        let nextLevel: number | null = null;
        if (nextParaOutline != null && String(nextParaOutline).trim() !== '') {
          const n = Number(nextParaOutline);
          if (Number.isFinite(n)) nextLevel = n + 1;
        } else if (nextStyleOutline != null) {
          nextLevel = nextStyleOutline + 1;
        } else if (nextStyleId) {
          const m = nextStyleId.match(/^Heading\s*([1-9])$/i);
          if (m && m[1]) {
            const n = Number(m[1]);
            if (Number.isFinite(n) && n > 0) nextLevel = n;
          }
        } else if (/^\d+\.\d+(?:\.\d+)*\s+\S/.test(nextP.text)) {
          nextLevel = 2;
        }

        const nextIsHeading = Boolean(nextLevel != null) && nextP.text.length > 0 && nextP.text.length < 160;
        
        if (nextIsHeading && nextP.text.length > 2) {
          contentEnd = nextP.start;
          break;
        }
      }

      const contentStart = p.end;
      const originalContent = documentXml.slice(contentStart, contentEnd);

      sections.push({
        heading: p.text,
        level: level || 1,
        headingIndex: p.start,
        contentStart,
        contentEnd,
        originalContent,
      });
    }
  }

  if (sections.length === 0 && paragraphs.length > 0) {
    const firstNonEmpty = paragraphs.find(p => p.text.trim().length > 0) || paragraphs[0]!;
    const heading = firstNonEmpty.text.trim();
    const contentStart = firstNonEmpty.end;
    const contentEnd = documentXml.length;
    const originalContent = documentXml.slice(contentStart, contentEnd);
    sections.push({
      heading,
      level: 1,
      headingIndex: firstNonEmpty.start,
      contentStart,
      contentEnd,
      originalContent,
    });
  }

  return sections;
}

export function extractTemplateStructure(documentXml: string): { sections: string[]; fullText: string } {
  const sections = parseDocxSections(documentXml);
  const sectionHeadings = sections.map(s => s.heading);
  const fullText = extractTextFromXml(documentXml);
  
  return { sections: sectionHeadings, fullText };
}

function createParagraphXml(text: string, preserveStyle?: string): string {
  const lines = text.split('\n').filter(line => line.trim());
  
  if (lines.length === 0) {
    return '';
  }

  return lines.map(line => {
    const escapedText = escapeXml(line.trim());
    if (preserveStyle) {
      return `<w:p><w:pPr>${preserveStyle}</w:pPr><w:r><w:t>${escapedText}</w:t></w:r></w:p>`;
    }
    return `<w:p><w:r><w:t>${escapedText}</w:t></w:r></w:p>`;
  }).join('');
}

function extractFirstParagraphStyle(xml: string): string | null {
  const pPrMatch = xml.match(/<w:pPr>([\s\S]*?)<\/w:pPr>/);
  if (pPrMatch) {
    const style = pPrMatch[1] ?? '';
    const cleanedStyle = style.replace(/<w:pStyle[^>]*\/?>/, '');
    return cleanedStyle.trim() || null;
  }
  return null;
}

export function replaceDocxSections(
  documentXml: string,
  replacements: SectionReplacement[],
  stylesXml?: string
): string {
  const sections = parseDocxSections(documentXml, stylesXml);
  
  const replacementMap = new Map<string, string>();
  for (const r of replacements) {
    replacementMap.set(r.heading.toLowerCase().trim(), r.content);
  }

  const sortedSections = [...sections].sort((a, b) => b.contentStart - a.contentStart);

  let result = documentXml;

  for (const section of sortedSections) {
    const headingLower = section.heading.toLowerCase().trim();
    
    let newContent: string | undefined;
    for (const [key, value] of replacementMap.entries()) {
      if (headingLower.includes(key) || key.includes(headingLower)) {
        newContent = value;
        break;
      }
    }

    if (newContent && newContent.trim()) {
      const style = extractFirstParagraphStyle(section.originalContent);
      const newXml = createParagraphXml(newContent, style || undefined);
      
      result = result.slice(0, section.contentStart) + newXml + result.slice(section.contentEnd);
    }
  }

  return result;
}

export function editDocxBuffer(
  buffer: Buffer,
  replacements: SectionReplacement[]
): Buffer {
  const zip = new PizZip(buffer);
  
  const documentFile = zip.file('word/document.xml');
  if (!documentFile) {
    throw new Error('Invalid DOCX: missing word/document.xml');
  }

  const documentXml = documentFile.asText();
  const stylesFile = zip.file('word/styles.xml');
  const stylesXml = stylesFile ? stylesFile.asText() : undefined;
  const modifiedXml = replaceDocxSections(documentXml, replacements, stylesXml);
  
  zip.file('word/document.xml', modifiedXml);

  return zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' }) as Buffer;
}

export function getDocxSectionList(buffer: Buffer): string[] {
  const zip = new PizZip(buffer);
  const documentFile = zip.file('word/document.xml');
  if (!documentFile) return [];
  
  const documentXml = documentFile.asText();
  const stylesFile = zip.file('word/styles.xml');
  const stylesXml = stylesFile ? stylesFile.asText() : undefined;
  const sections = parseDocxSections(documentXml, stylesXml);
  return sections.map(s => s.heading);
}

export function getDocxOutline(
  buffer: Buffer,
  opts?: { maxSections?: number; excerptChars?: number }
): DocxOutlineItem[] {
  const maxSections = opts?.maxSections ?? 60;
  const excerptChars = opts?.excerptChars ?? 400;

  const zip = new PizZip(buffer);
  const documentFile = zip.file('word/document.xml');
  if (!documentFile) return [];

  const documentXml = documentFile.asText();
  const stylesFile = zip.file('word/styles.xml');
  const stylesXml = stylesFile ? stylesFile.asText() : undefined;
  const sections = parseDocxSections(documentXml, stylesXml);
  return sections.slice(0, maxSections).map(s => {
    const excerpt = extractTextFromXml(s.originalContent).trim().slice(0, excerptChars);
    return {
      heading: s.heading,
      level: s.level,
      contentExcerpt: excerpt,
    };
  });
}
