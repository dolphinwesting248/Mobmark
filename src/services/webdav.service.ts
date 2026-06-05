// src/services/webdav.service.ts

import * as FileSystem from 'expo-file-system/legacy';

export interface WebDAVConfig {
  url: string;
  username: string;
  password: string;
}

export interface RemoteFile {
  path: string;
  lastModified: number;
  size: number;
  etag?: string;
}

function baseUrl(cfg: WebDAVConfig): string {
  return cfg.url.endsWith('/') ? cfg.url : cfg.url + '/';
}

function webdavUrl(cfg: WebDAVConfig, path: string): string {
  // Split path into segments, encode each segment, keep / as separator
  const segments = path.split('/').map(s => encodeURIComponent(s));
  return baseUrl(cfg) + segments.join('/');
}

async function webdavFetch(cfg: WebDAVConfig, path: string, options: RequestInit = {}): Promise<Response> {
  return fetch(webdavUrl(cfg, path), {
    ...options,
    headers: {
      Authorization: 'Basic ' + btoa(cfg.username + ':' + cfg.password),
      ...options.headers,
    },
  });
}

/** List all files in remote directory (non-recursive) */
export async function listRemoteFiles(cfg: WebDAVConfig): Promise<RemoteFile[]> {
  try {
    const resp = await fetch(baseUrl(cfg), {
      method: 'PROPFIND',
      headers: {
        Authorization: 'Basic ' + btoa(cfg.username + ':' + cfg.password),
        'Content-Type': 'application/xml; charset=utf-8',
        Depth: '1',
      },
    });
    if (!resp.ok) return [];
    const body = await resp.text();

    const files: RemoteFile[] = [];
    const respRegex = /<D:response>([\s\S]*?)<\/D:response>/g;
    let m: RegExpExecArray | null;
    while ((m = respRegex.exec(body)) !== null) {
      const entry = m[1];
      const href = /<D:href>([^<]+)<\/D:href>/.exec(entry)?.[1] || '';
      const name = decodeURIComponent(href.replace(/.*\/([^/]+)$/, '$1'));
      if (!name || name === decodeURIComponent((baseUrl(cfg)).replace(/.*\/([^/]+)\/$/, '$1'))) continue;
      const modStr = /<D:getlastmodified>([^<]+)<\/D:getlastmodified>/.exec(entry)?.[1];
      const sizeStr = /<D:getcontentlength>(\d+)<\/D:getcontentlength>/.exec(entry)?.[1];
      const etag = /<D:getetag>([^<]+)<\/D:getetag>/.exec(entry)?.[1];
      files.push({
        path: name,
        lastModified: modStr ? new Date(modStr).getTime() : 0,
        size: sizeStr ? parseInt(sizeStr, 10) : 0,
        etag,
      });
    }
    return files;
  } catch {
    return [];
  }
}

/** Download a file from remote */
export async function downloadFile(cfg: WebDAVConfig, remotePath: string, localUri: string): Promise<boolean> {
  try {
    const resp = await webdavFetch(cfg, remotePath);
    if (!resp.ok) return false;
    const blob = await resp.blob();
    const reader = new FileReader();
    return new Promise(resolve => {
      reader.onload = async () => {
        try {
          const base64 = (reader.result as string).split(',')[1];
          await FileSystem.writeAsStringAsync(localUri, base64, { encoding: FileSystem.EncodingType.Base64 });
          resolve(true);
        } catch { resolve(false); }
      };
      reader.onerror = () => resolve(false);
      reader.readAsDataURL(blob);
    });
  } catch {
    return false;
  }
}

/** Upload a local file to remote */
export async function uploadFile(cfg: WebDAVConfig, localUri: string, remotePath: string): Promise<boolean> {
  try {
    const content = await FileSystem.readAsStringAsync(localUri, { encoding: FileSystem.EncodingType.UTF8 });
    const resp = await webdavFetch(cfg, remotePath, {
      method: 'PUT',
      body: content,
      headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
    });
    return resp.ok;
  } catch {
    return false;
  }
}

/** Delete a remote file */
export async function deleteRemoteFile(cfg: WebDAVConfig, remotePath: string): Promise<boolean> {
  try {
    const resp = await webdavFetch(cfg, remotePath, { method: 'DELETE' });
    return resp.ok;
  } catch {
    return false;
  }
}

/** Create remote directories for a file path (e.g. "subdir/file.md" → creates "subdir") */
export async function createRemoteDirs(cfg: WebDAVConfig, remotePath: string): Promise<boolean> {
  const parts = remotePath.split('/');
  if (parts.length <= 1) return true; // no parent dirs needed
  parts.pop(); // remove filename
  let current = '';
  for (const part of parts) {
    current += (current ? '/' : '') + encodeURIComponent(part);
    try {
      const resp = await fetch(baseUrl(cfg) + current, {
        method: 'MKCOL',
        headers: { Authorization: 'Basic ' + btoa(cfg.username + ':' + cfg.password) },
      });
      // 201 = created, 405 = already exists (OK)
      if (resp.status !== 201 && resp.status !== 405) return false;
    } catch { return false; }
  }
  return true;
}

/** Test connection */
export async function testConnection(cfg: WebDAVConfig): Promise<boolean> {
  try {
    const resp = await fetch(baseUrl(cfg), {
      method: 'PROPFIND',
      headers: {
        Authorization: 'Basic ' + btoa(cfg.username + ':' + cfg.password),
        'Content-Type': 'application/xml; charset=utf-8',
        Depth: '0',
      },
    });
    return resp.ok;
  } catch {
    return false;
  }
}
