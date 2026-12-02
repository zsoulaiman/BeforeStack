/**
 * Minimal HTML -> Markdown converter for clipboard paste.
 *
 * When users copy formatted content (tables, lists, bold text) from Word,
 * Google Docs, web pages or PDFs, the plain-text clipboard flattens the
 * structure. This converts the HTML clipboard flavor into Markdown so the
 * structure survives in the chat input and renders correctly after submit.
 */

function escapeCell(text: string): string {
  return text.replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
}

function nodeToMarkdown(node: Node, listDepth = 0): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return (node.textContent || '').replace(/\s+/g, ' ');
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return '';

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();
  const children = () =>
    Array.from(el.childNodes)
      .map((child) => nodeToMarkdown(child, listDepth))
      .join('');

  switch (tag) {
    case 'br':
      return '\n';
    case 'p':
    case 'div':
    case 'section':
    case 'article': {
      const inner = children().trim();
      return inner ? `${inner}\n\n` : '';
    }
    case 'h1': return `# ${children().trim()}\n\n`;
    case 'h2': return `## ${children().trim()}\n\n`;
    case 'h3': return `### ${children().trim()}\n\n`;
    case 'h4': return `#### ${children().trim()}\n\n`;
    case 'h5': return `##### ${children().trim()}\n\n`;
    case 'h6': return `###### ${children().trim()}\n\n`;
    case 'strong':
    case 'b': {
      const inner = children().trim();
      return inner ? `**${inner}**` : '';
    }
    case 'em':
    case 'i': {
      const inner = children().trim();
      return inner ? `*${inner}*` : '';
    }
    case 'code': {
      const inner = (el.textContent || '').trim();
      return inner ? `\`${inner}\`` : '';
    }
    case 'pre': {
      const inner = (el.textContent || '').replace(/\n$/, '');
      return inner ? `\n\`\`\`\n${inner}\n\`\`\`\n\n` : '';
    }
    case 'a': {
      const href = el.getAttribute('href');
      const inner = children().trim();
      if (!inner) return '';
      return href && !href.startsWith('javascript:') ? `[${inner}](${href})` : inner;
    }
    case 'ul':
    case 'ol': {
      const isOrdered = tag === 'ol';
      const items = Array.from(el.children)
        .filter((c) => c.tagName.toLowerCase() === 'li')
        .map((li, i) => {
          const inner = Array.from(li.childNodes)
            .map((child) => nodeToMarkdown(child, listDepth + 1))
            .join('')
            .trim();
          const indent = '  '.repeat(listDepth);
          const bullet = isOrdered ? `${i + 1}.` : '-';
          return `${indent}${bullet} ${inner}`;
        })
        .join('\n');
      return items ? `${items}\n\n` : '';
    }
    case 'table': {
      const rows = Array.from(el.querySelectorAll(':scope > thead > tr, :scope > tbody > tr, :scope > tr'));
      if (rows.length === 0) return '';
      const matrix = rows.map((tr) =>
        Array.from(tr.querySelectorAll('th, td')).map((cell) => escapeCell(cell.textContent || ''))
      );
      const width = Math.max(...matrix.map((r) => r.length));
      if (!isFinite(width) || width === 0) return '';
      const pad = (r: string[]) => [...r, ...Array(Math.max(0, width - r.length)).fill('')];
      const [header, ...body] = matrix.map(pad);
      const lines = [
        `| ${(header ?? []).join(' | ')} |`,
        `| ${Array(width).fill('---').join(' | ')} |`,
        ...body.map((r) => `| ${r.join(' | ')} |`),
      ];
      return `\n${lines.join('\n')}\n\n`;
    }
    case 'tr':
    case 'td':
    case 'th':
    case 'thead':
    case 'tbody':
      // Handled by the table case; bare fragments fall back to text
      return children();
    case 'style':
    case 'script':
    case 'meta':
    case 'head':
      return '';
    default:
      return children();
  }
}

/** Convert an HTML string (clipboard flavor) to Markdown. */
export function htmlToMarkdown(html: string): string {
  if (typeof window === 'undefined' || !html) return '';
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const markdown = nodeToMarkdown(doc.body)
    .replace(/\u00a0/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return markdown;
}

/**
 * Returns true when the HTML clipboard flavor carries structure worth
 * converting (tables, lists, headings, bold) rather than a plain span.
 */
export function htmlHasRichStructure(html: string): boolean {
  return /<(table|ul|ol|h[1-6]|pre)\b/i.test(html || '');
}
