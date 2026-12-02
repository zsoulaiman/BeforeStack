// Registers a lightweight HCL / Terraform language for Monaco: syntax
// highlighting, comment + bracket config, and a dark IDE theme. Monaco has no
// built-in HCL grammar, so we provide a compact Monarch tokenizer.

import type { Monaco } from '@monaco-editor/react';

let registered = false;

export function registerHcl(monaco: Monaco): void {
  if (registered) return;
  registered = true;

  monaco.languages.register({ id: 'hcl' });

  monaco.languages.setMonarchTokensProvider('hcl', {
    defaultToken: '',
    tokenPostfix: '.hcl',
    keywords: ['true', 'false', 'null', 'for', 'in', 'if', 'else', 'endfor', 'endif'],
    blockTypes: ['resource', 'variable', 'output', 'provider', 'module', 'data', 'locals', 'terraform', 'backend', 'lifecycle', 'dynamic', 'required_providers'],
    tokenizer: {
      root: [
        [/#.*$/, 'comment'],
        [/\/\/.*$/, 'comment'],
        [/\/\*/, 'comment', '@comment'],
        // block type keywords (resource, variable, ...)
        [/\b(resource|variable|output|provider|module|data|locals|terraform|backend|lifecycle|dynamic)\b/, 'keyword'],
        // attribute name before '='
        [/[a-zA-Z_]\w*(?=\s*=)/, 'type.identifier'],
        // function call name before '('
        [/[a-zA-Z_]\w*(?=\s*\()/, 'support.function'],
        [/\b(true|false|null)\b/, 'keyword.constant'],
        [/"/, 'string', '@string'],
        [/-?\b\d+(\.\d+)?\b/, 'number'],
        [/[{}()[\]]/, '@brackets'],
        [/[=:,.]/, 'operator'],
        [/[a-zA-Z_]\w*/, 'identifier'],
      ],
      comment: [
        [/[^/*]+/, 'comment'],
        [/\*\//, 'comment', '@pop'],
        [/[/*]/, 'comment'],
      ],
      string: [
        [/\$\{/, { token: 'delimiter.interp', next: '@interp' }],
        [/[^"\\$]+/, 'string'],
        [/\\./, 'string.escape'],
        [/"/, 'string', '@pop'],
      ],
      interp: [
        [/\}/, { token: 'delimiter.interp', next: '@pop' }],
        [/[a-zA-Z_][\w.]*/, 'variable'],
        [/[^}]/, 'variable'],
      ],
    },
  });

  monaco.languages.setLanguageConfiguration('hcl', {
    comments: { lineComment: '#', blockComment: ['/*', '*/'] },
    brackets: [
      ['{', '}'],
      ['[', ']'],
      ['(', ')'],
    ],
    autoClosingPairs: [
      { open: '{', close: '}' },
      { open: '[', close: ']' },
      { open: '(', close: ')' },
      { open: '"', close: '"' },
    ],
    surroundingPairs: [
      { open: '{', close: '}' },
      { open: '[', close: ']' },
      { open: '(', close: ')' },
      { open: '"', close: '"' },
    ],
  });

  monaco.editor.defineTheme('hcl-dark', {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: 'comment', foreground: '6b7280', fontStyle: 'italic' },
      { token: 'keyword', foreground: 'c084fc' },
      { token: 'keyword.constant', foreground: 'f472b6' },
      { token: 'type.identifier', foreground: '7dd3fc' },
      { token: 'support.function', foreground: 'fbbf24' },
      { token: 'string', foreground: '86efac' },
      { token: 'string.escape', foreground: '34d399' },
      { token: 'number', foreground: 'fdba74' },
      { token: 'variable', foreground: 'fca5a5' },
      { token: 'operator', foreground: '94a3b8' },
    ],
    colors: {
      'editor.background': '#1e1e1e',
      'editorLineNumber.foreground': '#52525b',
      'editorLineNumber.activeForeground': '#a1a1aa',
      'editor.lineHighlightBackground': '#2d2d30',
      'editorGutter.background': '#1e1e1e',
    },
  });
}

/** Map a generated filename to a Monaco language id. */
export function languageForFile(name: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith('.md')) return 'markdown';
  if (lower.endsWith('.yml') || lower.endsWith('.yaml')) return 'yaml';
  if (lower.endsWith('.go')) return 'go';
  if (
    lower.endsWith('.tf') ||
    lower.endsWith('.tofu') ||
    lower.endsWith('.hcl') ||
    lower.includes('.tfvars')
  )
    return 'hcl';
  return 'plaintext';
}
