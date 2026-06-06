// src/services/sync.provider.ts

import { RemoteFile, SyncProviderType } from '../types';

export interface SyncProvider {
  type: SyncProviderType;
  listFiles(dirPath?: string): Promise<RemoteFile[]>;
  downloadFile(remotePath: string, localUri: string): Promise<boolean>;
  uploadFile(localUri: string, remotePath: string): Promise<boolean>;
  createDir(dirPath: string): Promise<boolean>;
  deleteFile(remotePath: string): Promise<boolean>;
  testConnection(): Promise<boolean>;
}
