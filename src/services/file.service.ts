// src/services/file.service.ts

import * as FileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';
import { FileInfo } from '../types';

const MOBMARK_DIR = Platform.OS === 'android'
  ? 'file:///storage/emulated/0/Mobmark/'
  : `${FileSystem.documentDirectory}mobmark/`;

/** Ensure the mobmark directory exists */
export async function ensureMobmarkDir(): Promise<string> {
  const dirInfo = await FileSystem.getInfoAsync(MOBMARK_DIR);
  if (!dirInfo.exists) {
    await FileSystem.makeDirectoryAsync(MOBMARK_DIR, { intermediates: true });
  }
  return MOBMARK_DIR;
}

/** Scan a directory for .md files and subfolders (flat, non-recursive) */
export async function scanDirectory(dirUri: string): Promise<FileInfo[]> {
  await ensureDir(dirUri);
  const entries = await FileSystem.readDirectoryAsync(dirUri);
  const items: FileInfo[] = [];

  for (const name of entries) {
    const uri = `${dirUri}${name}`;
    const info = await FileSystem.getInfoAsync(uri);
    if (!info.exists) continue;

    if (info.isDirectory) {
      items.push({ uri, name, size: 0, lastModified: 0, isDirectory: true });
    } else if (name.endsWith('.md')) {
      items.push({
        uri,
        name,
        size: info.size ?? 0,
        lastModified: (info.modificationTime ?? 0) * 1000,
      });
    }
  }

  // Folders first, then alphabetical
  return items.sort((a, b) => {
    if (a.isDirectory && !b.isDirectory) return -1;
    if (!a.isDirectory && b.isDirectory) return 1;
    return a.name.localeCompare(b.name);
  });
}

/** Read file content as UTF-8 string */
export async function readFile(uri: string): Promise<string> {
  const info = await FileSystem.getInfoAsync(uri);
  if (!info.exists) {
    throw new Error('FILE_NOT_FOUND');
  }
  return FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.UTF8 });
}

/** Write string content to file */
export async function writeFile(uri: string, content: string): Promise<void> {
  await FileSystem.writeAsStringAsync(uri, content, {
    encoding: FileSystem.EncodingType.UTF8,
  });
}

/** Create a new folder */
export async function createFolder(dirUri: string, name: string): Promise<FileInfo> {
  const uri = `${dirUri}${name}/`;
  const existing = await FileSystem.getInfoAsync(uri);
  if (existing.exists) throw new Error('FILE_EXISTS');
  await FileSystem.makeDirectoryAsync(uri);
  return { uri, name, size: 0, lastModified: Date.now(), isDirectory: true };
}

/** Create a new empty .md file */
export async function createFile(dirUri: string, name: string): Promise<FileInfo> {
  const safeName = name.endsWith('.md') ? name : `${name}.md`;
  const uri = `${dirUri}${safeName}`;

  const existing = await FileSystem.getInfoAsync(uri);
  if (existing.exists) {
    throw new Error('FILE_EXISTS');
  }

  await writeFile(uri, '');
  return { uri, name: safeName, size: 0, lastModified: Date.now() };
}

/** Delete a file */
export async function deleteFile(uri: string): Promise<void> {
  await FileSystem.deleteAsync(uri, { idempotent: true });
  // Also delete AI session sidecar if exists
  const sidecar = uri.replace(/\.md$/, '.md.ai.json');
  try { await FileSystem.deleteAsync(sidecar, { idempotent: true }); } catch {}
}

/** Move a file or folder to a target directory */
export async function moveFile(sourceUri: string, targetDir: string): Promise<void> {
  const name = sourceUri.replace(/\/$/, '').split('/').pop()!;
  const dir = targetDir.endsWith('/') ? targetDir : targetDir + '/';
  const destUri = `${dir}${name}`;
  const existing = await FileSystem.getInfoAsync(destUri);
  if (existing.exists) throw new Error('FILE_EXISTS');
  await FileSystem.moveAsync({ from: sourceUri, to: destUri });
  // Also move AI session sidecar if exists
  if (sourceUri.endsWith('.md')) {
    const srcSidecar = sourceUri.replace(/\.md$/, '.md.ai.json');
    const dstSidecar = destUri.replace(/\.md$/, '.md.ai.json');
    try { await FileSystem.moveAsync({ from: srcSidecar, to: dstSidecar }); } catch {}
  }
}

