#!/usr/bin/env node
/**
 * Mobmark REST sync server — single-file, zero-config.
 * Start:   node server.js
 * Options: PORT=8080 TOKEN=secret DATA_DIR=./data LOG=full node server.js
 * LOG: none | basic | full (default: full)
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const PORT = parseInt(process.env.PORT, 10) || 8080;
const TOKEN = process.env.TOKEN || 'mobmark';
const DATA_DIR = path.resolve(process.env.DATA_DIR || './mobmark-data');
const LOG_LEVEL = (process.env.LOG || 'full').toLowerCase();

fs.mkdirSync(DATA_DIR, { recursive: true });

// ── logging ────────────────────────────────────────────────────────
function ts() {
  return new Date().toISOString().replace('T', ' ').replace('Z', '');
}

function log(level, msg) {
  if (LOG_LEVEL === 'none') return;
  if (LOG_LEVEL === 'basic' && level === 'debug') return;
  const prefix = level === 'err' ? '  ERR' : level === 'warn' ? '  WRN' : '  OK ';
  console.log(`[${ts()}] ${prefix}  ${msg}`);
}

function sendJSON(res, data, status = 200) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function checkAuth(req, res) {
  if (!TOKEN) return true;
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ') && auth.slice(7) === TOKEN) return true;
  const u = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (u.searchParams.get('token') === TOKEN) return true;
  log('warn', `AUTH FAIL  ${req.method} ${req.url}  (${req.socket.remoteAddress})`);
  sendJSON(res, { error: 'Unauthorized' }, 401);
  return false;
}

function resolveTarget(relativePath) {
  const rel = relativePath.replace(/^\/+/, '').replace(/\\/g, '/');
  const target = path.resolve(DATA_DIR, rel);
  if (!target.startsWith(DATA_DIR)) throw new Error('Path traversal');
  return target;
}

function listDir(dirPath, recursive) {
  const base = dirPath ? path.resolve(DATA_DIR, dirPath) : DATA_DIR;
  if (!base.startsWith(DATA_DIR)) return [];
  if (!fs.existsSync(base)) return [];

  const files = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isFile()) {
        const full = path.join(dir, entry.name);
        const st = fs.statSync(full);
        const relPath = path.relative(DATA_DIR, full).replace(/\\/g, '/');
        files.push({ path: relPath, size: st.size, lastModified: Math.floor(st.mtimeMs) });
      } else if (recursive && entry.isDirectory()) {
        walk(path.join(dir, entry.name));
      }
    }
  };
  walk(base);
  files.sort((a, b) => a.path.localeCompare(b.path));
  return files;
}

const server = http.createServer((req, res) => {
  const u = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = u.pathname;

  // CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,PUT,DELETE,MKCOL,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization,Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    log('debug', `OPTIONS ${pathname}  → 204`);
    return;
  }

  if (!checkAuth(req, res)) return;

  const prefix = '/api/files';

  if (!pathname.startsWith(prefix)) {
    log('warn', `${req.method} ${pathname}  → 404  (unknown route)`);
    sendJSON(res, { error: 'Not found' }, 404);
    return;
  }

  const rel = decodeURIComponent(pathname.slice(prefix.length)).replace(/^\/+/, '');
  const remote = req.socket.remoteAddress || '?';

  try {
    // ── GET /api/files[?dir=path&recursive=true] ──────────────────
    if (req.method === 'GET') {
      if (rel) {
        // Single file download
        const target = resolveTarget(rel);
        if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
          log('warn', `GET ${pathname}  → 404  (${remote})`);
          sendJSON(res, { error: 'File not found' }, 404);
          return;
        }
        const content = fs.readFileSync(target, 'utf-8');
        const len = Buffer.byteLength(content);
        log('basic', `GET ${pathname}  → 200  ${formatSize(len)}  (${remote})`);
        res.writeHead(200, {
          'Content-Type': 'text/markdown; charset=utf-8',
          'Content-Length': len,
        });
        res.end(content);
        return;
      }
      // Directory listing
      const dir = u.searchParams.get('dir') || '';
      const recursive = u.searchParams.get('recursive') === 'true';
      const files = listDir(dir, recursive);
      const label = dir ? `dir=${dir}` : 'root';
      log('basic', `GET ${pathname}  → 200  ${files.length} files  (${label}, rec=${recursive})  (${remote})`);
      sendJSON(res, files);
      return;
    }

    // ── PUT /api/files/path ───────────────────────────────────────
    if (req.method === 'PUT') {
      if (!rel) { sendJSON(res, { error: 'Missing path' }, 400); return; }
      const target = resolveTarget(rel);
      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', () => {
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, body, 'utf-8');
        log('basic', `PUT ${pathname}  → 200  ${formatSize(Buffer.byteLength(body))}  (${remote})`);
        sendJSON(res, { ok: true, path: rel });
      });
      return;
    }

    // ── DELETE /api/files/path ────────────────────────────────────
    if (req.method === 'DELETE') {
      if (!rel) { sendJSON(res, { error: 'Missing path' }, 400); return; }
      const target = resolveTarget(rel);
      if (!fs.existsSync(target)) {
        log('warn', `DELETE ${pathname}  → 404  (${remote})`);
        sendJSON(res, { error: 'Not found' }, 404);
        return;
      }
      fs.unlinkSync(target);
      log('basic', `DELETE ${pathname}  → 200  (${remote})`);
      sendJSON(res, { ok: true, path: rel });
      return;
    }

    // ── MKCOL /api/files/path ─────────────────────────────────────
    if (req.method === 'MKCOL') {
      if (!rel) { sendJSON(res, { error: 'Missing path' }, 400); return; }
      const target = resolveTarget(rel);
      fs.mkdirSync(target, { recursive: true });
      log('basic', `MKCOL ${pathname}  → 200  (${remote})`);
      sendJSON(res, { ok: true, path: rel });
      return;
    }

    log('warn', `${req.method} ${pathname}  → 405  (${remote})`);
    sendJSON(res, { error: 'Method not allowed' }, 405);
  } catch (e) {
    if (e.message === 'Path traversal') {
      log('err', `${req.method} ${pathname}  → 403  traversal blocked  (${remote})`);
      sendJSON(res, { error: 'Forbidden' }, 403);
    } else {
      log('err', `${req.method} ${pathname}  → 500  ${e.message}  (${remote})`);
      sendJSON(res, { error: e.message }, 500);
    }
  }
});

function formatSize(bytes) {
  if (bytes < 1024) return bytes + 'B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + 'KB';
  return (bytes / (1024 * 1024)).toFixed(1) + 'MB';
}

server.listen(PORT, '0.0.0.0', () => {
  console.log(`\n Mobmark sync server  |  ${ts()}`);
  console.log(' ──────────────────────────────────');
  console.log(`  URL:       http://0.0.0.0:${PORT}`);
  console.log(`  Data dir:  ${DATA_DIR}`);
  console.log(`  Token:     ${TOKEN}`);
  console.log(`  Log level: ${LOG_LEVEL}`);
  console.log('  Endpoints: GET/PUT/DELETE/MKCOL /api/files/...');
  console.log(`  Auth:      Bearer ${TOKEN}\n`);
});
