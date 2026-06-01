// rehype plugin: split <code> text inside <pre> into numbered lines
import { Element, Text } from 'hast';
import type { Root } from 'hast';

export function rehypeCodeLines() {
  return (tree: Root) => {
    visit(tree, 'element', (node: Element) => {
      if (node.tagName !== 'pre') return;
      const code = node.children[0] as Element | undefined;
      if (!code || code.tagName !== 'code') return;

      const textNode = code.children[0];
      if (!textNode || textNode.type !== 'text') return;

      const lines = (textNode as Text).value.split('\n');
      const lang = (Array.isArray(code.properties?.className)
        ? code.properties.className.join(' ')
        : '') || '';

      // Build line-by-line structure
      const lineElements = lines.map((line, i) => ({
        type: 'element' as const,
        tagName: 'span',
        properties: { className: ['code-line'] },
        children: [
          {
            type: 'element' as const,
            tagName: 'span',
            properties: { className: ['line-nr'] },
            children: [],
          },
          {
            type: 'element' as const,
            tagName: 'span',
            properties: { className: ['line-content'] },
            children: [{ type: 'text' as const, value: line }],
          },
        ],
      }));

      code.properties = { className: lang };
      code.children = lineElements;
    });
  };
}

// Minimal hast visitor — avoids pulling in unist-util-visit
function visit(node: any, type: string, fn: (n: any) => void) {
  if (!node) return;
  if (node.type === type) fn(node);
  if (node.children) {
    for (const child of node.children) {
      visit(child, type, fn);
    }
  }
}