export interface FolderEntry {
  uri: string;
  name: string;
  path: string;
}

export interface SearchEntry {
  uri: string;
  name: string;
  path: string;    // relative from mobmark root
  isDirectory: boolean;
  parentDir: string; // parent folder URI (to navigate to)
}

/** Recursively scan all folders and .md files matching a query */
export async function searchItems(rootDir: string, baseDir: string, query: string): Promise<SearchEntry[]> {
  const results: SearchEntry[] = [];
  const q = query.toLowerCase();
  await searchRecursive(rootDir, baseDir, '', q, results);
  return results.slice(0, 50); // cap results
}

async function searchRecursive(dirUri: string, baseDir: string, relPath: string, q: string, results: SearchEntry[]) {
  const entries = await FileSystem.readDirectoryAsync(dirUri);
  for (const name of entries) {
    const uri = `${dirUri}${name}`;
    const info = await FileSystem.getInfoAsync(uri);
    if (!info.exists) continue;
    if (name.toLowerCase().includes(q)) {
      results.push({
        uri,
        name,
        path: relPath ? `${relPath}/${name}` : name,
        isDirectory: info.isDirectory,
        parentDir: dirUri,
      });
    }
    if (info.isDirectory) {
      await searchRecursive(`${uri}/`, baseDir, relPath ? `${relPath}/${name}` : name, q, results);
    }
  }
}

/** Recursively scan all folders under a directory */
export async function scanFoldersRecursive(rootDir: string, baseDir: string): Promise<FolderEntry[]> {
  const results: FolderEntry[] = [];
  await collectFolders(rootDir, baseDir, results);
  return results;
}

async function collectFolders(dirUri: string, baseDir: string, results: FolderEntry[]) {
  const entries = await FileSystem.readDirectoryAsync(dirUri);
  for (const name of entries) {
    const uri = `${dirUri}${name}`;
    const info = await FileSystem.getInfoAsync(uri);
    if (info.exists && info.isDirectory) {
      const relativePath = uri.replace(baseDir, '').replace(/\/$/, '');
      results.push({ uri, name: relativePath || name, path: relativePath });
      await collectFolders(`${uri}/`, baseDir, results);
    }
  }
}

/** Rename a file or folder, returns new FileInfo */
export async function renameFile(uri: string, newName: string, isDirectory?: boolean): Promise<FileInfo> {
  const safeName = isDirectory ? newName : (newName.endsWith('.md') ? newName : `${newName}.md`);
  const dir = uri.substring(0, uri.lastIndexOf('/') + 1);
  const newUri = `${dir}${safeName}`;

  const existing = await FileSystem.getInfoAsync(newUri);
  if (existing.exists) {
    throw new Error('FILE_EXISTS');
  }

  await FileSystem.moveAsync({ from: uri, to: newUri });
  // Also rename AI session sidecar if exists
  if (uri.endsWith('.md')) {
    const srcSidecar = uri.replace(/\.md$/, '.md.ai.json');
    const dstSidecar = newUri.replace(/\.md$/, '.md.ai.json');
    try { await FileSystem.moveAsync({ from: srcSidecar, to: dstSidecar }); } catch {}
  }
  return { uri: newUri, name: safeName, size: 0, lastModified: Date.now(), isDirectory };
}

/** Format file size for display */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
}

