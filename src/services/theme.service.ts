// src/services/theme.service.ts

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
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

const STYLES_DIR = `${FileSystem.documentDirectory}Mobmark/styles/`;

/** Ensure the styles directory exists */
export async function ensureStylesDir(): Promise<string> {
  const info = await FileSystem.getInfoAsync(STYLES_DIR);
  if (!info.exists) await FileSystem.makeDirectoryAsync(STYLES_DIR, { intermediates: true });
  return STYLES_DIR;
}

/** Read CSS content from a theme file */
export async function readThemeCSS(fileName: string): Promise<string> {
  const uri = STYLES_DIR + fileName;
  const info = await FileSystem.getInfoAsync(uri);
  if (!info.exists) throw new Error('CSS file not found');
  return FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.UTF8 });
}

/** Write CSS content to a theme file */
export async function writeThemeCSS(fileName: string, css: string): Promise<void> {
  await ensureStylesDir();
  await FileSystem.writeAsStringAsync(STYLES_DIR + fileName, css, { encoding: FileSystem.EncodingType.UTF8 });
}

/** Delete a theme CSS file */
export async function deleteThemeCSS(fileName: string): Promise<void> {
  await FileSystem.deleteAsync(STYLES_DIR + fileName, { idempotent: true });
}

/** Seed the default preset CSS file from a bundled CSS string */
export async function seedDefaultCSS(css: string): Promise<void> {
  await ensureStylesDir();
  const uri = STYLES_DIR + 'default.css';
  const info = await FileSystem.getInfoAsync(uri);
  if (!info.exists) {
    await FileSystem.writeAsStringAsync(uri, css, { encoding: FileSystem.EncodingType.UTF8 });
  }
}
