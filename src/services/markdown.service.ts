// src/services/markdown.service.ts

import { marked } from 'marked';
import { markedHighlight } from 'marked-highlight';
import hljs from 'highlight.js';
import katex from 'katex';
import { KATEX_CSS } from './katex-css';

export { KATEX_CSS };
marked.use(markedHighlight({
  langPrefix: 'hljs language-',
  highlight(code: string, lang: string) {
    if (lang && hljs.getLanguage(lang)) {
      return hljs.highlight(code, { language: lang }).value;
    }
    return code;
  },
}));

marked.setOptions({ gfm: true, breaks: false });

// Custom extensions: ==highlight==, ^superscript^, ~subscript~
const highlightExt: any = {
  name: 'highlight', level: 'inline',
  start(src: string) { return src.match(/==/)?.index; },
  tokenizer(src: string) {
    const m = /^==([^=]+)==/.exec(src);
    if (m) return { type: 'highlight', raw: m[0], text: m[1].trim() };
  },
  renderer(t: any) { return `<mark>${t.text}</mark>`; },
};
const superExt: any = {
  name: 'superscript', level: 'inline',
  start(src: string) { return src.match(/\^/)?.index; },
  tokenizer(src: string) {
    const m = /^\^([^^]+)\^/.exec(src);
    if (m) return { type: 'superscript', raw: m[0], text: m[1].trim() };
  },
  renderer(t: any) { return `<sup>${t.text}</sup>`; },
};
const subExt: any = {
  name: 'subscript', level: 'inline',
  start(src: string) { return src.match(/~/)?.index; },
  tokenizer(src: string) {
    const m = /^~([^~]+)~/.exec(src);
    if (m) return { type: 'subscript', raw: m[0], text: m[1].trim() };
  },
  renderer(t: any) { return `<sub>${t.text}</sub>`; },
};
marked.use({ extensions: [highlightExt, superExt, subExt] });

// Task list item renderer — add class so CSS can hide native bullet
marked.use({
  renderer: {
    listitem(token: any) {
      const raw = token.raw || '';
      if (raw.includes('☐') || raw.includes('☑')) {
        const body = this.parser ? this.parser.parse(token.tokens) : marked.parseInline(token.text || '') as string;
        return `<li class="task-item">${body}</li>\n`;
      }
      return false;
    }
  }
});

// Built-in emoji mapping (~60 common ones)
const EMOJI: Record<string, string> = {
  smile: '😄', laugh: '😆', joy: '😂', rofl: '🤣', wink: '😉', grin: '😁',
  heart: '❤️', love: '😍', kiss: '😘', cool: '😎', cry: '😢', sob: '😭',
  angry: '😠', rage: '🤬', think: '🤔', shrug: '🤷', clap: '👏', pray: '🙏',
  ok: '👌', thumbsup: '👍', thumbsdown: '👎', fist: '✊', wave: '👋',
  fire: '🔥', star: '⭐', zap: '⚡', rocket: '🚀', tada: '🎉',
  check: '✅', x: '❌', warn: '⚠️', question: '❓', bulb: '💡',
  book: '📖', pencil: '✏️', lock: '🔒', key: '🔑', link: '🔗',
  sun: '☀️', moon: '🌙', cloud: '☁️', rain: '🌧️', snow: '❄️',
  coffee: '☕', beer: '🍺', pizza: '🍕', cake: '🎂',
  cat: '🐱', dog: '🐶', bird: '🐦', fish: '🐟',
  car: '🚗', plane: '✈️', ship: '🚢', house: '🏠',
  phone: '📱', email: '📧', clock: '🕐', money: '💵',
  plus1: '👍', minus1: '👎', '100': '💯',
};

// Footnote pre-processing: match refs ↔ defs by label, sequential numbering
const footnotePairs: Array<{ def: string; num: number }> = [];
const footnoteReplacements: Array<{ placeholder: string; num: number }> = [];
const PLACEHOLDER_PREFIX = 'FNP_';

