// src/services/echarts-cache.service.ts
// Downloads echarts.min.js to local cache for offline use

import * as FileSystem from 'expo-file-system/legacy';

const ECHARTS_CDN = 'https://cdn.jsdelivr.net/npm/echarts@5/dist/echarts.min.js';
const CACHE_FILENAME = 'echarts.min.js';

let cachedUrl: string | null = null;

/** Init or verify cache. Calls onProgress(done, total) when download occurs. */
export async function initEchartsCache(onProgress?: (done: number, total: number) => void): Promise<number> {
  try {
    const dest = FileSystem.cacheDirectory + CACHE_FILENAME;
    const info = await FileSystem.getInfoAsync(dest);
    if (!info.exists) {
      const result = await FileSystem.downloadAsync(ECHARTS_CDN, dest);
      if (result.status !== 200) return 0;
    }
    if (onProgress) onProgress(1, 1);
    cachedUrl = dest;
    return 1;
  } catch { return 0; }
}

/** Returns script URL: local cache if available, otherwise CDN */
export function echartsUrl(): string {
  return cachedUrl || ECHARTS_CDN;
}
