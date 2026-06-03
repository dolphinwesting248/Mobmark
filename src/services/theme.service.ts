// src/services/theme.service.ts

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Theme, ThemeVariables, REQUIRED_CSS_VARS } from '../types';
import { KATEX_CSS } from './markdown.service';

const THEMES_KEY = 'mobmark_themes';
const ACTIVE_THEME_KEY = 'mobmark_active_theme';

/** Extract :root CSS variable block into key-value map */
export function parseCSSVariables(css: string): Record<string, string> {
  const rootMatch = css.match(/:root\s*\{([^}]*)\}/s);
  if (!rootMatch) return {};

  const vars: Record<string, string> = {};
  const body = rootMatch[1];
  const regex = /(--[\w-]+)\s*:\s*([^;]+);/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(body)) !== null) {
    vars[match[1].trim()] = match[2].trim();
  }

  return vars;
}

/** Validate CSS has all required :root variables */
export function validateCSS(css: string): { valid: boolean; missingVars: string[] } {
  const vars = parseCSSVariables(css);
  const missingVars = REQUIRED_CSS_VARS.filter((v) => !vars[v]);
  return { valid: missingVars.length === 0, missingVars };
}

/** Base styles appended to every imported theme for mobile compatibility */
const FORCED_CSS = `
/* Base font size — theme can override */
html{font-size:12px}
/* Mobile base — code blocks */
pre{display:block;overflow-x:auto;white-space:pre-wrap!important;word-break:break-word!important;overflow-wrap:break-word!important;background-color:var(--code-bg-color,#f5f5f5);color:var(--code-text-color,#333);border:1px solid var(--code-border-color,#ddd);border-radius:6px;padding:12px 16px;}
pre code,pre tt{border:0!important;background:transparent!important;padding:0!important;border-radius:0!important;box-shadow:none!important;font-family:inherit!important;font-size:inherit!important;color:inherit!important;}
/* Syntax highlighting */
.hljs-keyword,.hljs-selector-tag,.hljs-literal,.cm-keyword,.cm-def,.cm-variable-2,.cm-atom,.cm-builtin{color:var(--code-keyword-color,#d73a49)!important}
.hljs-string,.hljs-regexp,.hljs-addition,.cm-string,.cm-string-2{color:var(--code-string-color,#032f62)!important}
.hljs-comment,.hljs-quote,.hljs-deletion,.cm-comment,.cm-meta{color:var(--code-muted-color,#6a737d)!important}
.hljs-number,.hljs-variable,.hljs-template-variable,.cm-number{color:var(--code-number-color,#005cc5)!important}
.hljs-built_in,.hljs-title.class_,.cm-tag,.cm-attribute,.cm-property,.cm-qualifier,.cm-link{color:var(--code-symbol-color,#6f42c1)!important}
.hljs-function .hljs-title,.hljs-title.function_{color:#6f42c1!important}
.hljs-tag{color:#22863a!important}.hljs-emphasis{font-style:italic!important}.hljs-strong{font-weight:bold!important}
.hljs-symbol,.hljs-bullet,.hljs-link,.hljs-subst,.hljs-params{color:#e36209!important}
/* Tables */
table{display:block!important;overflow-x:auto!important;max-width:100%!important;}
th,td{word-break:break-word!important;white-space:normal!important;}
/* Images */
img{max-width:100%!important;height:auto!important;}
mark{background-color:var(--accent-color,var(--link-color,var(--primary-color,rgba(188,106,58,0.25))));color:inherit!important;padding:0 2px;border-radius:3px;}
sup,sub{font-size:0.8em}
.footnotes{font-size:.85em;color:var(--control-text-color,#777);border-top:1px solid var(--border-color,#ddd);margin-top:2em;padding-top:1em}
.footnotes a{color:var(--accent-color,var(--link-color,#06c))}
.note-highlight{background-color:inherit!important;border-bottom:1.5px dashed var(--accent-color,var(--link-color,var(--primary-color,rgba(70,130,180,0.5))));padding:0 2px;color:inherit;border-radius:2px 2px 0 0}
.note-marker{cursor:pointer;font-size:0.85em;margin-left:1px}
.note-marker a{text-decoration:none!important}
`;

