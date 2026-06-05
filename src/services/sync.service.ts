// src/services/sync.service.ts

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import { listRemoteFilesRecursive, downloadFile, uploadFile, mkcol, WebDAVConfig, RemoteFile } from './webdav.service';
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

/** Get relative path from mobmark root */
function relPath(fileUri: string, root: string): string {
  const r = root.replace(/\/$/, '');
  const f = fileUri.replace(r, '').replace(/^\//, '');
  return f;
}

export interface SyncResult {
  uploaded: string[];
  downloaded: string[];
  conflicts: string[];
}

type ProgressFn = (current: number, total: number, fileName: string) => void;

/** Push local enabled files to remote — upload only */
export async function pushToRemote(cfg: WebDAVConfig, enabledUris: Set<string>, onProgress?: ProgressFn): Promise<SyncResult> {
  const root = await ensureMobmarkDir();
  const localFiles = await scanAllFiles(root);
  const enabledNorm = new Set([...enabledUris].map(normUri));
  const syncedFiles = localFiles.filter(f => !f.isDirectory && f.name.endsWith('.md') && enabledNorm.has(normUri(f.uri)));
  const remoteFiles = await listRemoteFilesRecursive(cfg);
  const index = await loadIndex();

  const result: SyncResult = { uploaded: [], downloaded: [], conflicts: [] };
  const remoteMap = new Map(remoteFiles.map(f => [f.path, f]));
  const createdDirs = new Set<string>();

  let idx = 0;
  const total = syncedFiles.length;
  for (const f of syncedFiles) {
    idx++;
    onProgress?.(idx, total, relPath(f.uri, root));
    const rp = relPath(f.uri, root);
    const entry = index[rp];
    const remote = remoteMap.get(rp);
    const localMtime = f.lastModified;

    const dir = rp.includes('/') ? rp.substring(0, rp.lastIndexOf('/')) : '';
    if (dir && !createdDirs.has(dir)) {
      await mkcol(cfg, dir);
      createdDirs.add(dir);
    }

    if (entry && localMtime > entry.localMtime && remote && remote.lastModified > entry.remoteMtime) {
      const conflictRp = rp.replace(/\.md$/, '_conflict.md');
      const ok = await uploadFile(cfg, f.uri, conflictRp);
      if (ok) {
        index[rp] = { path: rp, localMtime, remoteMtime: remote.lastModified, remoteEtag: remote.etag };
        result.conflicts.push(rp + ' → ' + conflictRp);
      }
    } else if (!entry || localMtime > entry.localMtime) {
      const ok = await uploadFile(cfg, f.uri, rp);
      if (ok) {
        index[rp] = { path: rp, localMtime, remoteMtime: remote ? remote.lastModified : Date.now(), remoteEtag: remote?.etag };
        result.uploaded.push(rp);
      } else {
        await addOfflineAction({ action: 'upload', path: rp, timestamp: Date.now() });
      }
    }
  }

  await saveIndex(index);
  return result;
}

/** Pull remote files not present locally (or newer) */
export async function pullFromRemote(cfg: WebDAVConfig, onProgress?: ProgressFn): Promise<SyncResult> {
  const root = await ensureMobmarkDir();
  const localFiles = await scanAllFiles(root);
  const remoteFiles = await listRemoteFilesRecursive(cfg);
  const index = await loadIndex();
  const localSet = new Set(localFiles.map(f => relPath(f.uri, root)));

  const result: SyncResult = { uploaded: [], downloaded: [], conflicts: [] };
  let idx = 0;
  const total = remoteFiles.length;
  for (const r of remoteFiles) {
    idx++;
    onProgress?.(idx, total, r.path);
    const existsLocally = localSet.has(r.path);
    const entry = index[r.path];
    // Download if: not local, OR remote is newer than last pull
    if (existsLocally && entry && r.lastModified <= entry.remoteMtime) continue;
    const dir = r.path.includes('/') ? r.path.substring(0, r.path.lastIndexOf('/')) : '';
    const localDir = dir ? root.replace(/\/$/, '') + '/' + dir : root.replace(/\/$/, '');
    try { await FileSystem.makeDirectoryAsync(localDir, { intermediates: true }); } catch {}
    const localUri = localDir + '/' + r.path.split('/').pop()!;
    const ok = await downloadFile(cfg, r.path, localUri);
    if (ok) {
      index[r.path] = { path: r.path, localMtime: r.lastModified, remoteMtime: r.lastModified, remoteEtag: r.etag };
      result.downloaded.push(r.path);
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
