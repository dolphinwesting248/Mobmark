// src/services/markdown.service.ts

import { marked } from 'marked';
import { markedHighlight } from 'marked-highlight';
import hljs from 'highlight.js';

// Configure marked with GFM + syntax highlighting
marked.use(markedHighlight({
  langPrefix: 'hljs language-',
  highlight(code: string, lang: string) {
    if (lang && hljs.getLanguage(lang)) {
      return hljs.highlight(code, { language: lang }).value;
    }
    return code;
  },
}));

marked.setOptions({
  gfm: true,       // tables, strikethrough, tasklists, autolinks
  breaks: false,    // no <br> on single newline
});

/** Convert markdown string to HTML body (no wrapper) */
export function markdownToHTML(md: string): string {
  return marked.parse(md) as string;
}

/** Strip inline markdown tokens (*, _, ~, `, #, [, ], (, )) and return
 *  { stripped: plain text, map: strippedIndex → rawIndex } */
export function stripMarkdown(raw: string): { stripped: string; map: number[] } {
  const chars: string[] = [];
  const map: number[] = [];
  // Remove tokens that don't appear in rendered text
  const skipRe = /^(\*\*|__|~~|[*_~`#[\]()])/;
  for (let i = 0; i < raw.length;) {
    const m = raw.slice(i).match(skipRe);
    if (m) {
      i += m[1].length;
    } else {
      chars.push(raw[i]);
      map.push(i);
      i++;
    }
  }
  return { stripped: chars.join(''), map };
}

/** Find the best raw position for selected text, using context for disambiguation */
export function findRawPosition(
  raw: string,
  selection: string,
  contextBefore: string,
  contextAfter: string,
): number {
  const { stripped, map } = stripMarkdown(raw);
  const sel = selection.toLowerCase();
  const ctx = (contextBefore + selection + contextAfter).toLowerCase();

  // Build list of all matches in stripped
  const matches: number[] = [];
  let idx = 0;
  while ((idx = stripped.slice(idx).toLowerCase().indexOf(sel)) !== -1) {
    matches.push(idx);
    idx += sel.length || 1;
  }
  if (matches.length === 0) return -1;
  if (matches.length === 1) return map[matches[0]] ?? -1;

  // Try context window: check if selection ± context is unique
  for (const m of matches) {
    const start = Math.max(0, m - contextBefore.length);
    const end = Math.min(stripped.length, m + sel.length + contextAfter.length);
    const window = stripped.slice(start, end).toLowerCase();
    // Check if this window matches ctx
    if (window.includes(ctx.slice(0, 40))) {
      return map[m] ?? -1;
    }
  }

  // Fallback: first match (closest to top)
  return map[matches[0]] ?? -1;
}

export interface HeadingItem {
  level: number;
  text: string;
  id: string;
}

/** Recursively extract plain text from a marked token and its children */
function tokenText(token: any): string {
  if (token.type === 'text') return token.text ?? '';
  if (token.type === 'codespan') return token.text ?? '';
  if (token.type === 'link') return token.text ?? tokenTokens(token);
  if (token.type === 'image') return token.text ?? tokenTokens(token);
  if (token.tokens) return tokenTokens(token);
  return token.raw ?? '';
}

function tokenTokens(token: any): string {
  return token.tokens?.map((t: any) => tokenText(t)).join('') ?? '';
}

/** Extract headings from markdown for outline */
export function extractHeadings(md: string): HeadingItem[] {
  const tokens = marked.lexer(md);
  const headings: HeadingItem[] = [];
  for (const token of tokens) {
    if (token.type === 'heading') {
      const text = token.tokens
        ? token.tokens.map((t: any) => tokenText(t)).join('')
        : token.text ?? '';
      const id = text.toLowerCase().replace(/[^\w一-鿿\s-]/g, '').replace(/\s+/g, '-');
      headings.push({ level: token.depth, text, id });
    }
  }
  return headings;
}