function stashFootnotes(md: string): string {
  footnotePairs.length = 0;
  footnoteReplacements.length = 0;

  // Step 1: Extract definitions [^label]: content → map[label] = content
  const defMap = new Map<string, string>();
  let result = md.replace(/^\[(\^[^\]]+)\]:\s*([\s\S]*?)(?=\n\[(\^[^\]]+)\]:|\n\n|$)/gm, (_, label, content) => {
    defMap.set(label, content.trim());
    return '';
  });

  // Step 2: Replace references [^label] — only if definition exists
  let num = 0;
  result = result.replace(/\[(\^[^\]]+)\]/g, (_, label) => {
    const def = defMap.get(label);
    if (!def) return _; // no definition → leave as raw text
    num++;
    const placeholder = `${PLACEHOLDER_PREFIX}${num - 1}`;
    footnotePairs.push({ def, num });
    footnoteReplacements.push({ placeholder, num });
    return placeholder;
  });

  return result;
}

function restoreFootnotes(html: string): string {
  if (footnoteReplacements.length === 0) return html;

  // Replace placeholders with superscript links
  let refs = html;
  footnoteReplacements.forEach(({ placeholder, num }) => {
    refs = refs.replace(
      placeholder,
      `<sup id="fnref-${num}"><a href="javascript:void(0)" onclick="var e=document.getElementById('fn-${num}');if(e)e.scrollIntoView({behavior:'smooth',block:'center'})">[${num}]</a></sup>`
    );
  });

  // Build footnote section — only for paired defs
  let footnotes = '<hr><section class="footnotes"><ol>';
  footnotePairs.forEach(({ def, num }) => {
    footnotes += `<li id="fn-${num}"><p>${def} <a href="javascript:void(0)" onclick="var e=document.getElementById('fnref-${num}');if(e)e.scrollIntoView({behavior:'smooth',block:'center'})">↩</a></p></li>`;
  });
  footnotes += '</ol></section>';

  return refs + footnotes;
}

// Note stash: ==text=={note1}{note2}... → placeholder (before highlight extension processes ==)
// Per-note metadata: {c: content, s?: selectedText} — s is the fragment user selected, not stored in markdown
interface NoteEntry { c: string; s?: string; }
const noteStash: Array<{ text: string; notes: NoteEntry[] }> = [];
const NOTE_PREFIX = 'NTE_';

function stashNotes(md: string): string {
  noteStash.length = 0;
  let idx = 0;
  return md.replace(/==([\s\S]+?)==((?:\{[^}]*\})+)/g, (_, text, notesBlock) => {
    const ph = NOTE_PREFIX + idx++;
    const notes: NoteEntry[] = (notesBlock.match(/\{([^}]*)\}/g) as string[]).map(n => { const raw = n.slice(1, -1); const sep = raw.indexOf('::'); if (sep === -1) return { c: raw.trim() }; return { c: raw.substring(0, sep).trim(), s: raw.substring(sep + 2).trim() }; }).filter(x => x.c);
    noteStash.push({ text: text.trim(), notes });
    return ph;
  });
}

/** Render note text through secondary pipeline (KaTeX → emoji → marked, no notes/footnotes) */
function renderNoteText(text: string): string {
  const lines = text.split(/\n/);
  return lines.map(line => {
    if (!line.trim()) return '';
    let content = line.trim();
    // Convert list markers to inline bullets for visual structure
    const ulMatch = content.match(/^[\-\*\+]\s+/);
    const olMatch = content.match(/^\d+[.)]\s+/);
    const taskMatch = content.match(/^[\-\*\+]\s+\[([ x])\]\s+/);
    if (taskMatch) {
      content = (taskMatch[1] === 'x' ? '☑ ' : '☐ ') + content.substring(taskMatch[0].length);
    } else if (ulMatch) {
      content = '• ' + content.substring(ulMatch[0].length);
    } else if (olMatch) {
      // Keep original numbered prefix as-is
      content = olMatch[0].trimEnd() + ' ' + content.substring(olMatch[0].length).trimStart();
    }
    const withKatex = stashKatex(content);
    const withEmoji = withKatex.replace(/:([\w+-]+):/g, (_, name) => EMOJI[name.toLowerCase()] || _);
    const parsed = marked.parseInline(withEmoji) as string;
    return restoreKatex(parsed);
  }).join('<br>');
}

