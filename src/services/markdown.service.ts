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
}

/** Extract headings from markdown for outline */
export function extractHeadings(md: string): HeadingItem[] {
  const tokens = marked.lexer(md);
  const headings: HeadingItem[] = [];
  for (const token of tokens) {
    if (token.type === 'heading') {
      const text = token.tokens
        ?.filter((t: any) => t.type === 'text')
        .map((t: any) => t.text)
        .join(' ') ?? token.text ?? '';
      // Same id algorithm marked uses
      const id = text.toLowerCase().replace(/[^\w一-鿿\s-]/g, '').replace(/\s+/g, '-');
      headings.push({ level: token.depth, text, id });
    }
  }
  return headings;
}
