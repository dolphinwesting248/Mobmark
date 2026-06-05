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

async function webdavFetch(cfg: WebDAVConfig, path: string, options: RequestInit = {}): Promise<Response> {
  // Encode each segment individually, keeping / as separator
  const encodedPath = path.split('/').map(s => encodeURIComponent(s)).join('/');
  const url = baseUrl(cfg) + encodedPath;
  return fetch(url, {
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
    const respRegex = /<[dD]:response>([\s\S]*?)<\/[dD]:response>/g;
    let m: RegExpExecArray | null;
    while ((m = respRegex.exec(body)) !== null) {
      const entry = m[1];
      const href = /<[dD]:href>([^<]+)<\/[dD]:href>/.exec(entry)?.[1] || '';
      const name = decodeURIComponent(href.replace(/.*\/([^/]+)$/, '$1'));
      if (!name || name === decodeURIComponent((baseUrl(cfg)).replace(/.*\/([^/]+)\/$/, '$1'))) continue;
      const modStr = /<[dD]:getlastmodified>([^<]+)<\/[dD]:getlastmodified>/.exec(entry)?.[1];
      const sizeStr = /<[dD]:getcontentlength>(\d+)<\/[dD]:getcontentlength>/.exec(entry)?.[1];
      const etag = /<[dD]:getetag>([^<]+)<\/[dD]:getetag>/.exec(entry)?.[1];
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

/** Create remote directory */
export async function mkcol(cfg: WebDAVConfig, dirPath: string): Promise<boolean> {
  try {
    const resp = await webdavFetch(cfg, dirPath, { method: 'MKCOL' });
    return resp.ok || resp.status === 405; // 405 = already exists
  } catch { return false; }
}

/** Recursively list all .md files */
export async function listRemoteFilesRecursive(cfg: WebDAVConfig, dirPath: string = ''): Promise<RemoteFile[]> {
  try {
    const encodedDir = dirPath ? dirPath.split('/').map(s => encodeURIComponent(s)).join('/') : '';
    const url = encodedDir ? baseUrl(cfg).replace(/\/$/, '') + '/' + encodedDir : baseUrl(cfg);
    const resp = await fetch(url, {
      method: 'PROPFIND',
      headers: {
        Authorization: 'Basic ' + btoa(cfg.username + ':' + cfg.password),
        'Content-Type': 'application/xml; charset=utf-8',
        Depth: '1',
      },
    });
    const body = await resp.text();
    console.log('[webdav] recursive PROPFIND', url, 'status:', resp.status, 'bodyLen:', body.length, 'preview:', body.substring(0, 300));
    const files: RemoteFile[] = [];
    const respRegex = /<[dD]:response>([\s\S]*?)<\/[dD]:response>/g;
    let m: RegExpExecArray | null;
    while ((m = respRegex.exec(body)) !== null) {
      const entry = m[1];
      const href = /<[dD]:href>([^<]+)<\/[dD]:href>/.exec(entry)?.[1] || '';
      const name = decodeURIComponent(href.replace(/.*\/([^/]+)$/, '$1'));
      const isDir = /<[dD]:resourcetype>[\s\S]*<[dD]:collection\s*\/>/.test(entry);
      // Skip the directory itself
      const baseName = decodeURIComponent((baseUrl(cfg)).replace(/.*\/([^/]+)\/$/, '$1'));
      if (!name || name === baseName) continue;
      if (isDir) {
        const subDir = dirPath ? dirPath + '/' + name : name;
        const sub = await listRemoteFilesRecursive(cfg, subDir);
        files.push(...sub);
      } else if (name.endsWith('.md')) {
        const modStr = /<[dD]:getlastmodified>([^<]+)<\/[dD]:getlastmodified>/.exec(entry)?.[1];
        const sizeStr = /<[dD]:getcontentlength>(\d+)<\/[dD]:getcontentlength>/.exec(entry)?.[1];
        const etag = /<[dD]:getetag>([^<]+)<\/[dD]:getetag>/.exec(entry)?.[1];
        const relPath = dirPath ? dirPath + '/' + name : name;
        files.push({
          path: relPath,
          lastModified: modStr ? new Date(modStr).getTime() : 0,
          size: sizeStr ? parseInt(sizeStr, 10) : 0,
          etag,
        });
      }
    }
    return files;
  } catch { return []; }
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
