// src/services/webview-helpers.ts
// Shared JS string fragments injected into WebView scripts

/** CSS variable chain-reader function (JS source) */
export const CV_FN = `function cv(names,fb){for(var i=0;i<names.length;i++){var v=style.getPropertyValue(names[i]).trim();if(v)return v}return fb}`;

/** Standard theme color reads using CV_FN (assumes `style = getComputedStyle(document.documentElement)` is called first) */
export const READ_THEME = `
var bg=cv(['--bg-color','--background-color','--background'],'#fff');
var text=cv(['--text-color','--color','--fg-color'],'#333');
var accent=cv(['--accent-color','--link-color','--primary-color','--accent'],'#bc6a3a');
var border=cv(['--border-color','--table-border-color','--border'],'#ddd');
var codeBg=cv(['--code-bg-color','--code-background'],'rgba(128,128,128,0.08)');`;

/** Minimal theme reads (text + border only, for simpler scripts) */
export const READ_TEXT_BORDER = `
var text=cv(['--text-color','--color','--fg-color'],'#333');
var border=cv(['--border-color','--table-border-color','--border'],'#999');`;

/** Full theme reads + CV definition */
export const CV_WITH_READS = CV_FN + READ_THEME;