/** Format timestamp as relative time for display */
export function formatRelativeTime(ts: number): string {
  const now = Date.now();
  const diff = now - ts;
  const sec = Math.floor(diff / 1000);
  if (sec < 60) return 'just now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  const d = new Date(ts);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

/** Import a file from sourceUri into targetDir, handling name conflicts */
export async function importFile(sourceUri: string, targetDir: string, baseName: string): Promise<FileInfo> {
  await ensureDir(targetDir);

  let name = baseName.endsWith('.md') ? baseName : `${baseName}.md`;
  let uri = `${targetDir}${name}`;

  // If name exists, append (1), (2), etc.
  let counter = 1;
  while (true) {
    const info = await FileSystem.getInfoAsync(uri);
    if (!info.exists) break;
    const stem = name.replace(/\.md$/, '');
    uri = `${targetDir}${stem} (${counter}).md`;
    counter++;
  }

  // Read via fetch — handles content:// URIs that FileSystem legacy can't touch
  const response = await fetch(sourceUri);
  const content = await response.text();
  await FileSystem.writeAsStringAsync(uri, content, {
    encoding: FileSystem.EncodingType.UTF8,
  });
  const info = await FileSystem.getInfoAsync(uri) as any;
  return { uri, name: uri.split('/').pop() ?? name, size: info.size ?? 0, lastModified: (info.modificationTime ?? 0) * 1000 || Date.now() };
}

/** Copy file to cache dir and return a shareable URI */
export async function getShareableUri(sourceUri: string): Promise<string> {
  const cacheDir = FileSystem.cacheDirectory + 'share/';
  await ensureDir(cacheDir);
  const name = sourceUri.split('/').pop() ?? 'file.md';
  const destUri = cacheDir + name;
  // Overwrite stale cached copy
  await FileSystem.copyAsync({ from: sourceUri, to: destUri });
  return destUri;
}

interface RecentEntry { uri: string; name: string; time: number; }

let recentCache: RecentEntry[] | null = null;

const RECENT_KEY = 'mobmark_recent';

/** Load recent files from storage */
export async function loadRecentFiles(): Promise<RecentEntry[]> {
  if (recentCache) return recentCache;
  try {
    const AsyncStorage = require('@react-native-async-storage/async-storage').default;
    const raw = await AsyncStorage.getItem(RECENT_KEY);
    recentCache = raw ? JSON.parse(raw) : [];
    return recentCache!;
  } catch { return []; }
}

/** Add a file to recent list */
export async function addRecentFile(uri: string, name: string) {
  try {
    const list = await loadRecentFiles();
    const filtered = list.filter(e => e.uri !== uri);
    filtered.unshift({ uri, name, time: Date.now() });
    recentCache = filtered.slice(0, 15);
    const AsyncStorage = require('@react-native-async-storage/async-storage').default;
    await AsyncStorage.setItem(RECENT_KEY, JSON.stringify(recentCache));
  } catch {}
}

/** Remove a file or folder (and its contents) from recent list */
export async function removeRecentFile(uri: string) {
  try {
    const list = await loadRecentFiles();
    const prefix = uri.endsWith('/') ? uri : uri + '/';
    recentCache = list.filter(e => e.uri !== uri && !e.uri.startsWith(prefix));
    const AsyncStorage = require('@react-native-async-storage/async-storage').default;
    await AsyncStorage.setItem(RECENT_KEY, JSON.stringify(recentCache));
  } catch {}
}

/** Update recent file entry when a file is renamed */
export async function updateRenamedFile(oldUri: string, newUri: string, newName: string) {
  try {
    const list = await loadRecentFiles();
    const idx = list.findIndex(e => e.uri === oldUri);
    if (idx !== -1) {
      list[idx] = { ...list[idx], uri: newUri, name: newName };
      recentCache = list;
      const AsyncStorage = require('@react-native-async-storage/async-storage').default;
      await AsyncStorage.setItem(RECENT_KEY, JSON.stringify(recentCache));
    }
  } catch {}
}

/** Clear all recent files */
export async function clearRecentFiles() {
  try {
    recentCache = [];
    const AsyncStorage = require('@react-native-async-storage/async-storage').default;
    await AsyncStorage.setItem(RECENT_KEY, '[]');
  } catch {}
}

async function ensureDir(dirUri: string): Promise<void> {
  const info = await FileSystem.getInfoAsync(dirUri);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(dirUri, { intermediates: true });
  }
}
