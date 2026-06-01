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
  text: string;       // with markdown syntax, for edit mode matching
  plainText: string;  // without syntax, for preview mode textContent matching
  id: string;
}

/** Recursively collect text from tokens, preserving inline markdown syntax */
function getTokenText(tokens: any[]): string {
  return tokens.map((t: any) => {
    if (t.type === 'text') return t.text;
    if (t.type === 'strong') return '**' + getTokenText(t.tokens || []) + '**';
    if (t.type === 'em') return '*' + getTokenText(t.tokens || []) + '*';
    if (t.type === 'codespan') return '`' + t.text + '`';
    if (t.type === 'del') return '~~' + getTokenText(t.tokens || []) + '~~';
    if (t.type === 'link') return getTokenText(t.tokens || []);
    if (t.type === 'image') return t.text || '';
    if (t.type === 'html') return t.text || '';
    if (t.tokens) return getTokenText(t.tokens);
    return t.text || '';
  }).join('');
}

/** Extract headings from markdown for outline */
export function extractHeadings(md: string): HeadingItem[] {
  const tokens = marked.lexer(md);
  const headings: HeadingItem[] = [];
  for (const token of tokens) {
    if (token.type === 'heading') {
      const rawText = token.tokens
        ? getTokenText(token.tokens)
        : (token as any).text ?? '';
      // Plain text for id generation and preview matching (strip markdown syntax)
      const plainText = rawText.replace(/[*_~`]/g, '').trim();
      const id = plainText.toLowerCase().replace(/[^\w一-鿿\s-]/g, '').replace(/\s+/g, '-');
      headings.push({ level: token.depth, text: rawText, plainText, id });
    }
  }
  return headings;
}
