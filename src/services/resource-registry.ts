// src/services/resource-registry.ts
// Central registry of all cacheable resources — single source of truth

import * as FileSystem from 'expo-file-system/legacy';

export interface CacheResource {
  key: string;
  name: string;
  desc: string;
  cdnUrl: string;
  cacheFile: string;
  totalFiles: number;
  initFn: (onProgress?: (done: number, total: number) => void) => Promise<number>;
}

const CACHE_DIR = FileSystem.cacheDirectory;

// --- KaTeX (special: CSS + ~21 font files) ---

const KATEX_BASE = 'https://cdn.jsdelivr.net/npm/katex@0.17.0/dist/';
const KATEX_CSS_CDN = KATEX_BASE + 'katex.min.css';
const KATEX_FONTS_CDN = KATEX_BASE + 'fonts/';
const KATEX_CACHE_DIR = CACHE_DIR + 'katex/';

let cachedKatexCssUrl: string | null = null;

async function initKatexCache(onProgress?: (done: number, total: number) => void): Promise<number> {
  try {
    const cssDest = KATEX_CACHE_DIR + 'katex.min.css';
    const fontsDir = KATEX_CACHE_DIR + 'fonts/';
    await FileSystem.makeDirectoryAsync(KATEX_CACHE_DIR, { intermediates: true });
    await FileSystem.makeDirectoryAsync(fontsDir, { intermediates: true });

    let css: string;
    const cssInfo = await FileSystem.getInfoAsync(cssDest);
    if (!cssInfo.exists) {
      const resp = await fetch(KATEX_CSS_CDN);
      css = await resp.text();
      await FileSystem.writeAsStringAsync(cssDest, css, { encoding: FileSystem.EncodingType.UTF8 });
    } else {
      css = await FileSystem.readAsStringAsync(cssDest, { encoding: FileSystem.EncodingType.UTF8 });
    }

    const fontNames = new Set<string>();
    css.replace(/url\(fonts\/([^)]+)\)/g, (_, name) => { fontNames.add(name); return _; });

    const total = fontNames.size + 1;
    let done = 1;
    if (onProgress) onProgress(done, total);

    for (const name of fontNames) {
      const fontDest = fontsDir + name;
      const fontInfo = await FileSystem.getInfoAsync(fontDest);
      if (!fontInfo.exists) {
        try { await FileSystem.downloadAsync(KATEX_FONTS_CDN + name, fontDest); } catch {}
      }
      done++;
      if (onProgress) onProgress(done, total);
    }
    cachedKatexCssUrl = cssDest;
    return done;
  } catch { return 0; }
}

export function katexStyleTag(): string {
  if (cachedKatexCssUrl) {
    const url = cachedKatexCssUrl.startsWith('/') ? 'file://' + cachedKatexCssUrl : cachedKatexCssUrl;
    return `<link rel="stylesheet" href="${url}" />`;
  }
  return `<link rel="stylesheet" href="${KATEX_CSS_CDN}" />`;
}

// --- Generic cache service factory ---

function createCacheService(cdnUrl: string, cacheFile: string): {
  init: (onProgress?: (done: number, total: number) => void) => Promise<number>;
  getUrl: () => string;
} {
  let cachedUrl: string | null = null;

  async function init(onProgress?: (done: number, total: number) => void): Promise<number> {
    try {
      const dest = CACHE_DIR + cacheFile;
      const info = await FileSystem.getInfoAsync(dest);
      if (!info.exists) {
        const result = await FileSystem.downloadAsync(cdnUrl, dest);
        if (result.status !== 200) return 0;
      }
      if (onProgress) onProgress(1, 1);
      cachedUrl = dest;
      return 1;
    } catch { return 0; }
  }

  function getUrl(): string {
    if (cachedUrl){
      return cachedUrl.startsWith('/') ? 'file://' + cachedUrl : cachedUrl;
    }
    return cdnUrl;
  }

  return { init, getUrl };
}

// --- Resource definitions ---

export const RESOURCES: CacheResource[] = [
  {
    key: 'mermaid', name: 'Mermaid',
    desc: 'Renders flowcharts, sequence diagrams, and more from code blocks.',
    cdnUrl: 'https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.min.js',
    cacheFile: 'mermaid.min.js', totalFiles: 1, initFn: null!,
  },
  {
    key: 'katex', name: 'KaTeX',
    desc: 'Renders mathematical formulas, chemical equations, and scientific notation.',
    cdnUrl: KATEX_CSS_CDN, cacheFile: 'katex/katex.min.css',
    totalFiles: 22, initFn: initKatexCache,
  },
  {
    key: 'echarts', name: 'ECharts',
    desc: 'Renders interactive charts (bar, pie, line) from JSON configuration.',
    cdnUrl: 'https://cdn.jsdelivr.net/npm/echarts@5/dist/echarts.min.js',
    cacheFile: 'echarts.min.js', totalFiles: 1, initFn: null!,
  },
  {
    key: 'dot', name: 'Graphviz',
    desc: 'Renders directed/undirected graphs using DOT language.',
    cdnUrl: 'https://cdn.jsdelivr.net/npm/@viz-js/viz@3/lib/viz-standalone.js',
    cacheFile: 'viz-standalone.js', totalFiles: 1, initFn: null!,
  },
  {
    key: 'abc', name: 'ABC Music',
    desc: 'Renders musical staff notation from ABC text format.',
    cdnUrl: 'https://cdn.jsdelivr.net/npm/abcjs@6/dist/abcjs-basic-min.js',
    cacheFile: 'abcjs-basic-min.js', totalFiles: 1, initFn: null!,
  },
];

// Create cache services for single-file resources
const mermaidSvc = createCacheService(RESOURCES[0].cdnUrl, RESOURCES[0].cacheFile);
const echartsSvc = createCacheService(RESOURCES[2].cdnUrl, RESOURCES[2].cacheFile);
const graphvizSvc = createCacheService(RESOURCES[3].cdnUrl, RESOURCES[3].cacheFile);
const abcjsSvc = createCacheService(RESOURCES[4].cdnUrl, RESOURCES[4].cacheFile);

RESOURCES[0].initFn = mermaidSvc.init;
RESOURCES[2].initFn = echartsSvc.init;
RESOURCES[3].initFn = graphvizSvc.init;
RESOURCES[4].initFn = abcjsSvc.init;

// Exports
export { initKatexCache };
export const initMermaidCache = mermaidSvc.init;
export const initEchartsCache = echartsSvc.init;
export const initGraphvizCache = graphvizSvc.init;
export const initAbcjsCache = abcjsSvc.init;
export const mermaidUrl = mermaidSvc.getUrl;
export const echartsUrl = echartsSvc.getUrl;
export const graphvizUrl = graphvizSvc.getUrl;
export const abcjsUrl = abcjsSvc.getUrl;

export const resourceInitMap: Record<string, (onProgress?: (done: number, total: number) => void) => Promise<number>> = {
  mermaid: initMermaidCache, katex: initKatexCache, echarts: initEchartsCache,
  dot: initGraphvizCache, abc: initAbcjsCache,
};
