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
