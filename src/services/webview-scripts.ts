// src/services/webview-scripts.ts
// Chart rendering scripts shared between preview and AI chat WebViews

import { mermaidUrl, echartsUrl, graphvizUrl, abcjsUrl } from './resource-registry';

// Loads library via static <script src> then polls for global before rendering
function chartWithPoll(lang: string, urlFn: () => string, globalVar: string, onloadJs: string): string {
  return `<script src="${urlFn()}"></script><script>(function(){var g='${globalVar}';var c='pre code.language-${lang}';var ready=function(){${onloadJs}};if(window[g]){ready()}else{var n=0;var t=setInterval(function(){if(window[g]){clearInterval(t);ready()}else if(++n>50)clearInterval(t)},100)}})();</script>`;
}

// --- Mermaid ---

const MERMAID_READY = `
var style=getComputedStyle(document.documentElement);
function cv(names,fb){for(var i=0;i<names.length;i++){var v=style.getPropertyValue(names[i]).trim();if(v)return v}return fb}
var bg=cv(['--bg-color','--background-color','--background'],'#fff');
var text=cv(['--text-color','--color','--fg-color'],'#333');
var accent=cv(['--accent-color','--link-color','--primary-color','--accent'],'#bc6a3a');
var border=cv(['--border-color','--table-border-color','--border'],'#ddd');
var codeBg=cv(['--code-bg-color','--code-background'],'rgba(128,128,128,0.08)');
mermaid.initialize({startOnLoad:false,theme:'base',themeVariables:{lineColor:border,primaryColor:accent+'30',primaryTextColor:text,primaryBorderColor:accent,secondaryColor:bg,tertiaryColor:codeBg,background:bg,mainBkg:bg,nodeBorder:border,clusterBkg:bg,clusterBorder:border,titleColor:text,edgeLabelBackground:bg,nodeTextColor:text}});
var b=document.querySelectorAll(c);b.forEach(function(el,i){try{var code=el.textContent||'';code=code.replace(/(\\w+)\\[([^\\]]*[\\^<>|][^\\]]*)\\]/g,function(m,id,label){return label.startsWith('\"')?m:id+'[\"'+label+'\"]'});code=code.replace(/(\\w+)\\{([^\\}]*[\\^<>|][^\\}]*)\\}/g,function(m,id,label){return label.startsWith('\"')?m:id+'{\"'+label+'\"}'});code=code.replace(/(\\w+)\\(([^\\)]*[\\^<>|][^\\)]*)\\)/g,function(m,id,label){return label.startsWith('\"')?m:id+'(\"'+label+'\")'});mermaid.render('mermaid-diagram-'+i,code).then(function(r){var c=document.createElement('div');c.className='mermaid-container';c.innerHTML=r.svg;c.addEventListener('click',function(e){e.stopPropagation();var sv=c.querySelector('svg');if(sv)window.ReactNativeWebView.postMessage(JSON.stringify({type:'mermaidView',svg:sv.outerHTML}))});var pre=el.parentElement;if(pre&&pre.tagName==='PRE')pre.parentNode.replaceChild(c,pre)}).catch(function(){})}catch(e){}})`;

export function mermaidScript(): string {
  return chartWithPoll('mermaid', mermaidUrl, 'mermaid', MERMAID_READY);
}

// --- ECharts ---

const ECHARTS_READY = `
var style=getComputedStyle(document.documentElement);
function cv(names,fb){for(var i=0;i<names.length;i++){var v=style.getPropertyValue(names[i]).trim();if(v)return v}return fb}
var bg=cv(['--bg-color','--background-color','--background'],'transparent');
var text=cv(['--text-color','--color','--fg-color'],'#333');
var accent=cv(['--accent-color','--link-color','--primary-color','--accent'],'#5470c6');
var b=document.querySelectorAll(c);b.forEach(function(el,i){try{var code=el.textContent||'';var opt=JSON.parse(code);var height=opt.height||400;delete opt.height;var d=document.createElement('div');d.className='echarts-container';d.style.height=height+'px';var pre=el.parentElement;if(pre&&pre.tagName==='PRE')pre.parentNode.replaceChild(d,pre);var chart=echarts.init(d,null,{renderer:'svg'});chart.setOption(Object.assign({},opt,{backgroundColor:'transparent',textStyle:{color:text}}));d.addEventListener('click',function(e){e.stopPropagation();window.ReactNativeWebView.postMessage(JSON.stringify({type:'echartsView',option:JSON.stringify(opt),height:height,bg:bg,text:text,accent:accent}))})}catch(e){}})`;

export function echartsScript(): string {
  return chartWithPoll('echarts', echartsUrl, 'echarts', ECHARTS_READY);
}

