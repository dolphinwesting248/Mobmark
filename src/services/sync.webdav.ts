// src/services/sync.webdav.ts

import { SyncProvider } from './sync.provider';
import {
  WebDAVConfig,
  listRemoteFilesRecursive,
  downloadFile,
  uploadFile,
  mkcol,
  deleteRemoteFile,
  testConnection,
} from './webdav.service';

export function createWebDAVProvider(cfg: WebDAVConfig): SyncProvider {
  return {
    type: 'webdav',
    listFiles: (dirPath) => listRemoteFilesRecursive(cfg, dirPath),
    downloadFile: (rp, lu) => downloadFile(cfg, rp, lu),
    uploadFile: (lu, rp) => uploadFile(cfg, lu, rp),
    createDir: (dp) => mkcol(cfg, dp),
    deleteFile: (rp) => deleteRemoteFile(cfg, rp),
    testConnection: () => testConnection(cfg),
  };
}
