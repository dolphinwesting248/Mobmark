// src/services/file.service.ts

import * as FileSystem from 'expo-file-system/legacy';
import { FileInfo } from '../types';

const MOBMARK_DIR = `${FileSystem.documentDirectory}mobmark/`;

/** Ensure the mobmark directory exists */
export async function ensureMobmarkDir(): Promise<string> {
  const dirInfo = await FileSystem.getInfoAsync(MOBMARK_DIR);
  if (!dirInfo.exists) {
    await FileSystem.makeDirectoryAsync(MOBMARK_DIR, { intermediates: true });
  }
  return MOBMARK_DIR;
}

/** Scan a directory for .md files (flat, non-recursive) */
export async function scanDirectory(dirUri: string): Promise<FileInfo[]> {
  await ensureDir(dirUri);
  const entries = await FileSystem.readDirectoryAsync(dirUri);
  const mdFiles: FileInfo[] = [];

  for (const name of entries) {
    if (!name.endsWith('.md')) continue;
    const uri = `${dirUri}${name}`;
    const info = await FileSystem.getInfoAsync(uri);
    if (info.exists && !info.isDirectory) {
      mdFiles.push({
        uri,
        name,
        size: info.size ?? 0,
        lastModified: info.modificationTime ?? 0,
      });
    }
  }

  return mdFiles.sort((a, b) => a.name.localeCompare(b.name));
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

/** Create a new empty .md file */
export async function createFile(dirUri: string, name: string): Promise<FileInfo> {
  const base = (name.endsWith('.md') ? name.slice(0, -3) : name) || 'note';
  const safeName = `${base}_${timestampSuffix()}.md`;
  const uri = `${dirUri}${safeName}`;
  await writeFile(uri, '');
  return { uri, name: safeName, size: 0, lastModified: Date.now() };
}

/** Delete a file */
export async function deleteFile(uri: string): Promise<void> {
  await FileSystem.deleteAsync(uri, { idempotent: true });
}

/** Rename a file, returns new FileInfo */
export async function renameFile(uri: string, newName: string): Promise<FileInfo> {
  const safeName = newName.endsWith('.md') ? newName : `${newName}.md`;
  const dir = uri.substring(0, uri.lastIndexOf('/') + 1);
  const newUri = `${dir}${safeName}`;

  const existing = await FileSystem.getInfoAsync(newUri);
  if (existing.exists) {
    throw new Error('FILE_EXISTS');
  }

  await FileSystem.moveAsync({ from: uri, to: newUri });
  return { uri: newUri, name: safeName, size: 0, lastModified: Date.now() };
}

/** Generate timestamp suffix for unique filenames */
export function timestampSuffix(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

/** Import a file from an external URI into the mobmark directory */
export async function importFile(externalUri: string, originalName: string): Promise<FileInfo> {
  await ensureMobmarkDir();
  const base = originalName.replace(/\.md$/i, '');
  const safeName = `${base}_${timestampSuffix()}.md`;
  const destUri = `${MOBMARK_DIR}${safeName}`;
  await FileSystem.copyAsync({ from: externalUri, to: destUri });
  const info = await FileSystem.getInfoAsync(destUri, { size: true } as any);
  return { uri: destUri, name: safeName, size: (info as any).size ?? 0, lastModified: Date.now() };
}

/** Format relative time for display */
export function formatRelativeTime(timestamp: number): string {
  const diff = Date.now() - timestamp;
  const mins = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days < 7) return `${days}d ago`;
  const d = new Date(timestamp);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

/** Format file size for display */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
}

async function ensureDir(dirUri: string): Promise<void> {
  const info = await FileSystem.getInfoAsync(dirUri);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(dirUri, { intermediates: true });
  }
}
