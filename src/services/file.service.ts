// src/services/file.service.ts

import * as FileSystem from 'expo-file-system/legacy';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { FileInfo } from '../types';

const MOBMARK_DIR = `${FileSystem.documentDirectory}mobmark/`;
const EXTERNAL_REFS_KEY = 'mobmark_external_refs';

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

// --- External file references (content:// URIs from document picker) ---

/** Load all external file refs from storage */
export async function loadExternalRefs(): Promise<FileInfo[]> {
  const raw = await AsyncStorage.getItem(EXTERNAL_REFS_KEY);
  if (!raw) return [];
  return (JSON.parse(raw) as FileInfo[]).map((f) => ({ ...f, isExternal: true }));
}

/** Save an external file ref (dedupe by URI) */
export async function saveExternalRef(ref: FileInfo): Promise<void> {
  const refs = await loadExternalRefs();
  const existing = refs.findIndex((r) => r.uri === ref.uri);
  if (existing >= 0) refs.splice(existing, 1);
  refs.unshift({ ...ref, isExternal: true });
  await AsyncStorage.setItem(EXTERNAL_REFS_KEY, JSON.stringify(refs));
}

/** Remove an external file ref by URI */
export async function removeExternalRef(uri: string): Promise<void> {
  const refs = await loadExternalRefs();
  const filtered = refs.filter((r) => r.uri !== uri);
  await AsyncStorage.setItem(EXTERNAL_REFS_KEY, JSON.stringify(filtered));
}
