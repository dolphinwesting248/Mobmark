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

/** Pre-process math before markdown parsing — Hermes-compatible (no lookbehind) */
function renderMath(md: string): string {
  const PLACEHOLDER_D = ''; // display math placeholder
  const PLACEHOLDER_I = ''; // inline math placeholder

  // Step 1: Display math $$...$$ — wrap in div for block HTML recognition
  const displayBlocks: string[] = [];
  let result = md.replace(/\$\$([\s\S]*?)\$\$/g, (_, formula) => {
    try {
      displayBlocks.push('<div class="katex-block">' + katex.renderToString(formula.trim(), { displayMode: true, throwOnError: false }) + '</div>');
    } catch { displayBlocks.push(_); }
    return PLACEHOLDER_D + (displayBlocks.length - 1) + PLACEHOLDER_D;
  });

  // Step 2: Inline math $...$ — safe since all $$ are now placeholders
  const inlineBlocks: string[] = [];
  result = result.replace(/\$([^$\n]+?)\$/g, (_, formula) => {
    try {
      inlineBlocks.push(katex.renderToString(formula.trim(), { displayMode: false, throwOnError: false }));
    } catch { inlineBlocks.push(_); }
    return PLACEHOLDER_I + (inlineBlocks.length - 1) + PLACEHOLDER_I;
  });

  // Step 3: Restore placeholders — use regex on the placeholder characters
  const dRe = new RegExp(PLACEHOLDER_D + '(\\d+)' + PLACEHOLDER_D, 'g');
  const iRe = new RegExp(PLACEHOLDER_I + '(\\d+)' + PLACEHOLDER_I, 'g');
  result = result.replace(dRe, (_, i) => displayBlocks[+i]);
  result = result.replace(iRe, (_, i) => inlineBlocks[+i]);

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
