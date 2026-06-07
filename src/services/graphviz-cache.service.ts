// src/services/graphviz-cache.service.ts
// Downloads viz-standalone.js to local cache for DOT/Graphviz rendering

import * as FileSystem from 'expo-file-system/legacy';

const VIZ_CDN = 'https://cdn.jsdelivr.net/npm/@viz-js/viz@3/lib/viz-standalone.js';
const CACHE_FILENAME = 'viz-standalone.js';

let cachedUrl: string | null = null;

export async function initGraphvizCache(onProgress?: (done: number, total: number) => void): Promise<number> {
  try {
    const dest = FileSystem.cacheDirectory + CACHE_FILENAME;
    const info = await FileSystem.getInfoAsync(dest);
    if (!info.exists) {
      const result = await FileSystem.downloadAsync(VIZ_CDN, dest);
      if (result.status !== 200) return 0;
    }
    if (onProgress) onProgress(1, 1);
    cachedUrl = dest;
    return 1;
  } catch { return 0; }
}

export function graphvizUrl(): string {
  return cachedUrl || VIZ_CDN;
}
