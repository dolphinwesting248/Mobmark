// src/services/markdown.service.ts

import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkRehype from 'remark-rehype';
import rehypeStringify from 'rehype-stringify';
import { rehypeCodeLines } from './rehype-code-lines';

/** Convert markdown string to HTML body (no wrapper) */
export async function markdownToHTML(md: string): Promise<string> {
  const result = await unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkRehype)
    .use(rehypeCodeLines)
    .use(rehypeStringify)
    .process(md);

  return String(result);
}
