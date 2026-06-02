// src/services/theme.service.ts

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Theme, ThemeVariables, REQUIRED_CSS_VARS } from '../types';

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
<style>${css}</style>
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
var selTimer = null;
document.addEventListener('selectionchange', function() {
  if (selTimer) clearTimeout(selTimer);
  selTimer = setTimeout(function() {
    var sel = window.getSelection();
    var text = sel ? sel.toString().trim() : '';
    if (!text) { window.ReactNativeWebView.postMessage(JSON.stringify({type:'selection', text:''})); return; }
    var r = sel.getRangeAt(0);
    var before = '', after = '';
    if (r) {
      var nr = r.cloneRange();
      nr.setStart(r.startContainer, Math.max(0, r.startOffset - 30));
      nr.setEnd(r.startContainer, r.startOffset);
      before = nr.toString().replace(/\\s+/g,' ').trim();
      nr.setStart(r.endContainer, r.endOffset);
      nr.setEnd(r.endContainer, Math.min(r.endContainer.textContent.length, r.endOffset + 30));
      after = nr.toString().replace(/\\s+/g,' ').trim();
    }
    var sh = document.documentElement.scrollHeight || document.body.scrollHeight || 0;
    var sy = window.scrollY || 0;
    window.ReactNativeWebView.postMessage(JSON.stringify({type:'selection', text:text, before:before, after:after, ratio:sh?sy/sh:0}));
  }, 200);
});
</script>
</body>
</html>`;
}

/** Build a complete HTML document with contentEditable for source editing */
export function buildEditorHTML(content: string, bgColor: string, textColor: string, accentColor: string, fontSize: number): string {
  // Wrap heading lines in span.id so scrollIntoView works (same as preview mode)
  const lines = content.split('\n');
  const wrapped = lines.map(line => {
    const match = line.match(/^(#{1,6})\s+(.*)/);
    if (match) {
      const text = match[2];
      const id = text.toLowerCase().replace(/[^\w一-鿿\s-]/g, '').replace(/\s+/g, '-');
      return `<span id="${id}">${line.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</span>`;
    }
    return line.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }).join('\n');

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
<pre id="editor" contenteditable="true">${wrapped}</pre>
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
</script>
</body>
</html>`;
}

/** Generate a unique ID for themes */
export function generateThemeId(): string {
  return `theme_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}
