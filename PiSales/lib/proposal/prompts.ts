/**
 * Proposal Generation Pipeline - Gemini Prompts
 */

import type { ExtractedItem, ClientData, Replacement, QualityIssue } from './types';

export const PROMPTS = {
  
  // PHASE 1.1: Extract template structure
  extractTemplate: (templateText: string) => `
You are analyzing a proposal template to identify ALL items that need replacement.

=== TEMPLATE TEXT ===
"""
${templateText}
"""

=== FIND THESE TYPES ===

1. PLACEHOLDERS - Text meant to be replaced with real values
   Examples of what placeholders might look like (but not limited to):
   - Text in brackets, braces, or angle brackets: [Client Name], {Date}, <Company>
   - Generic text like "Customer Business Name", "Project Name", "City Name"
   - Dates that are clearly template dates
   - "Person", "Name Surname", "[Full Name]"

2. INSTRUCTIONS - Text telling the proposal writer what to do
   Usually contains words like: add, insert, copy, paste, adjust, include
   Often in angle brackets but could be any format

3. EMPTY SECTIONS - Section headings with no content
   - Heading followed by "..." or "."
   - Heading followed by nothing
   - Sub-sections like "11.1." with no title

4. EXAMPLE BLOCKS - Sample content marked as examples
   - Text starting with "EXAMPLE:"
   - Text that is clearly sample content for a different client

5. GENERIC TEXT - Filler text meant to be customized
   - Generic descriptions that should be project-specific
   - Boilerplate that references wrong client/project

=== OUTPUT ===

Return ONLY valid JSON (no markdown, no explanation):
{
  "items": [
    {
      "id": "item_1",
      "text": "exact text from template (MUST match exactly)",
      "type": "placeholder|instruction|empty_section|example_block|generic_text",
      "context": "what section this appears in",
      "location": "cover|body|pricing|scope|appendix|unknown",
      "confidence": 0.0-1.0
    }
  ]
}

=== RULES ===
- "text" MUST be exact character-for-character match from template
- Include ALL items, even if uncertain (use lower confidence)
- Do not generate content, only extract
- Minimum confidence 0.3 to include
- Generate unique IDs: item_1, item_2, etc.
`,

  // PHASE 1.2: Extract patterns from references
  extractReferencePatterns: (ref1Text: string, ref2Text: string, templateText: string) => `
You are comparing filled proposal examples against a template to understand patterns.

=== TEMPLATE (excerpt) ===
"""
${templateText.slice(0, 15000)}
"""

=== FILLED EXAMPLE 1 ===
"""
${ref1Text.slice(0, 20000)}
"""

=== FILLED EXAMPLE 2 ===
"""
${ref2Text.slice(0, 20000)}
"""

=== TASK ===

Compare the template against the filled examples to identify:

1. What template placeholders became in filled versions
2. What content was added to empty sections
3. What writing style/tone is used
4. What level of technical detail is appropriate
5. What patterns exist (bullet points, paragraph length, etc.)

=== OUTPUT ===

Return ONLY valid JSON (no markdown, no explanation):
{
  "patterns": {
    "tone": "formal|semi-formal|technical",
    "detail_level": "high|medium|low",
    "paragraph_style": "short|medium|long",
    "uses_bullets": true|false,
    "typical_section_length": "1-2 sentences|1 paragraph|multiple paragraphs"
  },
  "section_examples": [
    {
      "section_name": "Executive Summary",
      "template_had": "description of what template showed",
      "example_had": "description of content type (NOT the actual text)",
      "content_type": "client-specific intro|technical description|scope overview|etc"
    }
  ],
  "placeholder_mappings": [
    {
      "template_text": "Customer Business Name",
      "becomes": "the actual client name",
      "pattern": "direct replacement"
    }
  ]
}

=== CRITICAL ===
- Do NOT include actual paragraphs/sentences from examples in output
- Only describe PATTERNS and TYPES of content
- This is for learning structure, not copying content
`,

  // PHASE 2.1: Generate content for extracted items
  generateContent: (
    items: ExtractedItem[],
    patterns: any,
    clientData: ClientData,
    ref1Text: string,
    ref2Text: string
  ) => `
You are generating proposal content for a new client.

=== ITEMS TO FILL ===
${JSON.stringify(items, null, 2)}

=== LEARNED PATTERNS ===
${JSON.stringify(patterns, null, 2)}

=== CLIENT DATA ===
${JSON.stringify(clientData, null, 2)}

=== STYLE REFERENCES (LEARN TONE ONLY - NEVER COPY TEXT) ===
Reference 1 excerpt:
"""
${ref1Text.slice(0, 8000)}
"""

Reference 2 excerpt:
"""
${ref2Text.slice(0, 8000)}
"""

=== TASK ===

For EACH item in ITEMS TO FILL, generate appropriate content:

1. Use CLIENT DATA for specific values (name, pricing, services, etc.)
2. Match the tone and style from LEARNED PATTERNS
3. Generate ORIGINAL content - never copy sentences from references
4. For missing data, use "To be determined upon project scoping"

=== OUTPUT ===

Return ONLY valid JSON (no markdown, no explanation):
{
  "replacements": [
    {
      "id": "matching id from items",
      "find": "exact text from items (MUST MATCH)",
      "replace": "your generated content",
      "type": "from items type field",
      "confidence": 0.0-1.0
    }
  ]
}

=== CRITICAL RULES ===

1. NEVER COPY sentences or paragraphs from references - every sentence must be original
2. NEVER INVENT:
   - Prices or costs (use client data pricing or "TBD")
   - SKUs, part numbers, or product codes
   - Technical specs not in client data
   - Client addresses (use "To be confirmed" if not provided)
3. "find" MUST exactly match "text" from the items array
4. Keep each replacement under 800 characters
5. For empty sections, generate content that fits the section title and patterns
6. Never output "EXAMPLE:" - always generate fresh content
7. If client data is missing for an item, write appropriate placeholder text
`,

  // PHASE 2.3: Web search for missing client info
  webSearchPrompt: (clientName: string, missingFields: string[]) => `
Search the web for information about: ${clientName}

Find:
${missingFields.map(f => `- ${f}`).join('\n')}

Return ONLY valid JSON:
{
  "found": {
    "address": "full address if found or null",
    "city": "city if found or null",
    "country": "country if found or null",
    "website": "website if found or null"
  },
  "source": "where you found this information"
}
`,

  // PHASE 3.4: Quality check
  qualityCheck: (originalTemplate: string, filledContent: string, clientData: ClientData) => `
You are a quality checker for a generated proposal.

=== ORIGINAL TEMPLATE (excerpt) ===
"""
${originalTemplate.slice(0, 5000)}
"""

=== GENERATED CONTENT (excerpt) ===
"""
${filledContent.slice(0, 10000)}
"""

=== CLIENT DATA ===
${JSON.stringify(clientData, null, 2)}

=== CHECK FOR ===

1. REMAINING PLACEHOLDERS - Any template text still present
   Look for: [brackets], {braces}, <angles>, "Generic Name", etc.

2. WRONG CLIENT - References to wrong client names
   Should only reference: ${clientData.clientName}

3. EXAMPLE TEXT - Any "EXAMPLE:" or sample content remaining

4. INSTRUCTION TEXT - Any "<add here>" type instructions remaining

5. INVENTED DATA - Prices/specs that weren't in client data
   Valid prices: ${clientData.pricing?.totalMonthlyCost || 'none provided'}

6. INCONSISTENCIES - Client name spelled differently, wrong dates, etc.

=== OUTPUT ===

Return ONLY valid JSON (no markdown, no explanation):
{
  "issues": [
    {
      "type": "placeholder|wrong_client|example|instruction|invented|inconsistent",
      "text": "the problematic text found",
      "suggestion": "how to fix it"
    }
  ],
  "score": 0-100,
  "pass": true|false
}

Score guide:
- 90-100: Ready to use
- 70-89: Minor issues, usable with review
- 50-69: Significant issues need fixing
- Below 50: Major problems, regenerate
`

  ,

  // PHASE 3.5: Repair pass (strict mode)
  repairReplacements: (
    originalTemplate: string,
    clientData: ClientData,
    candidates: Replacement[],
    issues: QualityIssue[]
  ) => `
You are fixing specific proposal replacement texts that failed a quality check.

=== ORIGINAL TEMPLATE (excerpt) ===
"""
${originalTemplate.slice(0, 8000)}
"""

=== CLIENT DATA ===
${JSON.stringify(clientData, null, 2)}

=== QUALITY ISSUES FOUND ===
${JSON.stringify(issues.slice(0, 50), null, 2)}

=== REPLACEMENTS TO REPAIR ===
${JSON.stringify(
  candidates.map(r => ({ id: r.id, find: r.find, replace: r.replace, type: r.type })),
  null,
  2
)}

=== TASK ===
For each replacement in REPLACEMENTS TO REPAIR, rewrite ONLY the "replace" field to address the issues.

=== STRICT RULES ===
1. DO NOT change "find". It must remain an exact match.
2. DO NOT include any instruction placeholders like <...>, {...}, [...], or "EXAMPLE:".
3. DO NOT invent facts not in CLIENT DATA.
   - If data is missing, use safe language like:
     - "To be confirmed"
     - "To be determined upon project scoping"
4. DO NOT copy sentences from references or the template.
5. Keep each "replace" under 800 characters.
6. Output must be professional and consistent with a commercial proposal.

=== OUTPUT ===
Return ONLY valid JSON (no markdown, no explanation):
{
  "replacements": [
    {
      "id": "same id as input",
      "find": "same find as input",
      "replace": "fixed replacement text"
    }
  ]
}
`
};
