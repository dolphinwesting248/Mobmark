// src/services/markdown.service.ts

import { marked } from 'marked';
import { markedHighlight } from 'marked-highlight';
import hljs from 'highlight.js';
import markedFootnote from 'marked-footnote';

marked.use(markedHighlight({
  langPrefix: 'hljs language-',
  highlight(code: string, lang: string) {
    if (lang && hljs.getLanguage(lang)) {
      return hljs.highlight(code, { language: lang }).value;
    }
    return code;
  },
}));

marked.use(markedFootnote());
marked.setOptions({ gfm: true, breaks: false });

// Clean instance without footnote — used by extractHeadings
const headingLexer = new (marked as any).Marked({ gfm: true });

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

/** Convert markdown string to HTML body (no wrapper) */
export function markdownToHTML(md: string): string {
  // Emoji pre-processing: :smile: → 😄
  const withEmoji = md.replace(/:([\w+-]+):/g, (_, name) => EMOJI[name.toLowerCase()] || _);
  return marked.parse(withEmoji) as string;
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
    const tokens = headingLexer.lexer(md);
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
