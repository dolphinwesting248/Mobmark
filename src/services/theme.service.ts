// src/services/theme.service.ts

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Theme, ThemeVariables, REQUIRED_CSS_VARS } from '../types';
import { mermaidUrl } from './mermaid-cache.service';
import { echartsUrl } from './echarts-cache.service';
import { graphvizUrl } from './graphviz-cache.service';
import { abcjsUrl } from './abcjs-cache.service';
import { katexStyleTag } from './katex-cache.service';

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
/* Tables — wrapped by .table-wrap for horizontal scroll, columns auto-width */
table{table-layout:auto!important;width:max-content;}
th,td{padding:8px 14px;white-space:nowrap;}
td:last-child,th:last-child{white-space:normal;min-width:100px;}
/* Images */
img{max-width:100%!important;height:auto!important;}
/* Task list items — ☐/☑ replace native bullets */
.task-item{list-style-type:none}
mark{background-color:var(--accent-color,var(--link-color,var(--primary-color,rgba(188,106,58,0.25))));color:inherit!important;padding:0 2px;border-radius:3px;}
sup,sub{font-size:0.8em}
.footnotes{font-size:.85em;color:var(--control-text-color,#777);border-top:1px solid var(--border-color,#ddd);margin-top:2em;padding-top:1em}
.footnotes a{color:var(--accent-color,var(--link-color,#06c))}
/* Mermaid diagrams */
.mermaid-container{text-align:center;overflow-x:auto;padding:12px 0;margin:8px 0;cursor:pointer;-webkit-tap-highlight-color:rgba(128,128,128,0.15)}
.mermaid-container svg{max-width:100%;height:auto}
.mermaid-container:active{opacity:0.85}
/* ECharts */
.echarts-container{width:100%;overflow:hidden;cursor:pointer;-webkit-tap-highlight-color:rgba(128,128,128,0.15);margin:8px 0}
.echarts-container:active{opacity:0.85}
/* Graphviz */
.graphviz-container{text-align:center;overflow-x:auto;padding:12px 0;margin:8px 0;cursor:pointer;-webkit-tap-highlight-color:rgba(128,128,128,0.15)}
.graphviz-container svg{max-width:100%;height:auto}
.graphviz-container:active{opacity:0.85}
/* CSV tables */
.csv-container{margin:8px 0}
.csv-wrap{overflow-x:auto;max-width:100%;-webkit-overflow-scrolling:touch}
.csv-table{border-collapse:collapse;font-size:0.9em;width:100%}
.csv-table th{background:var(--code-bg-color,#f5f5f5);color:var(--heading-color,var(--text-color,#333));font-weight:600;padding:8px 12px;text-align:left;border:1px solid var(--border-color,#ddd);white-space:nowrap}
.csv-table td{padding:6px 12px;border:1px solid var(--border-color,#ddd);color:var(--text-color,#333)}
.csv-table tr:nth-child(even) td{background:var(--code-bg-color,transparent)}
/* ABC music notation */
.abc-container{overflow-x:auto;padding:12px 0;margin:8px 0}
.abc-container svg{max-width:100%;height:auto}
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
${katexStyleTag()}
<style>${css}</style>
<style>${FORCED_CSS}</style>
<style>
a { word-break: break-word; overflow-wrap: break-word; }
#write { padding-bottom: 52px; }
.page-section { display: none; }
.page-section.active { display: block; }
#page-nav {
  display: none; position: fixed; bottom: max(0px, calc(env(safe-area-inset-bottom, 0px) - 15px));; left: 50%; transform: translateX(-50%);
  align-items: center; justify-content: center; gap: 6px;
  padding: 3px 12px; z-index: 100;
  background: var(--bg-color, #fff);
  border: 1px solid var(--border-color, #ddd);
  border-radius: 20px;
  box-shadow: 0 2px 12px rgba(0,0,0,0.07);
}
#page-nav button {
  width: 26px; height: 26px; border: none; border-radius: 50%;
  background: var(--accent-color,var(--link-color,#06c));
  color: #fff; font-size: 12px;
  display: flex; align-items: center; justify-content: center;
  cursor: pointer; -webkit-tap-highlight-color: transparent;
  transition: opacity 0.2s, transform 0.15s;
}
#page-nav button:active { transform: scale(0.92); }
#page-nav button:disabled { opacity: 0.25; pointer-events: none; }
#page-indicator {
  color: var(--text-color,#333); font-size: 12px; font-weight: 600;
  min-width: 50px; text-align: center; letter-spacing: 0.3px;
  font-variant-numeric: tabular-nums; font-family: -apple-system, system-ui, sans-serif;
}
/* Code block copy button */
pre { position: relative; }
.copy-btn {
  position: absolute; top: 8px; right: 8px;
  width: 30px; height: 30px; border-radius: 6px;
  background: rgba(128,128,128,0.15); border: none;
  color: var(--control-text-color,#999); font-size: 14px;
  display: flex; align-items: center; justify-content: center;
  cursor: pointer; opacity: 0; transition: opacity 0.2s;
  z-index: 10;
}
pre:hover .copy-btn { opacity: 1; }
.copy-btn.copied { background: var(--accent-color, #06c); color: #fff; }
/* Table scroll wrapper */
.table-wrap {
  position: relative; overflow-x: auto; max-width: 100%;
  -webkit-overflow-scrolling: touch;
}
</style>
</head>
<body>
<div id="write">${bodyHTML}</div>
<div id="page-nav">
  <button id="prev-page"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg></button>
  <span id="page-indicator"></span>
  <button id="next-page"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg></button>
</div>
<script>
(function() {
  var pages = document.querySelectorAll('.page-section');
  if (pages.length <= 1) return;
  var nav = document.getElementById('page-nav');
  var indicator = document.getElementById('page-indicator');
  var prevBtn = document.getElementById('prev-page');
  var nextBtn = document.getElementById('next-page');
  nav.style.display = 'flex';
  var current = -1;
  var animating = false;
  var ANIM_DUR = 350;
  function updateButtons() {
    prevBtn.disabled = current <= 0;
    nextBtn.disabled = current >= pages.length - 1;
  }
  function animatePage(oldIdx, newIdx, dir) {
    if (animating) return;
    animating = true;
    var oldPage = oldIdx >= 0 ? pages[oldIdx] : null;
    var newPage = pages[newIdx];
    // Position new page off-screen
    newPage.style.display = 'block';
    newPage.style.transition = 'none';
    newPage.style.transform = 'translateX(' + (dir * 60) + '%)';
    newPage.style.opacity = '0';
    newPage.offsetHeight; // force reflow
    // Animate old page out
    if (oldPage) {
      oldPage.style.transition = 'transform ' + ANIM_DUR + 'ms cubic-bezier(0.4,0,0.2,1), opacity ' + ANIM_DUR + 'ms cubic-bezier(0.4,0,0.2,1)';
      oldPage.style.transform = 'translateX(' + (-dir * 40) + '%)';
      oldPage.style.opacity = '0';
    }
    // Animate new page in
    newPage.style.transition = 'transform ' + ANIM_DUR + 'ms cubic-bezier(0.4,0,0.2,1), opacity ' + ANIM_DUR + 'ms cubic-bezier(0.4,0,0.2,1)';
    newPage.style.transform = 'translateX(0)';
    newPage.style.opacity = '1';
    current = newIdx;
    window.__currentPage = newIdx;
    window.__findTotal = 0; window.__findIdx = 0;
    window.getSelection().removeAllRanges();
    window.ReactNativeWebView.postMessage(JSON.stringify({type:'find',current:0,total:0}));
    window.ReactNativeWebView.postMessage(JSON.stringify({type:'page',page:newIdx}));
    indicator.textContent = (newIdx + 1) + ' / ' + pages.length;
    updateButtons();
    window.scrollTo(0, 0);
    setTimeout(function() {
      for (var i = 0; i < pages.length; i++) {
        if (i !== newIdx) { pages[i].style.display = 'none'; pages[i].style.transform = ''; pages[i].style.opacity = ''; pages[i].style.transition = ''; }
      }
      newPage.style.transition = '';
      animating = false;
    }, ANIM_DUR + 20);
  }
  function show(n, dir) {
    if (n < 0 || n >= pages.length || n === current) return;
    var d = dir !== undefined ? dir : (n > current ? 1 : -1);
    if (current < 0) {
      // Initial load — no animation
      for (var i = 0; i < pages.length; i++) pages[i].style.display = 'none';
      pages[n].style.display = 'block';
      current = n;
      window.__currentPage = n;
      window.ReactNativeWebView.postMessage(JSON.stringify({type:'page',page:n}));
      indicator.textContent = (n + 1) + ' / ' + pages.length;
      updateButtons();
    } else {
      animatePage(current, n, d);
    }
  }
  window.__showPage = function(n) {
    if (n < 0 || n >= pages.length || n === current) return;
    if (current < 0) { show(n, 0); return; }
    animatePage(current, n, n > current ? 1 : -1);
  };
  prevBtn.addEventListener('click', function() { if (current > 0) show(current - 1, -1); });
  nextBtn.addEventListener('click', function() { if (current < pages.length - 1) show(current + 1, 1); });
  var touchStartX = 0, touchStartY = 0, touchStarted = false, touchOnScrollable = false;
  document.addEventListener('touchstart', function(e) {
    if (e.touches.length !== 1) return;
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
    touchStarted = true;
    touchOnScrollable = !!e.target.closest('.table-wrap');
  }, {passive: true});
  document.addEventListener('touchend', function(e) {
    if (!touchStarted) return;
    touchStarted = false;
    if (touchOnScrollable) return;
    var dx = e.changedTouches[0].clientX - touchStartX;
    var dy = e.changedTouches[0].clientY - touchStartY;
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 50) {
      if (dx < 0 && current < pages.length - 1) show(current + 1, 1);
      else if (dx > 0 && current > 0) show(current - 1, -1);
    }
  });
  show(0, 0);
})();

// Code block copy buttons
(function() {
  var pres = document.querySelectorAll('pre');
  for (var i = 0; i < pres.length; i++) {
    (function(pre) {
      var btn = document.createElement('button');
      btn.className = 'copy-btn';
      btn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
      btn.title = 'Copy code';
      pre.appendChild(btn);
      btn.addEventListener('click', function(e) {
        e.stopPropagation();
        var code = pre.querySelector('code');
        var text = code ? code.innerText : pre.innerText;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(function() {
            btn.classList.add('copied');
            btn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';
            setTimeout(function() {
              btn.classList.remove('copied');
              btn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
            }, 1500);
          });
        } else {
          var ta = document.createElement('textarea');
          ta.value = text; ta.style.position = 'fixed'; ta.style.left = '-9999px';
          document.body.appendChild(ta); ta.select();
          document.execCommand('copy'); document.body.removeChild(ta);
          btn.classList.add('copied');
          btn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';
          setTimeout(function() {
            btn.classList.remove('copied');
            btn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
          }, 1500);
        }
      });
    })(pres[i]);
  }
})();

// Wrap tables for scroll indicators
(function() {
  var tables = document.querySelectorAll('table');
  for (var i = 0; i < tables.length; i++) {
    var table = tables[i];
    if (table.parentElement && table.parentElement.classList.contains('table-wrap')) continue;
    var wrap = document.createElement('div');
    wrap.className = 'table-wrap';
    table.parentNode.insertBefore(wrap, table);
    wrap.appendChild(table);
  }
})();

var scrollTimer = null;
window.addEventListener('scroll', function() {
  if (scrollTimer) clearTimeout(scrollTimer);
  scrollTimer = setTimeout(function() {
    var pct=0;var sh=document.documentElement.scrollHeight-document.documentElement.clientHeight;if(sh>0)pct=Math.round(window.scrollY/sh*100);
    window.ReactNativeWebView.postMessage(JSON.stringify({scrollY: window.scrollY || 0, progress: pct}));
  }, 150);
}, {passive: true});
document.addEventListener('click', function(e) {
  var img = e.target.closest('img');
  if (img && img.src) {
    e.preventDefault();
    window.ReactNativeWebView.postMessage(JSON.stringify({type:'imageView', src: img.src, alt: img.getAttribute('alt') || ''}));
  }
});
var ctxRange = null, ctxTapOnSel = false;
document.addEventListener('selectionchange', function() {
  var sel = window.getSelection();
  if (sel && !sel.isCollapsed) ctxRange = sel.getRangeAt(0).cloneRange();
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
    window.ReactNativeWebView.postMessage(JSON.stringify({type:'contextmenu', hasSelection: true, selectedText: sel.toString()}));
  }
});
</script>
<script>
(function() {
  var blocks = document.querySelectorAll('pre code.language-csv');
  if (!blocks.length) return;
  blocks.forEach(function(el) {
    try {
      var raw = (el.textContent || '').trim();
      if (!raw) return;
      var delim = ',';
      var head = raw.split('\\n')[0] || '';
      var best = 0;
      [',', ';', '\\t', '|'].forEach(function(d) {
        var n = head.split(d).length - 1;
        if (n > best) { best = n; delim = d; }
      });
      function parseCSV(text, d) {
        var rows = []; var row = []; var field = ''; var quoted = false;
        for (var c = 0; c < text.length; c++) {
          var ch = text[c];
          if (quoted) {
            if (ch === '"') { if (text[c+1] === '"') { field += '"'; c++; } else quoted = false; }
            else field += ch;
          } else {
            if (ch === '"') quoted = true;
            else if (ch === d) { row.push(field.trim()); field = ''; }
            else if (ch === '\\n' || (ch === '\\r' && text[c+1] === '\\n')) {
              if (ch === '\\r') c++;
              row.push(field.trim()); field = '';
              if (row.length && row.some(function(v){return v!==''})) rows.push(row);
              row = [];
            } else field += ch;
          }
        }
        row.push(field.trim());
        if (row.length && row.some(function(v){return v!==''})) rows.push(row);
        return rows;
      }
      var rows = parseCSV(raw, delim);
      if (!rows.length) return;
      var hdr = rows[0];
      var html = '<div class="csv-wrap"><table class="csv-table"><thead><tr>';
      for (var h = 0; h < hdr.length; h++) html += '<th>' + (hdr[h]||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;') + '</th>';
      html += '</tr></thead><tbody>';
      for (var r = 1; r < rows.length; r++) {
        html += '<tr>';
        for (var c2 = 0; c2 < hdr.length; c2++) html += '<td>' + ((rows[r][c2]||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')) + '</td>';
        html += '</tr>';
      }
      html += '</tbody></table></div>';
      var container = document.createElement('div');
      container.className = 'csv-container';
      container.innerHTML = html;
      var pre = el.parentElement;
      if (pre && pre.tagName === 'PRE') pre.parentNode.replaceChild(container, pre);
    } catch(e) {}
  });
})();
(function() {
  var blocks = document.querySelectorAll('pre code.language-abc');
  if (!blocks.length) return;
  var script = document.createElement('script');
  script.src = '${abcjsUrl()}';
  script.onload = function() {
    var style = getComputedStyle(document.documentElement);
    function cv(names, fb) { for (var i=0;i<names.length;i++) { var v=style.getPropertyValue(names[i]).trim(); if (v) return v; } return fb; }
    var text = cv(['--text-color','--color','--fg-color'], '#333');
    blocks.forEach(function(el) {
      try {
        var code = el.textContent || '';
        var container = document.createElement('div');
        container.className = 'abc-container';
        var pre = el.parentElement;
        if (pre && pre.tagName === 'PRE') {
          pre.parentNode.replaceChild(container, pre);
        }
        ABCJS.renderAbc(container, code, {
          responsive: 'resize',
          staffwidth: Math.min(window.innerWidth - 40, 720),
          paddingtop: 0, paddingbottom: 0, paddingright: 0, paddingleft: 0,
          staffColor: text,
          selectionColor: text,
          add_classes: true
        });
      } catch(e) {}
    });
  };
  script.onerror = function() {};
  document.head.appendChild(script);
})();
(function() {
  var blocks = document.querySelectorAll('pre code.language-mermaid');
  if (!blocks.length) return;
  var script = document.createElement('script');
  script.src = '${mermaidUrl()}';
  script.onload = function() {
    var style = getComputedStyle(document.documentElement);
    function cv(names, fb) { for (var i=0;i<names.length;i++) { var v=style.getPropertyValue(names[i]).trim(); if (v) return v; } return fb; }
    var bg = cv(['--bg-color','--background-color','--background'], '#fff');
    var text = cv(['--text-color','--color','--fg-color'], '#333');
    var accent = cv(['--accent-color','--link-color','--primary-color','--accent'], '#bc6a3a');
    var border = cv(['--border-color','--table-border-color','--border'], '#ddd');
    var codeBg = cv(['--code-bg-color','--code-background'], 'rgba(128,128,128,0.08)');
    mermaid.initialize({ startOnLoad: false, theme: 'base', themeVariables: {
      lineColor: border,
      primaryColor: accent + '30',
      primaryTextColor: text,
      primaryBorderColor: accent,
      secondaryColor: bg,
      tertiaryColor: codeBg,
      background: bg,
      mainBkg: bg,
      nodeBorder: border,
      clusterBkg: bg,
      clusterBorder: border,
      titleColor: text,
      edgeLabelBackground: bg,
      nodeTextColor: text
    }});
    blocks.forEach(function(el, i) {
      try {
        var code = el.textContent || '';
        // Fix unquoted node labels with mermaid special chars (^ <> etc.)
        code = code.replace(/(\\w+)\\[([^\\]]*[\\^<>|][^\\]]*)\\]/g, function(m,id,label){return label.startsWith('\"')?m:id+'[\"'+label+'\"]'});
        code = code.replace(/(\\w+)\\{([^\\}]*[\\^<>|][^\\}]*)\\}/g, function(m,id,label){return label.startsWith('\"')?m:id+'{\"'+label+'\"}'});
        code = code.replace(/(\\w+)\\(([^\\)]*[\\^<>|][^\\)]*)\\)/g, function(m,id,label){return label.startsWith('\"')?m:id+'(\"'+label+'\")'});
        var id = 'mermaid-diagram-' + i;
        mermaid.render(id, code).then(function(r) {
          var container = document.createElement('div');
          container.className = 'mermaid-container';
          container.innerHTML = r.svg;
          container.addEventListener('click', function(e) {
            e.stopPropagation();
            var svg = container.querySelector('svg');
            if (svg) {
              window.ReactNativeWebView.postMessage(JSON.stringify({type:'mermaidView', svg: svg.outerHTML}));
            }
          });
          var pre = el.parentElement;
          if (pre && pre.tagName === 'PRE') {
            pre.parentNode.replaceChild(container, pre);
          }
        }).catch(function() {});
      } catch(e) {}
    });
  };
  script.onerror = function() {};
  document.head.appendChild(script);
})();
(function() {
  var blocks = document.querySelectorAll('pre code.language-echarts');
  if (!blocks.length) return;
  var script = document.createElement('script');
  script.src = '${echartsUrl()}';
  script.onload = function() {
    var style = getComputedStyle(document.documentElement);
    function cv(names, fb) { for (var i=0;i<names.length;i++) { var v=style.getPropertyValue(names[i]).trim(); if (v) return v; } return fb; }
    var bg = cv(['--bg-color','--background-color','--background'], 'transparent');
    var text = cv(['--text-color','--color','--fg-color'], '#333');
    var accent = cv(['--accent-color','--link-color','--primary-color','--accent'], '#5470c6');
    blocks.forEach(function(el, i) {
      try {
        var code = el.textContent || '';
        var opt = JSON.parse(code);
        var height = opt.height || 400;
        delete opt.height;
        var container = document.createElement('div');
        container.className = 'echarts-container';
        container.style.height = height + 'px';
        var pre = el.parentElement;
        if (pre && pre.tagName === 'PRE') {
          pre.parentNode.replaceChild(container, pre);
        }
        var chart = echarts.init(container, null, { renderer: 'svg' });
        chart.setOption(Object.assign({}, opt, {
          backgroundColor: 'transparent',
          textStyle: { color: text }
        }));
        container.addEventListener('click', function(e) {
          e.stopPropagation();
          window.ReactNativeWebView.postMessage(JSON.stringify({
            type: 'echartsView',
            option: JSON.stringify(opt),
            height: height,
            bg: bg,
            text: text,
            accent: accent
          }));
        });
      } catch(e) {}
    });
  };
  script.onerror = function() {};
  document.head.appendChild(script);
})();
(function() {
  var blocks = document.querySelectorAll('pre code.language-dot');
  if (!blocks.length) return;
  var script = document.createElement('script');
  script.src = '${graphvizUrl()}';
  script.onload = function() {
    var style = getComputedStyle(document.documentElement);
    function cv(names, fb) { for (var i=0;i<names.length;i++) { var v=style.getPropertyValue(names[i]).trim(); if (v) return v; } return fb; }
    var text = cv(['--text-color','--color','--fg-color'], '#333');
    var border = cv(['--border-color','--table-border-color','--border'], '#999');
    Viz.instance().then(function(viz) {
      blocks.forEach(function(el, i) {
        try {
          var code = el.textContent || '';
          var prelude = '\\n  bgcolor="transparent";\\n  node [fontcolor="' + text + '", color="' + border + '"];\\n  edge [fontcolor="' + border + '", color="' + border + '"];\\n  graph [fontcolor="' + text + '"];\\n';
          var themed = /^\\s*(strict\\s+)?(di)?graph\\s/.test(code)
            ? code.replace(/(\\{)/, '$1' + prelude)
            : 'digraph {' + prelude + code + '\\n}';
          var svg = viz.renderString(themed, { format: 'svg' });
          var container = document.createElement('div');
          container.className = 'graphviz-container';
          container.innerHTML = svg;
          container.addEventListener('click', function(e) {
            e.stopPropagation();
            var s = container.querySelector('svg');
            if (s) {
              window.ReactNativeWebView.postMessage(JSON.stringify({type:'mermaidView', svg: s.outerHTML}));
            }
          });
          var pre = el.parentElement;
          if (pre && pre.tagName === 'PRE') {
            pre.parentNode.replaceChild(container, pre);
          }
        } catch(e) {}
      });
    });
  };
  script.onerror = function() {};
  document.head.appendChild(script);
})();
</script>
</body>
</html>`;
}

/** Build a complete HTML document with contentEditable for source editing */
export function buildEditorHTML(content: string, bgColor: string, textColor: string, accentColor: string, fontSize: number): string {
  const body = content.split('\n').map(line => {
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
<pre id="editor" contenteditable="true">${body}</pre>
<script>
var el = document.getElementById('editor');
var debounce;
el.addEventListener('input', function() {
  clearTimeout(debounce);
  debounce = setTimeout(function() {
    window.ReactNativeWebView.postMessage(JSON.stringify({type:'content', text: el.innerText}));
  }, 250);
  var u=document.queryCommandEnabled('undo');
  var r=document.queryCommandEnabled('redo');
  window.ReactNativeWebView.postMessage(JSON.stringify({type:'undostate',canUndo:!!u,canRedo:!!r}));
});
var scrollDebounce;
window.addEventListener('scroll', function() {
  clearTimeout(scrollDebounce);
  scrollDebounce = setTimeout(function() {
    var sy=window.scrollY||0;
    var pct=0;var sh=document.documentElement.scrollHeight-document.documentElement.clientHeight;if(sh>0)pct=Math.round(sy/sh*100);
    window.ReactNativeWebView.postMessage(JSON.stringify({type:'editscroll', scrollY: sy, progress: pct}));
  }, 150);
}, {passive: true});
var ctxRange = null, ctxTapOnSel = false;
document.addEventListener('selectionchange', function() {
  var sel = window.getSelection();
  var has = sel && !sel.isCollapsed;
  window.ReactNativeWebView.postMessage(JSON.stringify({type:'selection', hasSelection: has}));
  if (has) ctxRange = sel.getRangeAt(0).cloneRange();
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
    window.ReactNativeWebView.postMessage(JSON.stringify({type:'contextmenu', hasSelection: true, selectedText: sel.toString()}));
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
