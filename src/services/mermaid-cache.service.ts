// src/services/mermaid-cache.service.ts
// Downloads mermaid.min.js to local cache for offline use
// On every startup: verifies file present, downloads if missing

import * as FileSystem from 'expo-file-system/legacy';

const MERMAID_CDN = 'https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.min.js';
const CACHE_FILENAME = 'mermaid.min.js';

let cachedUrl: string | null = null;

/** Init or verify cache. Calls onProgress(done, total) when download occurs. */
export async function initMermaidCache(onProgress?: (done: number, total: number) => void): Promise<number> {
  try {
    const dest = FileSystem.cacheDirectory + CACHE_FILENAME;
    const info = await FileSystem.getInfoAsync(dest);
    if (!info.exists) {
      const result = await FileSystem.downloadAsync(MERMAID_CDN, dest);
      if (result.status !== 200) return 0;
    }
    if (onProgress) onProgress(1, 1);
    cachedUrl = dest;
    return 1;
  } catch { return 0; }
}

/** Returns script URL: local cache if available, otherwise CDN */
export function mermaidUrl(): string {
  return cachedUrl || MERMAID_CDN;
}
