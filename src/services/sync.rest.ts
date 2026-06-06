// src/services/sync.rest.ts

import { SyncProvider } from './sync.provider';
import { RestSyncConfig } from '../types';

function baseUrl(cfg: RestSyncConfig): string {
  return cfg.url.endsWith('/') ? cfg.url : cfg.url + '/';
}

async function restFetch(cfg: RestSyncConfig, path: string, options: RequestInit = {}): Promise<Response> {
  const url = baseUrl(cfg) + path;
  return fetch(url, {
    ...options,
    headers: {
      Authorization: 'Bearer ' + cfg.token,
      'Content-Type': 'application/json; charset=utf-8',
      ...options.headers,
    },
  });
}

export function createRestProvider(cfg: RestSyncConfig): SyncProvider {
  return {
    type: 'rest',

    listFiles: async (dirPath = '') => {
      try {
        const q = dirPath ? `?dir=${encodeURIComponent(dirPath)}&recursive=true` : '?recursive=true';
        const resp = await restFetch(cfg, `api/files${q}`);
        if (!resp.ok) return [];
        return await resp.json();
      } catch {
        return [];
      }
    },

    downloadFile: async (remotePath, localUri) => {
      try {
        const resp = await restFetch(cfg, `api/files/${remotePath}`, { method: 'GET' });
        if (!resp.ok) return false;
        const text = await resp.text();
        const FileSystem = require('expo-file-system/legacy');
        await FileSystem.writeAsStringAsync(localUri, text, { encoding: FileSystem.EncodingType.UTF8 });
        return true;
      } catch {
        return false;
      }
    },

    uploadFile: async (localUri, remotePath) => {
      try {
        const FileSystem = require('expo-file-system/legacy');
        const content = await FileSystem.readAsStringAsync(localUri, { encoding: FileSystem.EncodingType.UTF8 });
        const resp = await restFetch(cfg, `api/files/${remotePath}`, {
          method: 'PUT',
          body: content,
          headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
        });
        return resp.ok;
      } catch {
        return false;
      }
    },

    createDir: async (dirPath) => {
      try {
        const resp = await restFetch(cfg, `api/files/${dirPath}`, { method: 'MKCOL' });
        return resp.ok;
      } catch {
        return false;
      }
    },

    deleteFile: async (remotePath) => {
      try {
        const resp = await restFetch(cfg, `api/files/${remotePath}`, { method: 'DELETE' });
        return resp.ok;
      } catch {
        return false;
      }
    },

    testConnection: async () => {
      try {
        const resp = await restFetch(cfg, 'api/files');
        return resp.ok;
      } catch {
        return false;
      }
    },
  };
}
