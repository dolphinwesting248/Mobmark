// src/services/abcjs-cache.service.ts
// Downloads abcjs-basic-min.js to local cache for ABC music notation rendering

import * as FileSystem from 'expo-file-system/legacy';

const ABCJS_CDN = 'https://cdn.jsdelivr.net/npm/abcjs@6/dist/abcjs-basic-min.js';
const CACHE_FILENAME = 'abcjs-basic-min.js';

let cachedUrl: string | null = null;

export async function initAbcjsCache(onProgress?: (done: number, total: number) => void): Promise<number> {
  try {
    const dest = FileSystem.cacheDirectory + CACHE_FILENAME;
    const info = await FileSystem.getInfoAsync(dest);
    if (!info.exists) {
      const result = await FileSystem.downloadAsync(ABCJS_CDN, dest);
      if (result.status !== 200) return 0;
    }
    if (onProgress) onProgress(1, 1);
    cachedUrl = dest;
    return 1;
  } catch { return 0; }
}

export function abcjsUrl(): string {
  return cachedUrl || ABCJS_CDN;
}
