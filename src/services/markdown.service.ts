// src/services/markdown.service.ts

import { marked } from 'marked';
import { markedHighlight } from 'marked-highlight';
import hljs from 'highlight.js';
import katex from 'katex';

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
  gfm: true,
  breaks: false,
});

/** Pre-process math before markdown parsing */
function renderMath(md: string): string {
  // Display math $$...$$
  let result = md.replace(/\$\$([\s\S]*?)\$\$/g, (_, formula) => {
    try { return katex.renderToString(formula.trim(), { displayMode: true, throwOnError: false }); }
    catch { return _; }
  });
  // Inline math $...$ (not $$, not inside code blocks)
  result = result.replace(/(?<!\$)\$(?!\$)([^\$\n]+?)\$(?!\$)/g, (_, formula) => {
    try { return katex.renderToString(formula.trim(), { displayMode: false, throwOnError: false }); }
    catch { return _; }
  });
  return result;
}

/** Convert markdown string to HTML body (no wrapper) */
export function markdownToHTML(md: string): string {
  const withMath = renderMath(md);
  return marked.parse(withMath) as string;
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
