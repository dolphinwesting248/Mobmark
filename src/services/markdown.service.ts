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

export interface HeadingItem {
  level: number;
  text: string;
  id: string;
  position: number; // char offset in raw markdown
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

  // Scan raw text for heading line positions
  const headingPositions: number[] = [];
  const lines = md.split('\n');
  let pos = 0;
  for (const line of lines) {
    if (/^#{1,6}\s/.test(line)) {
      headingPositions.push(pos);
    }
    pos += line.length + 1; // +1 for \n
  }

  let idx = 0;
  for (const token of tokens) {
    if (token.type === 'heading') {
      const text = token.tokens
        ? token.tokens.map((t: any) => tokenText(t)).join('')
        : token.text ?? '';
      const id = text.toLowerCase().replace(/[^\w一-鿿\s-]/g, '').replace(/\s+/g, '-');
      headings.push({
        level: token.depth,
        text,
        id,
        position: headingPositions[idx] ?? 0,
      });
      idx++;
    }
  }
  return headings;
}
