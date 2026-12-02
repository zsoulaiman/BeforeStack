// Small, dependency-free HCL formatting helpers used by the generator.

/** Indent every non-empty line of `s` by `n` spaces. */
export function indent(s: string, n = 2): string {
  const pad = ' '.repeat(n);
  return s
    .split('\n')
    .map((l) => (l.length ? pad + l : l))
    .join('\n');
}

/** Render one or more `# ...` comment lines. */
export function comment(lines: string | string[]): string {
  const arr = Array.isArray(lines) ? lines : [lines];
  return arr.map((l) => `# ${l}`).join('\n');
}

/** Double-quote and escape a value for use as an HCL string literal. */
export function q(s: string): string {
  return `"${String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

/**
 * Convert an arbitrary string into a Terraform-safe identifier:
 * lowercase, only [a-z0-9_], collapsed underscores, never leading with a digit.
 */
export function tfIdent(raw: string): string {
  let s = (raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!s) s = 'res';
  if (/^[0-9]/.test(s)) s = `r_${s}`;
  return s;
}

/** Dash-cased fragment for resource `name = "..."` values (GCP-friendly). */
export function dashName(raw: string): string {
  return tfIdent(raw).replace(/_/g, '-');
}

/** Standard label block referencing locals.common_labels, indented for a block body. */
export const LABELS_LINE = 'labels = local.common_labels';

/** Join non-empty HCL fragments with a blank line between them. */
export function joinBlocks(blocks: Array<string | null | undefined>): string {
  return blocks.filter((b) => b && b.trim().length > 0).join('\n\n');
}