function restoreNotes(html: string): string {
  let result = html;
  noteStash.forEach(({ text, notes }, i) => {
    const rendered = renderNoteText(text);
    const escapedText = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    // Serialize notes with content + selected text
    const notesData = notes.map(n => ({ c: n.c, s: n.s || '' }));
    const notesJson = JSON.stringify(notesData).replace(/"/g, '&quot;');
    const marker = notes.length > 1 ? `✎${notes.length}` : '✎';
    result = result.replace(
      NOTE_PREFIX + i,
      `<mark class="note-highlight">${rendered} <sup class="note-marker" data-notes="${notesJson}" data-text="${escapedText}"><a href="javascript:void(0)">${marker}</a></sup></mark>`
    );
  });
  return result;
}

// KaTeX stash: HTML → placeholder before marked, restore after (avoids ^/~ in katex HTML triggering extensions)
const katexStash: string[] = [];
const KATEX_PREFIX = 'KTXP_';

/** Convert LaTeX math to placeholders, storing rendered HTML in katexStash */
function stashKatex(md: string): string {
  katexStash.length = 0;
  let idx = 0;

  // Step 1: Display math $$...$$ (multiline, block-level)
  let result = md.replace(/\$\$([\s\S]*?)\$\$/g, (_, latex) => {
    try {
      const html = katex.renderToString(latex.trim(), { displayMode: true, throwOnError: false, strict: false });
      const ph = KATEX_PREFIX + idx++;
      katexStash.push(html);
      return ph;
    } catch { return _; }
  });

  // Step 2: Inline math $...$ — reluctant match avoids $5.00 spanning to unrelated $
  result = result.replace(/(?<!\$)\$(?!\$)([^$\s](?:[^$\n]*?[^$\s])?)\$(?!\$)/g, (_, latex) => {
    try {
      const html = katex.renderToString(latex.trim(), { displayMode: false, throwOnError: false, strict: false });
      const ph = KATEX_PREFIX + idx++;
      katexStash.push(html);
      return ph;
    } catch { return _; }
  });

  return result;
}

function restoreKatex(html: string): string {
  let result = html;
  katexStash.forEach((katexHtml, i) => {
    result = result.replace(KATEX_PREFIX + i, katexHtml);
  });
  return result;
}

/** Convert markdown string to HTML body (no wrapper) */
export function markdownToHTML(md: string): string {
  // Notes → placeholders (before highlight extension processes ==)
  const withNotes = stashNotes(md);
  // KaTeX → placeholders (before footnotes, so math in footnote defs is stashed)
  const withKatex = stashKatex(withNotes);
  // Footnote pre-processing (before superscript to avoid ^ conflict)
  const fnStashed = stashFootnotes(withKatex);
  // Emoji pre-processing
  const withEmoji = fnStashed.replace(/:([\w+-]+):/g, (_, name) => EMOJI[name.toLowerCase()] || _);
  // Task list checkboxes → ☐/☑ before marked (consistent with note rendering)
  const withTasks = withEmoji.replace(/^(\s*)[\-\*\+]\s+\[([ xX])\]\s+/gm, (_, indent, check) => {
    return indent + '- ' + (check.toLowerCase() === 'x' ? '☑ ' : '☐ ');
  });
  // Markdown → HTML (superscript/subscript/highlight extensions apply)
  const parsed = marked.parse(withTasks) as string;
  // Restore footnotes (may contain KaTeX placeholders in def text)
  const withFootnotes = restoreFootnotes(parsed);
  // Restore KaTeX HTML (after footnotes so math in footnote defs renders)
  const withKatexRestored = restoreKatex(withFootnotes);
  // Restore notes last (after all other processing)
  const withNotesRestored = restoreNotes(withKatexRestored);
  // Split into pages by <!-- page --> marker
  return wrapPages(withNotesRestored);
}

/** Split HTML by <!-- page --> comments and wrap each segment in a page container */
function wrapPages(html: string): string {
  const parts = html.split(/<!--\s*page\s*-->/);
  if (parts.length <= 1) return html;
  return parts.map((p, i) =>
    `<div class="page-section" data-page="${i}" style="display:${i === 0 ? 'block' : 'none'}">${p}</div>`
  ).join('<hr class="page-break" style="display:none">');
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
  try {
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
  } catch {
    return [];
  }
}
