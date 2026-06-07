// src/services/katex-cache.service.ts
// Downloads katex.min.css + all font files to local cache for full offline use
// On every startup: verifies all files present, downloads any missing ones

import * as FileSystem from 'expo-file-system/legacy';

const KATEX_BASE = 'https://cdn.jsdelivr.net/npm/katex@0.17.0/dist/';
const KATEX_CSS_CDN = KATEX_BASE + 'katex.min.css';
const KATEX_FONTS_CDN = KATEX_BASE + 'fonts/';
const CACHE_DIR = FileSystem.cacheDirectory + 'katex/';

let cachedCssUrl: string | null = null;

function fontUrl(name: string): string {
  return KATEX_FONTS_CDN + name;
}

/** Init or verify cache. Calls onProgress(done, total) after each file. */
export async function initKatexCache(onProgress?: (done: number, total: number) => void): Promise<number> {
  try {
    const cssDest = CACHE_DIR + 'katex.min.css';
    const fontsDir = CACHE_DIR + 'fonts/';

    await FileSystem.makeDirectoryAsync(CACHE_DIR, { intermediates: true });
    await FileSystem.makeDirectoryAsync(fontsDir, { intermediates: true });

    // Download CSS
    let css: string;
    const cssInfo = await FileSystem.getInfoAsync(cssDest);
    if (!cssInfo.exists) {
      const resp = await fetch(KATEX_CSS_CDN);
      css = await resp.text();
      await FileSystem.writeAsStringAsync(cssDest, css, { encoding: FileSystem.EncodingType.UTF8 });
    } else {
      css = await FileSystem.readAsStringAsync(cssDest, { encoding: FileSystem.EncodingType.UTF8 });
    }

    // Extract font filenames from CSS
    const fontNames = new Set<string>();
    css.replace(/url\(fonts\/([^)]+)\)/g, (_, name) => {
      fontNames.add(name);
      return _;
    });

    const total = fontNames.size + 1; // CSS + all fonts
    let done = 1; // CSS already handled above
    if (onProgress) onProgress(done, total);

    for (const name of fontNames) {
      const fontDest = fontsDir + name;
      const fontInfo = await FileSystem.getInfoAsync(fontDest);
      if (!fontInfo.exists) {
        try { await FileSystem.downloadAsync(fontUrl(name), fontDest); } catch {}
      }
      done++;
      if (onProgress) onProgress(done, total);
    }

    cachedCssUrl = cssDest;
    return done;
  } catch { return 0; }
}

/** Returns stylesheet link tag: local cache if available, otherwise CDN */
export function katexStyleTag(): string {
  if (cachedCssUrl) {
    return `<link rel="stylesheet" href="${cachedCssUrl}" />`;
  }
  return `<link rel="stylesheet" href="${KATEX_CSS_CDN}" />`;
}
