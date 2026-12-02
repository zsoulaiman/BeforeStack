/**
 * Compliance Engine Service
 * Automated compliance checking for documents, RFP answers, and knowledge bank entries
 */

import { platformPool } from '@/lib/database/platform-db';
import { ComplianceRule, RuleConfig } from '@/lib/database/schemas/compliance';
import { modelFast } from '@/lib/ai/models';

export interface ComplianceCheckInput {
  tenantId: string;
  entityType: 'document' | 'rfp_answer' | 'knowledge_bank' | 'architecture' | 'deal' | 'project';
  entityId: number;
  content: string;
  ruleIds?: number[];
  userId?: string;
}

export interface ComplianceCheckOutput {
  entityType: string;
  entityId: number;
  totalChecks: number;
  passed: number;
  failed: number;
  warnings: number;
  blocked: number;
  score: number;
  canSubmit: boolean;
  results: CheckResult[];
}

interface CheckResult {
  ruleId: number;
  ruleName: string;
  ruleType: string;
  severity: string;
  status: 'pass' | 'fail' | 'warning' | 'skipped';
  details?: string | undefined;
  matchedContent?: string | undefined;
  positionStart?: number | undefined;
  positionEnd?: number | undefined;
}

/**
 * Main compliance checking function
 */
export async function runComplianceCheck(input: ComplianceCheckInput): Promise<ComplianceCheckOutput> {
  const client = await platformPool.connect();
  
  try {
    // Get applicable rules
    let rulesQuery = `
      SELECT * FROM compliance_rules 
      WHERE tenant_id = $1 AND active = TRUE
    `;
    const rulesValues: any[] = [input.tenantId];

    if (input.ruleIds && input.ruleIds.length > 0) {
      rulesQuery += ` AND id = ANY($2)`;
      rulesValues.push(input.ruleIds);
    } else {
      rulesQuery += ` AND ($2 = ANY(applies_to) OR applies_to = '{}')`;
      rulesValues.push(input.entityType);
    }

    rulesQuery += ` ORDER BY order_index, severity DESC`;

    const rulesResult = await client.query(rulesQuery, rulesValues);
    const rules: ComplianceRule[] = rulesResult.rows;

    const results: CheckResult[] = [];
    let passed = 0;
    let failed = 0;
    let warnings = 0;
    let blocked = 0;

    // Run each rule
    for (const rule of rules) {
      const checkResult = await checkRule(rule, input.content);
      results.push(checkResult);

      // Save result to database
      await client.query(
        `INSERT INTO compliance_check_results 
         (tenant_id, rule_id, entity_type, entity_id, status, details, matched_content, position_start, position_end, checked_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          input.tenantId,
          rule.id,
          input.entityType,
          input.entityId,
          checkResult.status,
          checkResult.details,
          checkResult.matchedContent,
          checkResult.positionStart,
          checkResult.positionEnd,
          input.userId,
        ]
      );

      // Count results
      if (checkResult.status === 'pass') {
        passed++;
      } else if (checkResult.status === 'fail') {
        failed++;
        if (rule.severity === 'block') {
          blocked++;
        }
      } else if (checkResult.status === 'warning') {
        warnings++;
      }
    }

    const totalChecks = rules.length;
    const score = totalChecks > 0 ? Math.round((passed / totalChecks) * 100) : 100;
    const canSubmit = blocked === 0;

    return {
      entityType: input.entityType,
      entityId: input.entityId,
      totalChecks,
      passed,
      failed,
      warnings,
      blocked,
      score,
      canSubmit,
      results,
    };
  } finally {
    client.release();
  }
}

/**
 * Check a single rule against content
 */
async function checkRule(rule: ComplianceRule, content: string): Promise<CheckResult> {
  const baseResult: CheckResult = {
    ruleId: rule.id,
    ruleName: rule.name,
    ruleType: rule.rule_type,
    severity: rule.severity,
    status: 'pass',
  };

  try {
    switch (rule.rule_type) {
      case 'keyword':
        return checkKeywordRule(rule, content, baseResult);
      case 'regex':
        return checkRegexRule(rule, content, baseResult);
      case 'length':
        return checkLengthRule(rule, content, baseResult);
      case 'required':
        return checkRequiredRule(rule, content, baseResult);
      case 'ai':
        return await checkAIRule(rule, content, baseResult);
      default:
        return { ...baseResult, status: 'skipped', details: 'Unknown rule type' };
    }
  } catch (error: any) {
    return { ...baseResult, status: 'skipped', details: `Error: ${error.message}` };
  }
}

/**
 * Keyword-based rule checking
 */
function checkKeywordRule(rule: ComplianceRule, content: string, baseResult: CheckResult): CheckResult {
  const config = rule.rule_config as RuleConfig;
  const keywords = config.keywords || [];
  const lowerContent = content.toLowerCase();

  const foundKeywords: string[] = [];
  let firstMatch: { keyword: string; position: number } | null = null;

  for (const keyword of keywords) {
    const position = lowerContent.indexOf(keyword.toLowerCase());
    if (position !== -1) {
      foundKeywords.push(keyword);
      if (!firstMatch) {
        firstMatch = { keyword, position };
      }
    }
  }

  if (config.block_if_found && foundKeywords.length > 0) {
    return {
      ...baseResult,
      status: 'fail',
      details: `Blocked keywords found: ${foundKeywords.join(', ')}`,
      matchedContent: foundKeywords.join(', '),
      positionStart: firstMatch?.position,
      positionEnd: firstMatch ? firstMatch.position + firstMatch.keyword.length : undefined,
    };
  }

  if (config.require_all && foundKeywords.length < keywords.length) {
    const missing = keywords.filter(k => !foundKeywords.includes(k));
    return {
      ...baseResult,
      status: 'fail',
      details: `Required keywords missing: ${missing.join(', ')}`,
    };
  }

  if (config.require_any && foundKeywords.length === 0 && keywords.length > 0) {
    return {
      ...baseResult,
      status: 'fail',
      details: `At least one of these keywords required: ${keywords.join(', ')}`,
    };
  }

  return baseResult;
}

/**
 * Regex-based rule checking
 */
function checkRegexRule(rule: ComplianceRule, content: string, baseResult: CheckResult): CheckResult {
  const config = rule.rule_config as RuleConfig;
  const patterns = config.patterns || [];

  const matches: { pattern: string; match: string; position: number }[] = [];

  for (const pattern of patterns) {
    try {
      const regex = new RegExp(pattern, 'gi');
      let match;
      while ((match = regex.exec(content)) !== null) {
        matches.push({
          pattern,
          match: match[0],
          position: match.index,
        });
      }
    } catch {
      // Invalid regex, skip
    }
  }

  if (matches.length > 0) {
    const firstMatch = matches[0];
    return {
      ...baseResult,
      status: rule.severity === 'block' ? 'fail' : 'warning',
      details: `Pattern matches found: ${matches.length}`,
      matchedContent: matches.map(m => m.match).slice(0, 5).join(', '),
      positionStart: firstMatch?.position,
      positionEnd: firstMatch ? firstMatch.position + firstMatch.match.length : undefined,
    };
  }

  return baseResult;
}

/**
 * Length-based rule checking
 */
function checkLengthRule(rule: ComplianceRule, content: string, baseResult: CheckResult): CheckResult {
  const config = rule.rule_config as RuleConfig;
  const length = content.length;

  if (config.min_length && length < config.min_length) {
    return {
      ...baseResult,
      status: 'fail',
      details: `Content too short. Minimum: ${config.min_length}, Actual: ${length}`,
    };
  }

  if (config.max_length && length > config.max_length) {
    return {
      ...baseResult,
      status: rule.severity === 'block' ? 'fail' : 'warning',
      details: `Content too long. Maximum: ${config.max_length}, Actual: ${length}`,
    };
  }

  return baseResult;
}

/**
 * Required fields rule checking
 */
function checkRequiredRule(rule: ComplianceRule, content: string, baseResult: CheckResult): CheckResult {
  const config = rule.rule_config as RuleConfig;
  const requiredFields = config.required_fields || [];

  if (requiredFields.length === 0) {
    return baseResult;
  }

  const missingFields: string[] = [];
  const lowerContent = content.toLowerCase();

  for (const field of requiredFields) {
    if (!lowerContent.includes(field.toLowerCase())) {
      missingFields.push(field);
    }
  }

  if (missingFields.length > 0) {
    return {
      ...baseResult,
      status: 'fail',
      details: `Required fields missing: ${missingFields.join(', ')}`,
    };
  }

  return baseResult;
}

/**
 * AI-based rule checking
 */
async function checkAIRule(rule: ComplianceRule, content: string, baseResult: CheckResult): Promise<CheckResult> {
  const config = rule.rule_config as RuleConfig;

  if (!process.env.ANTHROPIC_API_KEY) {
    return { ...baseResult, status: 'skipped', details: 'AI API key not configured (set ANTHROPIC_API_KEY)' };
  }

  // Only honour a tenant-configured model if it is a Claude model; otherwise fall
  // back to the central fast tier (legacy configs may still hold an OpenAI id).
  const model =
    config.ai_model && config.ai_model.startsWith('claude') ? config.ai_model : modelFast();

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        max_tokens: 300,
        temperature: 0.1,
        system:
          'You are a compliance checker. Analyze the content and decide if it passes the ' +
          'compliance check. Respond with ONLY a JSON object (no markdown, no prose): ' +
          '{ "pass": boolean, "reason": string, "confidence": number (0-1) }',
        messages: [
          {
            role: 'user',
            content: `Compliance check: ${config.ai_prompt || rule.description}\n\nContent to check:\n${content.substring(0, 5000)}`,
          },
        ],
      }),
    });

    if (!response.ok) {
      throw new Error(`AI API error: ${response.status}`);
    }

    const data = await response.json();
    const aiResponse: string | undefined = data.content?.[0]?.text;

    if (aiResponse) {
      // Tolerate a ```json fenced reply.
      const jsonText = aiResponse
        .trim()
        .replace(/^```(?:json)?/i, '')
        .replace(/```$/, '')
        .trim();
      const parsed = JSON.parse(jsonText);
      const threshold = config.threshold || 0.7;

      if (!parsed.pass && parsed.confidence >= threshold) {
        return {
          ...baseResult,
          status: 'fail',
          details: parsed.reason,
        };
      }
    }

    return baseResult;
  } catch (error: any) {
    return { ...baseResult, status: 'skipped', details: `AI check error: ${error.message}` };
  }
}

/**
 * Get compliance summary for an entity
 */
export async function getComplianceSummary(
  tenantId: string,
  entityType: string,
  entityId: number
): Promise<ComplianceCheckOutput | null> {
  const client = await platformPool.connect();
  
  try {
    const result = await client.query(
      `SELECT 
         COUNT(*) as total_checks,
         COUNT(*) FILTER (WHERE status = 'pass') as passed,
         COUNT(*) FILTER (WHERE status = 'fail') as failed,
         COUNT(*) FILTER (WHERE status = 'warning') as warnings
       FROM compliance_check_results
       WHERE tenant_id = $1 AND entity_type = $2 AND entity_id = $3`,
      [tenantId, entityType, entityId]
    );

    if (result.rows.length === 0) {
      return null;
    }

    const stats = result.rows[0];
    const totalChecks = Number.parseInt(stats.total_checks);
    const passed = Number.parseInt(stats.passed);
    const failed = Number.parseInt(stats.failed);
    const warnings = Number.parseInt(stats.warnings);

    // Check for blocking issues
    const blockingResult = await client.query(
      `SELECT COUNT(*) as blocked
       FROM compliance_check_results ccr
       INNER JOIN compliance_rules cr ON ccr.rule_id = cr.id
       LEFT JOIN compliance_overrides co ON ccr.id = co.check_result_id
       WHERE ccr.tenant_id = $1 AND ccr.entity_type = $2 AND ccr.entity_id = $3
       AND ccr.status = 'fail' AND cr.severity = 'block' AND co.id IS NULL`,
      [tenantId, entityType, entityId]
    );

    const blocked = Number.parseInt(blockingResult.rows[0].blocked);
    const score = totalChecks > 0 ? Math.round((passed / totalChecks) * 100) : 100;

    return {
      entityType,
      entityId,
      totalChecks,
      passed,
      failed,
      warnings,
      blocked,
      score,
      canSubmit: blocked === 0,
      results: [],
    };
  } finally {
    client.release();
  }
}

/**
 * Import rules from a compliance template
 */
export async function importComplianceTemplate(
  tenantId: string,
  templateId: number,
  userId: string
): Promise<{ imported: number; errors: string[] }> {
  const client = await platformPool.connect();
  
  try {
    // Get template
    const templateResult = await client.query(
      `SELECT * FROM compliance_templates WHERE id = $1`,
      [templateId]
    );

    if (templateResult.rows.length === 0) {
      return { imported: 0, errors: ['Template not found'] };
    }

    const template = templateResult.rows[0];
    const rules = template.rules || [];
    const errors: string[] = [];
    let imported = 0;

    for (const rule of rules) {
      try {
        await client.query(
          `INSERT INTO compliance_rules 
           (tenant_id, name, description, rule_type, rule_config, severity, category, active, created_by)
           VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE, $8)`,
          [
            tenantId,
            rule.name,
            rule.description,
            rule.type,
            JSON.stringify(rule.config),
            rule.severity,
            template.framework,
            userId,
          ]
        );
        imported++;
      } catch (error: any) {
        errors.push(`Failed to import rule "${rule.name}": ${error.message}`);
      }
    }

    return { imported, errors };
  } finally {
    client.release();
  }
}