/** Strip Typora-specific and desktop-only CSS rules, append forced base styles */
export function filterImportedCSS(css: string): string {
  const typoraSelectors = [
    /@include-when-export[^;]*;/g,       // Typora export directive
    /\.md-fences/g, /\.CodeMirror/g, /\.cm-s-/g, /\.cm-/g, // Typora code editor
    /\bos-windows\b/g, /\bos-mac\b/g, /\bmac-os\b/g, /\bmac-seamless-mode\b/g,
    /\bmegamenu\b/g, /\bcontext-menu\b/g, /\bsidebar\b/g, /\bfile-node\b/g, /\bfile-list\b/g, /\boutline\b/g,
    /\btypora\b/gi, /\bty-side\b/gi, /\bty-icon\b/gi, /\bty-footer\b/gi,
    /\.dropdown-menu/g, /\.ty-preferences/g, /#md-notification/g, /#typora-quick-open/g,
    /\.on-focus-mode/g, /\.md-inline-math/g, /\.mathjax/g, /\.md-mathjax/g, /\.MathJax/g, /mjx-container/g,
    /\.md-focus/g, /\.md-tag/g, /\.md-toc/g, /\.md-image/g, /\.md-meta/g, /\.md-lang/g,
    /#typora-sidebar/g, /#file-library/g, /#outline-content/g,
  ];

  // Split into individual rules and filter
  const rules = css.split('}');
  const filtered = rules.filter(rule => {
    const low = rule.toLowerCase();
    for (const sel of typoraSelectors) {
      sel.lastIndex = 0; // reset regex state
      if (sel.test(low)) return false;
    }
    return true;
  });

  return filtered.join('}') + FORCED_CSS;
}

/** Try multiple CSS variable names, returning first match or fallback */
function getVar(vars: Record<string, string>, names: string[], fallback: string): string {
  for (const n of names) if (vars[n]) return vars[n];
  return fallback;
}

/** Convert parsed CSS variables to RN-compatible ThemeVariables */
export function cssToThemeVariables(cssVars: Record<string, string>): ThemeVariables {
  return {
    bgColor: getVar(cssVars, ['--bg-color', '--background-color', '--background'], '#ffffff'),
    textColor: getVar(cssVars, ['--text-color', '--color', '--fg-color'], '#333333'),
    headingColor: getVar(cssVars, ['--heading-color', '--h1-color', '--headings-color', '--text-color'], '#000000'),
    accentColor: getVar(cssVars, ['--accent-color', '--link-color', '--primary-color', '--accent'], '#0066cc'),
    borderColor: getVar(cssVars, ['--border-color', '--table-border-color', '--border'], '#cccccc'),
    codeBgColor: getVar(cssVars, ['--code-bg-color', '--code-background'], '#f5f5f5'),
    quoteBgColor: getVar(cssVars, ['--quote-bg-color', '--blockquote-bg-color', '--blockquote-background'], '#f0f0f0'),
    mutedColor: getVar(cssVars, ['--control-text-color', '--md-char-color', '--meta-color', '--text-color'], '#999999'),
    fontBody: getVar(cssVars, ['--font-body', '--font-main', '--font-sans', '--font'], 'Georgia, serif'),
    fontMono: getVar(cssVars, ['--font-mono', '--code-font', '--font-code'], 'Menlo, monospace'),
    fontSize: getVar(cssVars, ['--font-size', '--font-size-base', '--base-font-size'], '16px'),
  };
}

/** Load all themes from storage */
export async function loadThemes(): Promise<Theme[]> {
  const raw = await AsyncStorage.getItem(THEMES_KEY);
  if (!raw) return [];
  return JSON.parse(raw) as Theme[];
}

/** Save full theme list to storage */
export async function saveThemes(themes: Theme[]): Promise<void> {
  await AsyncStorage.setItem(THEMES_KEY, JSON.stringify(themes));
}

/** Add a new theme */
export async function addTheme(theme: Theme): Promise<void> {
  const themes = await loadThemes();
  themes.push(theme);
  await saveThemes(themes);
}

/** Remove a theme by id (only non-preset) */
export async function removeTheme(id: string): Promise<void> {
  const themes = await loadThemes();
  const filtered = themes.filter((t) => t.id !== id);
  await saveThemes(filtered);
}

/** Get current active theme id */
export async function getActiveThemeId(): Promise<string | null> {
  return AsyncStorage.getItem(ACTIVE_THEME_KEY);
}

/** Set active theme id */
export async function setActiveThemeId(id: string): Promise<void> {
  await AsyncStorage.setItem(ACTIVE_THEME_KEY, id);
}

