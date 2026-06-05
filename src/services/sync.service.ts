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

/** Normalize URI for comparison — decode URI components */
function normUri(uri: string): string {
  try { return decodeURIComponent(uri); }
  catch { return uri; }
}

/** Recursively scan for .md files */
async function scanAllFiles(dirUri: string): Promise<FileInfo[]> {
  const results: FileInfo[] = [];
  const entries = await scanDirectory(dirUri);
  for (const f of entries) {
    if (f.isDirectory) {
      const subUri = f.uri.endsWith('/') ? f.uri : f.uri + '/';
      const sub = await scanAllFiles(subUri);
      results.push(...sub);
    } else {
      results.push(f);
    }
  }
  return results;
}

/** Full sync: compare local vs remote, upload/download as needed */
export async function syncNow(cfg: WebDAVConfig, enabledUris: Set<string>): Promise<{ uploaded: number; downloaded: number; conflicts: number; skipped: number }> {
  const root = await ensureMobmarkDir();
  const localFiles = await scanAllFiles(root);
  const enabledNorm = new Set([...enabledUris].map(normUri));
  const syncedFiles = localFiles.filter(f => !f.isDirectory && f.name.endsWith('.md') && enabledNorm.has(normUri(f.uri)));
  const remoteFiles = await listRemoteFiles(cfg);
  const index = await loadIndex();

  const result = { uploaded: 0, downloaded: 0, conflicts: 0, skipped: 0 };
  const remoteMap = new Map(remoteFiles.map(f => [f.path, f]));

  // Compute relative path from root
  function relPath(fileUri: string): string {
    return fileUri.replace(root, '').replace(/^\//, '');
  }

  // Deduplicate: skip files with same relPath (keep first)
  const seenPaths = new Set<string>();
  const deduped: FileInfo[] = [];
  for (const f of syncedFiles) {
    const rp = relPath(f.uri);
    if (seenPaths.has(rp)) { result.skipped++; continue; }
    seenPaths.add(rp);
    deduped.push(f);
  }

  // Check local files: upload new/changed, handle conflicts
  for (const f of deduped) {
    const rp = relPath(f.uri);
    const entry = index[rp];
    const remote = remoteMap.get(rp);
    const localMtime = f.lastModified;

    if (!remote) {
      const ok = await uploadFile(cfg, f.uri, rp);
      if (ok) {
        index[rp] = { path: rp, localMtime, remoteMtime: Date.now() };
        result.uploaded++;
      } else {
        await addOfflineAction({ action: 'upload', path: rp, timestamp: Date.now() });
      }
    } else if (entry && localMtime > entry.localMtime && remote.lastModified > entry.remoteMtime) {
      const content = await readFile(f.uri);
      const conflictName = f.name.replace(/\.md$/, '_conflict.md');
      await writeFile(f.uri.substring(0, f.uri.lastIndexOf('/') + 1) + conflictName, content);
      result.conflicts++;
      index[rp] = { path: rp, localMtime, remoteMtime: remote.lastModified, remoteEtag: remote.etag };
    } else if (!entry || localMtime > entry.localMtime) {
      const ok = await uploadFile(cfg, f.uri, rp);
      if (ok) {
        index[rp] = { path: rp, localMtime, remoteMtime: remote.lastModified, remoteEtag: remote.etag };
        result.uploaded++;
      } else {
        await addOfflineAction({ action: 'upload', path: rp, timestamp: Date.now() });
      }
    } else if (remote.lastModified > entry.remoteMtime) {
      const ok = await downloadFile(cfg, rp, f.uri);
      if (ok) {
        index[rp] = { path: rp, localMtime: remote.lastModified, remoteMtime: remote.lastModified, remoteEtag: remote.etag };
        result.downloaded++;
      } else {
        await addOfflineAction({ action: 'download', path: rp, timestamp: Date.now() });
      }
    }
  }

  // Check remote files not in local → download
  const localPaths = new Set(syncedFiles.map(f => relPath(f.uri)));
  for (const r of remoteFiles) {
    if (!r.path.endsWith('.md')) continue;
    if (localPaths.has(r.path)) continue;
    const entry = index[r.path];
    if (!entry || r.lastModified > entry.remoteMtime) {
      const localUri = root + r.path;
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
