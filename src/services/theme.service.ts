// src/services/theme.service.ts

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Theme, ThemeVariables, REQUIRED_CSS_VARS } from '../types';

/** Typora-specific class/ID patterns to strip from imported CSS */
const TYPORA_PATTERNS = [
  /\.md-fences\b/g, /\.CodeMirror\b/g, /\.cm-s-inner\b/g, /\.cm-\w+/g,
  /#typora-\w+/g, /\.typora-\w+/g, /\.ty-\w+/g,
  /\.sidebar-\w+/g, /\.file-list-\w+/g, /\.file-tree-\w+/g, /\.file-node-\w+/g, /\.outline-\w+/g,
  /\.context-menu\b/g, /\.megamenu-\w+/g,
  /\.on-focus-mode\b/g, /\.md-focus\b/g,
  /#md-notification\b/g, /\.dropdown-menu\b/g, /\.menu-item-container\b/g,
  /\.md-image\s*>\s*\.md-meta/g, /\.md-tag\b/g, /\.md-toc\b/g,
  /\.md-inline-math\b/g, /\.mathjax-\w+/g, /\.md-mathjax-\w+/g,
  /\.code-tooltip\b/g, /#typora-quick-open\b/g, /\.md-lang\b/g,
  /\.os-windows\b/g, /\.mac-os\b/g, /\.mac-seamless-mode\b/g,
  /@include-when-export[^;]*;/g,
];

/** Remove Typora-specific CSS rules from imported CSS */
export function filterImportedCSS(css: string): string {
  // Remove @include-when-export statements
  let result = css.replace(/@include-when-export[^;]*;/gi, '');
  // Remove @font-face blocks (local fonts won't work)
  result = result.replace(/@font-face\s*\{[^}]*\}/gi, '');
  // Remove lines containing Typora-specific patterns
  const lines = result.split('\n');
  const filtered = lines.filter(line => {
    for (const pattern of TYPORA_PATTERNS) {
      if (pattern.test(line)) return false;
    }
    return true;
  });
  return filtered.join('\n');
}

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

/** Convert parsed CSS variables to RN-compatible ThemeVariables */
export function cssToThemeVariables(cssVars: Record<string, string>): ThemeVariables {
  return {
    bgColor: cssVars['--bg-color'] || '#ffffff',
    textColor: cssVars['--text-color'] || '#333333',
    headingColor: cssVars['--heading-color'] || '#000000',
    accentColor: cssVars['--accent-color'] || '#0066cc',
    borderColor: cssVars['--border-color'] || '#cccccc',
    codeBgColor: cssVars['--code-bg-color'] || '#f5f5f5',
    quoteBgColor: cssVars['--quote-bg-color'] || '#f0f0f0',
    mutedColor: cssVars['--control-text-color'] || '#999999',
    fontBody: cssVars['--font-body'] || 'Georgia, serif',
    fontMono: cssVars['--font-mono'] || 'Menlo, monospace',
    fontSize: cssVars['--font-size'] || '16px',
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
<style>${css}
/* Force code block container — covers themes that only target .md-fences */
pre{display:block;overflow-x:auto;white-space:pre-wrap!important;word-break:break-word!important;overflow-wrap:break-word!important;background-color:var(--code-bg-color,#f5f5f5);color:var(--code-text-color,#333);border:1px solid var(--code-border-color,#ddd);border-radius:6px;padding:12px 16px;}
/* Strip inline pill styling from code inside pre */
pre code,pre tt{border:0!important;background:transparent!important;padding:0!important;border-radius:0!important;box-shadow:none!important;font-family:inherit!important;font-size:inherit!important;color:inherit!important;}
/* Syntax highlighting — works with hljs/Codemirror classes regardless of theme */
.hljs-keyword,.hljs-selector-tag,.hljs-literal,.cm-keyword,.cm-def,.cm-variable-2,.cm-atom,.cm-builtin{color:var(--code-keyword-color,#d73a49)!important}
.hljs-string,.hljs-regexp,.hljs-addition,.cm-string,.cm-string-2{color:var(--code-string-color,#032f62)!important}
.hljs-comment,.hljs-quote,.hljs-deletion,.cm-comment,.cm-meta{color:var(--code-muted-color,#6a737d)!important}
.hljs-number,.hljs-variable,.hljs-template-variable,.cm-number{color:var(--code-number-color,#005cc5)!important}
.hljs-built_in,.hljs-title.class_,.cm-tag,.cm-attribute,.cm-property,.cm-qualifier,.cm-link{color:var(--code-symbol-color,#6f42c1)!important}
.hljs-function .hljs-title,.hljs-title.function_{color:#6f42c1!important}
.hljs-tag{color:#22863a!important}
.hljs-emphasis{font-style:italic!important}
.hljs-strong{font-weight:bold!important}
.hljs-symbol,.hljs-bullet,.hljs-link,.hljs-subst,.hljs-params{color:#e36209!important}
/* Force tables to wrap — prevent stretch */
table{display:block!important;overflow-x:auto!important;max-width:100%!important;}
th,td{word-break:break-word!important;white-space:normal!important;}
/* Force images to fit */
img{max-width:100%!important;height:auto!important;}
</style>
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
document.addEventListener('selectionchange', function() {
  var sel = window.getSelection();
  var has = sel && !sel.isCollapsed;
  window.ReactNativeWebView.postMessage(JSON.stringify({type:'selection', hasSelection: has}));
});
</script>
</body>
</html>`;
}

/** Generate a unique ID for themes */
export function generateThemeId(): string {
  return `theme_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}