/** Build a complete HTML document with injected CSS for WebView rendering */
export function buildPreviewHTML(bodyHTML: string, css: string): string {
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
<style>${KATEX_CSS}</style>
<style>${css}</style>
<style>${FORCED_CSS}</style>
</head>
<body>
<div id="write">${bodyHTML}</div>
<script>
var scrollTimer = null;
window.addEventListener('scroll', function() {
  if (scrollTimer) clearTimeout(scrollTimer);
  scrollTimer = setTimeout(function() {
    window.ReactNativeWebView.postMessage(JSON.stringify({scrollY: window.scrollY || 0}));
  }, 150);
}, {passive: true});
document.addEventListener('click', function(e) {
  var m = e.target.closest('.note-marker');
  if (m) {
    e.preventDefault();
    var notesAttr = m.getAttribute('data-notes');
    var notes = [];
    try { notes = JSON.parse(notesAttr); } catch(e) {}
    window.ReactNativeWebView.postMessage(JSON.stringify({type:'note', notes: notes, text: m.getAttribute('data-text')}));
  }
});
var ctxRange = null, ctxTapOnSel = false;
document.addEventListener('selectionchange', function() {
  var sel = window.getSelection();
  if (sel && !sel.isCollapsed) ctxRange = sel.getRangeAt(0).cloneRange();
  // keep ctxRange when selection collapses — tap on prev selection area still triggers menu
});
document.addEventListener('contextmenu', function(e) { e.preventDefault(); });
document.addEventListener('touchstart', function(e) {
  ctxTapOnSel = false;
  if (ctxRange && e.touches.length === 1) {
    var t = e.touches[0];
    var rects = ctxRange.getClientRects();
    var hit = false;
    for (var i = 0; i < rects.length; i++) {
      if (t.clientX >= rects[i].left && t.clientX <= rects[i].right && t.clientY >= rects[i].top && t.clientY <= rects[i].bottom) {
        hit = true; break;
      }
    }
    if (hit) ctxTapOnSel = true; else ctxRange = null;
  }
});
document.addEventListener('touchend', function(e) {
  if (ctxTapOnSel) {
    ctxTapOnSel = false;
    var sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(ctxRange);
    var html = '';
    try { var d = document.createElement('div'); d.appendChild(sel.getRangeAt(0).cloneContents()); html = d.innerHTML; } catch(e) {}
    window.ReactNativeWebView.postMessage(JSON.stringify({type:'contextmenu', hasSelection: true, selectedText: sel.toString(), selectionHTML: html}));
  }
});
</script>
</body>
</html>`;
}

/** Build a complete HTML document with contentEditable for source editing */
export function buildEditorHTML(content: string, bgColor: string, textColor: string, accentColor: string, fontSize: number): string {
  let body: string;
  // For large files, skip heading span wrapping (saves ~200ms per line iteration)
  if (content.length > 100000) {
    body = content.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  } else {
    body = content.split('\n').map(line => {
      const match = line.match(/^(#{1,6})\s+(.*)/);
      if (match) {
        const text = match[2];
        const id = text.toLowerCase().replace(/[^\w一-鿿\s-]/g, '').replace(/\s+/g, '-');
        return `<span id="${id}">${line.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</span>`;
      }
      return line.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }).join('\n');
  }

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
<style>
* { margin: 0; padding: 0; box-sizing: border-box; }
html, body { height: 100%; background: ${bgColor}; }
#editor {
  white-space: pre-wrap; word-break: break-word; outline: none;
  font-family: Menlo, Monaco, monospace; font-size: ${fontSize}px; line-height: 1.5;
  color: ${textColor}; background: ${bgColor}; padding: 16px 20px;
  min-height: 100%; caret-color: ${accentColor};
  -webkit-text-size-adjust: none; -webkit-user-select: text;
}
#editor span { display: inline; }
</style>
</head>
<body>
<pre id="editor" contenteditable="true">${body}</pre>
<script>
var el = document.getElementById('editor');
var debounce;
el.addEventListener('input', function() {
  clearTimeout(debounce);
  debounce = setTimeout(function() {
    window.ReactNativeWebView.postMessage(JSON.stringify({type:'content', text: el.innerText}));
  }, 250);
});
var scrollDebounce;
window.addEventListener('scroll', function() {
  clearTimeout(scrollDebounce);
  scrollDebounce = setTimeout(function() {
    window.ReactNativeWebView.postMessage(JSON.stringify({type:'editscroll', scrollY: window.scrollY || 0}));
  }, 150);
}, {passive: true});
var ctxRange = null, ctxTapOnSel = false;
document.addEventListener('selectionchange', function() {
  var sel = window.getSelection();
  var has = sel && !sel.isCollapsed;
  window.ReactNativeWebView.postMessage(JSON.stringify({type:'selection', hasSelection: has}));
  if (has) ctxRange = sel.getRangeAt(0).cloneRange();
  // keep ctxRange when selection collapses — tap on prev selection area still triggers menu
});
document.addEventListener('contextmenu', function(e) { e.preventDefault(); });
document.addEventListener('touchstart', function(e) {
  ctxTapOnSel = false;
  if (ctxRange && e.touches.length === 1) {
    var t = e.touches[0];
    var rects = ctxRange.getClientRects();
    var hit = false;
    for (var i = 0; i < rects.length; i++) {
      if (t.clientX >= rects[i].left && t.clientX <= rects[i].right && t.clientY >= rects[i].top && t.clientY <= rects[i].bottom) {
        hit = true; break;
      }
    }
    if (hit) ctxTapOnSel = true; else ctxRange = null;
  }
});
document.addEventListener('touchend', function(e) {
  if (ctxTapOnSel) {
    ctxTapOnSel = false;
    var sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(ctxRange);
    var html = '';
    try { var d = document.createElement('div'); d.appendChild(sel.getRangeAt(0).cloneContents()); html = d.innerHTML; } catch(e) {}
    window.ReactNativeWebView.postMessage(JSON.stringify({type:'contextmenu', hasSelection: true, selectedText: sel.toString(), selectionHTML: html}));
  }
});
</script>
</body>
</html>`;
}

/** Generate a unique ID for themes */
export function generateThemeId(): string {
  return `theme_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}
