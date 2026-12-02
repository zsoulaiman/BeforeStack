/**
 * Proposal Generation Pipeline - Phase 4: Document Generation
 * 
 * Step 4.1: Apply replacements preserving formatting
 * Step 4.2: Handle special elements (tables, images)
 * Step 4.3: Generate final DOCX
 */

import PizZip from 'pizzip';
import path from 'path';
import { replaceTextInDocx } from '@/lib/docx-text-replacer';
import type { Replacement, ClientData } from './types';

/**
 * Escape special XML characters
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
 * Decode XML entities
 */
function decodeXml(text: string): string {
  return String(text)
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function stripEmbeddedFontsFromDocx(buffer: Buffer): { buffer: Buffer; changed: boolean } {
  try {
    const zip = new PizZip(buffer);
    let changed = false;

    // 1) Remove embedded font binaries (word/fonts/*)
    for (const name of Object.keys(zip.files)) {
      if (name.startsWith('word/fonts/')) {
        delete (zip.files as any)[name];
        changed = true;
      }
    }

    // 2) Remove embed flags from settings.xml
    const settingsFile = zip.file('word/settings.xml');
    if (settingsFile) {
      const xml = settingsFile.asText();
      const next = xml
        .replace(/<w:embedTrueTypeFonts\b[^>]*\/?>/g, '')
        .replace(/<w:embedSystemFonts\b[^>]*\/?>/g, '')
        .replace(/<w:saveSubsetFonts\b[^>]*\/?>/g, '');
      if (next !== xml) {
        zip.file('word/settings.xml', next);
        changed = true;
      }
    }

    // 3) Remove font embedding relationships from fontTable.xml.rels
    const fontRelsFile = zip.file('word/_rels/fontTable.xml.rels');
    if (fontRelsFile) {
      const xml = fontRelsFile.asText();
      // Remove ALL relationships (they're all font embeddings)
      const next = xml.replace(/<Relationship\b[^>]*\/>/g, '');
      if (next !== xml) {
        zip.file('word/_rels/fontTable.xml.rels', next);
        changed = true;
      }
    }

    // 4) Remove embed tags from fontTable.xml - handles SELF-CLOSING tags like <w:embedRegular ... />
    const fontTableFile = zip.file('word/fontTable.xml');
    if (fontTableFile) {
      const xml = fontTableFile.asText();
      // Match self-closing embed tags: <w:embedRegular ... /> or <w:embedBold ... /> etc.
      const next = xml.replace(/<w:embed(?:Regular|Bold|Italic|BoldItalic)\b[^>]*\/>/g, '');
      if (next !== xml) {
        zip.file('word/fontTable.xml', next);
        changed = true;
      }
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
      if (next !== xml) {
        zip.file('[Content_Types].xml', next);
        changed = true;
      }
    }

    if (!changed) return { buffer, changed: false };
    const out = zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' }) as Buffer;
    return { buffer: out, changed: true };
  } catch {
    return { buffer, changed: false };
  }
}

/**
 * Step 4.2: Handle special cleanup in DOCX
 */
export function cleanupDocxXml(
  xml: string,
  clientData: ClientData
): string {
  let result = xml;
  const hasPricing = clientData.pricing && clientData.pricing.totalMonthlyCost > 0;
  
  // Process each paragraph
  const paragraphRegex = /<w:p\b[^>]*>[\s\S]*?<\/w:p>/g;
  
  result = result.replace(paragraphRegex, (paragraph) => {
    // Extract all text from paragraph
    const textRegex = /<w:t[^>]*>([\s\S]*?)<\/w:t>/g;
    const texts: string[] = [];
    let match;
    while ((match = textRegex.exec(paragraph)) !== null) {
      texts.push(decodeXml(match[1] || ''));
    }
    const combinedText = texts.join('');
    
    // Check for EXAMPLE: blocks - blank the paragraph
    if (/\bEXAMPLE\s*:/i.test(combinedText)) {
      return paragraph.replace(/<w:t([^>]*)>[^<]*<\/w:t>/g, '<w:t$1></w:t>');
    }
    
    // Check for instruction text
    const hasInstruction = /<[^>]+>/.test(combinedText) && 
      /(copy and paste|insert|add the|please make sure|needs to be adjusted)/i.test(combinedText);
    
    if (hasInstruction) {
      return paragraph.replace(
        /<w:t([^>]*)>[^<]*<\/w:t>/g, 
        '<w:t$1>To be determined</w:t>'
      );
    }
    
    // Strip pricing if no pricing data
    if (!hasPricing) {
      return paragraph.replace(/<w:t([^>]*)>([\s\S]*?)<\/w:t>/g, (_full, attrs, rawText) => {
        const decoded = decodeXml(rawText);
        const cleaned = decoded
          .replace(/\$\s*\d[\d,\.]*\b/g, 'TBD')
          .replace(/\bSAR\s*\d[\d,\.]*\b/g, 'TBD')
          .replace(/\d[\d,\.]*\s*(?:USD|SAR)\b/gi, 'TBD');
        return `<w:t${attrs}>${escapeXml(cleaned)}</w:t>`;
      });
    }
    
    return paragraph;
  });
  
  return result;
}

/**
 * Replace client logo in DOCX header
 */
export function replaceLogoInDocx(
  buffer: Buffer,
  logoBuffer: Buffer,
  logoFilename: string
): Buffer {
  const ext = (path.extname(logoFilename) || '').toLowerCase();
  if (!['.png', '.jpg', '.jpeg'].includes(ext)) return buffer;
  
  try {
    const zip = new PizZip(buffer);
    
    // Find header files and their image relationships
    const headerFiles = Object.keys(zip.files).filter(n => /^word\/header\d+\.xml$/.test(n));
    
    for (const headerFile of headerFiles) {
      const headerXmlFile = zip.file(headerFile);
      if (!headerXmlFile) continue;
      
      const headerXml = headerXmlFile.asText();
      const embedMatch = headerXml.match(/r:embed="(rId\d+)"/);
      if (!embedMatch) continue;
      
      const rId = embedMatch[1];
      const relsPath = `word/_rels/${path.basename(headerFile)}.rels`;
      const relsFile = zip.file(relsPath);
      if (!relsFile) continue;
      
      const relsXml = relsFile.asText();
      const relMatch = relsXml.match(
        new RegExp(`<Relationship[^>]+Id="${rId}"[^>]+Target="([^"]+)"[^>]*/?>`, 'i')
      );
      if (!relMatch) continue;
      
      const target = relMatch[1] || '';
      if (!target) continue;
      const mediaPath = target.startsWith('media/') 
        ? `word/${target}` 
        : `word/${target.replace(/^\.\.\//, '')}`;
      
      const mediaFile = zip.file(mediaPath);
      if (!mediaFile) continue;
      
      // Replace the image
      zip.file(mediaPath, logoBuffer);
      
      return zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' }) as Buffer;
    }
    
    return buffer;
  } catch {
    return buffer;
  }
}

/**
 * Step 4.3: Generate final DOCX with all replacements applied
 */
export function generateFinalDocx(
  templateBuffer: Buffer,
  replacements: Replacement[],
  clientData: ClientData,
  clientLogo?: { buffer: Buffer; filename: string }
): {
  buffer: Buffer;
  warnings: string[];
} {
  const warnings: string[] = [];
  
  try {
    let workingBuffer = templateBuffer;
    
    // Apply client logo if provided
    if (clientLogo) {
      workingBuffer = replaceLogoInDocx(workingBuffer, clientLogo.buffer, clientLogo.filename);
    }
    
    // Convert Replacement[] to TextReplacement[] format
    const textReplacements = replacements
      .filter(r => r.find && r.replace !== undefined)
      .map(r => ({ find: r.find, replace: r.replace }));
    
    // Use the proper text replacement function that handles split runs
    if (textReplacements.length > 0) {
      workingBuffer = replaceTextInDocx(workingBuffer, textReplacements);
    }
    
    // Apply additional cleanup for template artifacts
    const zip = new PizZip(workingBuffer);
    const xmlPaths = ['word/document.xml'];
    for (const name of Object.keys(zip.files)) {
      if (/^word\/header\d+\.xml$/.test(name) || /^word\/footer\d+\.xml$/.test(name)) {
        xmlPaths.push(name);
      }
    }
    
    for (const xmlPath of xmlPaths) {
      const file = zip.file(xmlPath);
      if (!file) continue;
      
      let xml = file.asText();
      xml = cleanupDocxXml(xml, clientData);
      zip.file(xmlPath, xml);
    }

    let resultBuffer = zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' }) as Buffer;

    // Google Docs compatibility: remove embedded fonts + embedding flags.
    const stripped = stripEmbeddedFontsFromDocx(resultBuffer);
    if (stripped.changed) {
      resultBuffer = stripped.buffer;
      warnings.push('Removed embedded fonts for Google Docs compatibility');
    }
    
    console.log(`[document] Generated DOCX with ${replacements.length} replacements`);
    
    return { buffer: resultBuffer, warnings };
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unknown error';
    warnings.push(`DOCX generation failed: ${msg}`);
    return { buffer: templateBuffer, warnings };
  }
}
