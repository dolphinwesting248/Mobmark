// src/services/sync.service.ts

import AsyncStorage from '@react-native-async-storage/async-storage';
import { listRemoteFiles, downloadFile, uploadFile, WebDAVConfig, RemoteFile } from './webdav.service';
import { scanDirectory, readFile, writeFile, ensureMobmarkDir } from './file.service';
import { FileInfo } from '../types';

const SYNC_INDEX_KEY = 'mobmark_sync_index';
const SYNC_OFFLINE_KEY = 'mobmark_sync_offline_queue';

interface SyncEntry {
  path: string;
  localMtime: number;
  remoteMtime: number;
  remoteEtag?: string;
}

type SyncIndex = Record<string, SyncEntry>;

interface OfflineAction {
  action: 'upload' | 'download';
  path: string;
  timestamp: number;
}

let cachedConfig: WebDAVConfig | null = null;

export function setSyncConfig(cfg: WebDAVConfig | null) {
  cachedConfig = cfg;
}

async function loadIndex(): Promise<SyncIndex> {
  try {
    const raw = await AsyncStorage.getItem(SYNC_INDEX_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch { return {}; }
}

async function saveIndex(idx: SyncIndex) {
  await AsyncStorage.setItem(SYNC_INDEX_KEY, JSON.stringify(idx));
}

async function addOfflineAction(act: OfflineAction) {
  const raw = await AsyncStorage.getItem(SYNC_OFFLINE_KEY);
  const q: OfflineAction[] = raw ? JSON.parse(raw) : [];
  q.push(act);
  await AsyncStorage.setItem(SYNC_OFFLINE_KEY, JSON.stringify(q));
}

async function popOfflineQueue(): Promise<OfflineAction[]> {
  const raw = await AsyncStorage.getItem(SYNC_OFFLINE_KEY);
  if (!raw) return [];
  await AsyncStorage.removeItem(SYNC_OFFLINE_KEY);
  return JSON.parse(raw) as OfflineAction[];
}

/** Normalize URI for comparison — strip trailing slash, decode URI components */
function normUri(uri: string): string {
  try { return decodeURIComponent(uri).replace(/\/$/, ''); }
  catch { return uri.replace(/\/$/, ''); }
}

/** Check if a file should be synced based on enabled URIs (file itself or parent folder enabled) */
function isSyncEnabled(fileUri: string, fileParentUri: string, enabledUris: Set<string>): boolean {
  const fNorm = normUri(fileUri);
  const pNorm = normUri(fileParentUri);
  for (const u of enabledUris) {
    const un = normUri(u);
    if (un === fNorm) return true;
    if (un === pNorm) return true;
  }
  return false;
}

/** Full sync: compare local vs remote, upload/download as needed */
export async function syncNow(cfg: WebDAVConfig, enabledUris: Set<string>): Promise<{ uploaded: number; downloaded: number; conflicts: number }> {
  const root = await ensureMobmarkDir();
  const localFiles = await scanDirectory(root);
  const syncedFiles = localFiles.filter(f => !f.isDirectory && f.name.endsWith('.md') && isSyncEnabled(f.uri, f.uri.substring(0, f.uri.lastIndexOf('/')), enabledUris));
  console.log('[sync] enabledUris:', [...enabledUris], 'total local:', localFiles.length, 'synced:', syncedFiles.length);
  const remoteFiles = await listRemoteFiles(cfg);
  console.log('[sync] remote files:', remoteFiles.length);
  const index = await loadIndex();

  const result = { uploaded: 0, downloaded: 0, conflicts: 0 };
  const remoteMap = new Map(remoteFiles.map(f => [f.path, f]));

  // Check local files: upload new/changed, handle conflicts
  for (const f of syncedFiles) {
    const entry = index[f.name];
    const remote = remoteMap.get(f.name);
    const localMtime = f.lastModified;

    if (!remote) {
      // New local file → upload
      const ok = await uploadFile(cfg, f.uri, f.name);
      if (ok) {
        index[f.name] = { path: f.name, localMtime, remoteMtime: Date.now() };
        result.uploaded++;
      } else {
        await addOfflineAction({ action: 'upload', path: f.name, timestamp: Date.now() });
      }
    } else if (entry && localMtime > entry.localMtime && remote.lastModified > entry.remoteMtime) {
      // Both changed → conflict
      const content = await readFile(f.uri);
      const conflictName = f.name.replace(/\.md$/, '_conflict.md');
      await writeFile(root + '/' + conflictName, content);
      // Download remote version
      const localUri = root + '/' + f.name.replace('.md', '_remote.md');
      const dlOk = await downloadFile(cfg, f.name, localUri);
      if (dlOk) {
        result.conflicts++;
        index[f.name] = { path: f.name, localMtime, remoteMtime: remote.lastModified, remoteEtag: remote.etag };
      }
    } else if (!entry || localMtime > entry.localMtime) {
      // Local changed → upload
      const ok = await uploadFile(cfg, f.uri, f.name);
      if (ok) {
        index[f.name] = { path: f.name, localMtime, remoteMtime: remote.lastModified, remoteEtag: remote.etag };
        result.uploaded++;
      } else {
        await addOfflineAction({ action: 'upload', path: f.name, timestamp: Date.now() });
      }
    } else if (remote.lastModified > entry.remoteMtime) {
      // Remote changed → download
      const localUri = root + '/' + f.name;
      const ok = await downloadFile(cfg, f.name, localUri);
      if (ok) {
        index[f.name] = { path: f.name, localMtime: remote.lastModified, remoteMtime: remote.lastModified, remoteEtag: remote.etag };
        result.downloaded++;
      } else {
        await addOfflineAction({ action: 'download', path: f.name, timestamp: Date.now() });
      }
    }
  }

  // Check remote files not in local → download
  for (const r of remoteFiles) {
    if (!r.path.endsWith('.md')) continue;
    if (localFiles.some(f => f.name === r.path)) continue;
    const entry = index[r.path];
    if (!entry || r.lastModified > entry.remoteMtime) {
      const localUri = root + '/' + r.path;
      const ok = await downloadFile(cfg, r.path, localUri);
      if (ok) {
        index[r.path] = { path: r.path, localMtime: r.lastModified, remoteMtime: r.lastModified, remoteEtag: r.etag };
        result.downloaded++;
      }
    }
  }

  await saveIndex(index);
  return result;
}

/** Process offline queue */
export async function processOfflineQueue(cfg: WebDAVConfig): Promise<number> {
  const queue = await popOfflineQueue();
  if (queue.length === 0) return 0;
  const root = await ensureMobmarkDir();
  let done = 0;
  for (const act of queue) {
    if (act.action === 'upload') {
      const ok = await uploadFile(cfg, root + '/' + act.path, act.path);
      if (ok) done++;
    }
  }
  return done;
}
