// src/themes/default.ts
// Bump this version whenever DEFAULT_CSS changes to auto-update stored preset
export const PRESET_VERSION = 0;

export const DEFAULT_CSS = `:root {
    --side-bar-bg-color: #f5f2ec;
    --control-text-color: #72695e;
    --text-color: #6b625a;
    --bg-color: #faf9f5;
    --window-bg-color: #f6f3ed;
    --select-text-bg-color: #e8ddd0;
    --item-hover-bg-color: rgba(194, 113, 62, 0.08);
    --code-bg-color: #fcfcfa;
    --code-text-color: #1c1815;
    --code-border-color: #e9e2d8;
    --border-color: #ddd5ca;
    --accent-color: #bc6a3a;
    --heading-color: #1c1815;
    --quote-bg-color: #f3ede5;
    --quote-border-color: #d8cbbb;
    --quote-text-color: #625950;
    --table-alt-color: #f8f3ec;
    --font-body: "Georgia", "Times New Roman", serif;
    --font-ui: "Segoe UI", sans-serif;
    --font-mono: "Menlo", "Monaco", monospace;
    --table-border-strong-color: #cbb9a6;
    --table-row-border-color: rgba(114, 105, 94, 0.26);
    --table-hover-color: rgba(188, 106, 58, 0.05);
    --code-muted-color: #6f665d;
    --inline-code-color: #b14a40;
    --inline-code-bg-color: #f2eeea;
    --inline-code-border-color: #d7cec5;
}

html {
    font-size: 13px;
    -webkit-font-smoothing: antialiased;
    background-color: var(--bg-color);
}

body {
    font-family: var(--font-body);
    color: var(--text-color);
    background-color: var(--bg-color);
    line-height: 1.62;
    letter-spacing: 0;
    font-weight: 400;
}

#write {
    max-width: 780px;
    margin: 0 auto;
    padding: 32px 32px 104px;
}

@media only screen and (max-width: 768px) {
    #write {
        padding: 24px 20px 84px;
    }
}

a {
    color: var(--accent-color);
    text-decoration: none;
}

img {
    max-width: 100%;
    height: auto;
}

h1, h2, h3, h4, h5, h6 {
    position: relative;
    margin-top: 1.45rem;
    margin-bottom: 0.7rem;
    font-family: var(--font-body);
    font-weight: 600;
    line-height: 1.3;
    color: var(--heading-color);
    letter-spacing: 0;
}

h1 { font-size: 1.74em; line-height: 1.16; margin-top: 0.35rem; }
h2 { font-size: 1.38em; line-height: 1.2; }
h3 { font-size: 1.14em; line-height: 1.32; }
h4 { font-size: 1.02em; }
h5 { font-size: 1em; }
h6 { font-size: 1em; color: var(--control-text-color); }

p, blockquote, ul, ol, dl, table {
    margin: 0.78em 0;
}

strong, b {
    font-family: var(--font-body);
    font-weight: 750;
    color: #0f0c0a;
    letter-spacing: -0.01em;
}

hr {
    height: 1px;
    padding: 0;
    margin: 26px 0;
    background-color: var(--border-color);
    border: 0 none;
    overflow: hidden;
    opacity: 0.75;
}

ul, ol {
    padding-left: 1.45rem;
}

li {
    padding-left: 0.15rem;
}

ul li::marker, ol li::marker {
    color: var(--control-text-color);
}

blockquote {
    border-left: 2px solid var(--quote-border-color);
    background-color: var(--quote-bg-color);
    padding: 0.55rem 1rem;
    color: var(--quote-text-color);
    border-radius: 10px;
}

blockquote blockquote {
    padding-right: 0;
}

table {
    padding: 0;
    width: 100%;
    border-collapse: collapse;
    border-top: 1px solid var(--table-border-strong-color);
    border-bottom: 1px solid var(--table-border-strong-color);
    background-color: transparent;
}

table tr {
    border: 0;
    margin: 0;
    padding: 0;
}

table thead tr {
    border-bottom: 1px solid var(--table-border-strong-color);
}

table tbody tr {
    border-bottom: 1px solid var(--table-row-border-color);
}

table th {
    font-family: var(--font-body);
    font-weight: 600;
    border: 0;
    margin: 0;
    padding: 12px 18px 11px 0;
    text-align: left;
    vertical-align: bottom;
    color: var(--heading-color);
    font-size: 0.93rem;
    line-height: 1.48;
}

table td {
    border: 0;
    margin: 0;
    padding: 12px 18px 12px 0;
    vertical-align: top;
    font-family: var(--font-body);
    font-size: 0.93rem;
    line-height: 1.56;
    font-weight: 400;
}

table th:first-child, table td:first-child {
    margin-top: 0;
    color: var(--heading-color);
}

table th:last-child, table td:last-child {
    margin-bottom: 0;
    padding-right: 0;
}

table tbody tr:first-child td {
    padding-top: 12px;
}

table tbody tr:last-child {
    border-bottom: 0;
}

table tbody tr:last-child td {
    padding-bottom: 12px;
}

table tbody tr:hover td {
    background-color: var(--table-hover-color);
}

/* Fenced code blocks — matching Typora default.css */
pre {
    font-family: var(--font-mono);
    border: 1px solid var(--code-border-color);
    background-color: var(--code-bg-color);
    color: var(--code-text-color);
    border-radius: 8px;
    padding: 0.9rem 1rem 0.85rem;
    font-size: 0.9em;
    box-shadow: 0 1px 0 rgba(43, 38, 33, 0.03);
    margin-bottom: 18px;
    margin-top: 14px;
    line-height: 1.55;
    overflow-x: auto;
    white-space: pre-wrap;
    word-break: break-word;
    -webkit-overflow-scrolling: touch;
}

/* Base code — no inline styling by default */
code {
    font-family: var(--font-mono);
}

/* Code inside pre — strip all inline styling, inherit from pre */
pre code {
    font-family: inherit;
    font-size: inherit;
    color: inherit;
    white-space: inherit;
}

/* highlight.js github-like light theme */
.hljs { color: #24292e; }
.hljs-keyword, .hljs-selector-tag, .hljs-literal, .hljs-doctag, .hljs-title, .hljs-section, .hljs-type, .hljs-name, .hljs-selector-id, .hljs-strong { font-weight: bold; color: #d73a49; }
.hljs-string, .hljs-regexp, .hljs-addition, .hljs-attribute, .hljs-meta .hljs-string { color: #032f62; }
.hljs-comment, .hljs-quote, .hljs-deletion, .hljs-meta { color: #6a737d; }
.hljs-number, .hljs-variable, .hljs-template-variable, .hljs-tag .hljs-attr, .hljs-type { color: #005cc5; }
.hljs-built_in, .hljs-title.class_, .hljs-class .hljs-title { color: #6f42c1; }
.hljs-symbol, .hljs-bullet, .hljs-link, .hljs-subst, .hljs-params { color: #e36209; }
.hljs-function .hljs-title, .hljs-title.function_ { color: #6f42c1; }
.hljs-tag { color: #22863a; }
.hljs-attr { color: #6f42c1; }
.hljs-emphasis { font-style: italic; }
.hljs-strong { font-weight: bold; }

/* Inline code — pill style, only outside pre */
p code, li code, td code, th code, h1 code, h2 code, h3 code, h4 code, h5 code, h6 code, a code, strong code, em code, blockquote code {
    border: 1px solid var(--inline-code-border-color);
    background-color: var(--inline-code-bg-color);
    color: var(--inline-code-color);
    border-radius: 999px;
    padding: 0.08em 0.42em 0.1em;
    font-size: 0.9em;
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.45);
}

/* Task list checkboxes */
li.task-list-item > input[type="checkbox"] {
    margin-right: 0.5em;
    accent-color: var(--accent-color);
}

/* Strikethrough */
del {
    text-decoration: line-through;
    color: var(--control-text-color);
}

@media print {
    html { font-size: 13px; }
    pre { page-break-inside: avoid; word-wrap: break-word; }
}`;