// --- Graphviz/DOT ---

const GRAPHVIZ_READY = `
var style=getComputedStyle(document.documentElement);
function cv(names,fb){for(var i=0;i<names.length;i++){var v=style.getPropertyValue(names[i]).trim();if(v)return v}return fb}
var text=cv(['--text-color','--color','--fg-color'],'#333');
var border=cv(['--border-color','--table-border-color','--border'],'#999');
Viz.instance().then(function(viz){var b=document.querySelectorAll(c);b.forEach(function(el,i){try{var code=el.textContent||'';var prelude='\\n  bgcolor="transparent";\\n  node [fontcolor="'+text+'", color="'+border+'"];\\n  edge [fontcolor="'+border+'", color="'+border+'"];\\n  graph [fontcolor="'+text+'"];\\n';var themed=/^\\s*(strict\\s+)?(di)?graph\\s/.test(code)?code.replace(/(\\{)/,'$1'+prelude):'digraph {'+prelude+code+'\\n}';var svg=viz.renderString(themed,{format:'svg'});var d=document.createElement('div');d.className='graphviz-container';d.innerHTML=svg;d.addEventListener('click',function(e){e.stopPropagation();var sv=d.querySelector('svg');if(sv)window.ReactNativeWebView.postMessage(JSON.stringify({type:'mermaidView',svg:sv.outerHTML}))});var pre=el.parentElement;if(pre&&pre.tagName==='PRE')pre.parentNode.replaceChild(d,pre)}catch(e){}})})`;

export function graphvizScript(): string {
  return chartWithPoll('dot', graphvizUrl, 'Viz', GRAPHVIZ_READY);
}

// --- ABC Music ---

const ABC_READY = `
var style=getComputedStyle(document.documentElement);
function cv(names,fb){for(var i=0;i<names.length;i++){var v=style.getPropertyValue(names[i]).trim();if(v)return v}return fb}
var text=cv(['--text-color','--color','--fg-color'],'#333');
var b=document.querySelectorAll(c);b.forEach(function(el){try{var code=el.textContent||'';var d=document.createElement('div');d.className='abc-container';var pre=el.parentElement;if(pre&&pre.tagName==='PRE')pre.parentNode.replaceChild(d,pre);ABCJS.renderAbc(d,code,{responsive:'resize',staffwidth:Math.min(window.innerWidth-40,720),paddingtop:0,paddingbottom:0,paddingright:0,paddingleft:0,staffColor:text,selectionColor:text,add_classes:true})}catch(e){}})`;

export function abcScript(): string {
  return chartWithPoll('abc', abcjsUrl, 'ABCJS', ABC_READY);
}

// --- CSV --- (no external library)

export function csvScript(): string {
  return `<script>(function(){var blocks=document.querySelectorAll('pre code.language-csv');if(!blocks.length)return;blocks.forEach(function(el){try{var raw=(el.textContent||'').trim();if(!raw)return;var delim=',';var head=raw.split('\\n')[0]||'';var best=0;[',',';','\\t','|'].forEach(function(d){var n=head.split(d).length-1;if(n>best){best=n;delim=d}});function p(t,d){var rs=[];var r=[];var f='';var q=false;for(var i=0;i<t.length;i++){var ch=t[i];if(q){if(ch==='\"'){if(t[i+1]==='\"'){f+='\"';i++}else q=false}else f+=ch}else{if(ch==='\"')q=true;else if(ch===d){r.push(f.trim());f=''}else if(ch==='\\n'||(ch==='\\r'&&t[i+1]==='\\n')){if(ch==='\\r')i++;r.push(f.trim());f='';if(r.length&&r.some(function(v){return v!==''}))rs.push(r);r=[]}else f+=ch}}r.push(f.trim());if(r.length&&r.some(function(v){return v!==''}))rs.push(r);return rs}var rows=p(raw,delim);if(!rows.length)return;var hdr=rows[0];var html='<div class=\"csv-wrap\"><table class=\"csv-table\"><thead><tr>';for(var h=0;h<hdr.length;h++)html+='<th>'+(hdr[h]||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')+'</th>';html+='</tr></thead><tbody>';for(var r=1;r<rows.length;r++){html+='<tr>';for(var c=0;c<hdr.length;c++)html+='<td>'+((rows[r][c]||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'))+'</td>';html+='</tr>'}html+='</tbody></table></div>';var c2=document.createElement('div');c2.className='csv-container';c2.innerHTML=html;var pre=el.parentElement;if(pre&&pre.tagName==='PRE')pre.parentNode.replaceChild(c2,pre)}catch(e){}})})();</script>`;
}
