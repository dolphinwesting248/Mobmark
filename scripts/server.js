#!/usr/bin/env node
/**
 * Mobmark REST sync server — single-file, zero-config.
 * Start:   node server.js
 * Options: PORT=8080 TOKEN=secret DATA_DIR=./data node server.js
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const PORT = parseInt(process.env.PORT, 10) || 8080;
const TOKEN = process.env.TOKEN || 'mobmark';
const DATA_DIR = path.resolve(process.env.DATA_DIR || './mobmark-data');

// Ensure data directory exists
fs.mkdirSync(DATA_DIR, { recursive: true });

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
  // fallback: ?token= query param
  const u = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (u.searchParams.get('token') === TOKEN) return true;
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
  // CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,PUT,DELETE,MKCOL,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization,Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (!checkAuth(req, res)) return;

  const u = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = u.pathname;
  const prefix = '/api/files';

  if (!pathname.startsWith(prefix)) {
    sendJSON(res, { error: 'Not found' }, 404);
    return;
  }

  const rel = decodeURIComponent(pathname.slice(prefix.length)).replace(/^\/+/, '');

  try {
    // ── GET /api/files[?dir=path&recursive=true] ──────────────────
    if (req.method === 'GET') {
      if (rel) {
        // Single file download
        const target = resolveTarget(rel);
        if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
          sendJSON(res, { error: 'File not found' }, 404);
          return;
        }
        const content = fs.readFileSync(target, 'utf-8');
        res.writeHead(200, {
          'Content-Type': 'text/markdown; charset=utf-8',
          'Content-Length': Buffer.byteLength(content),
        });
        res.end(content);
        return;
      }
      // Directory listing
      const dir = u.searchParams.get('dir') || '';
      const recursive = u.searchParams.get('recursive') === 'true';
      sendJSON(res, listDir(dir, recursive));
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
        sendJSON(res, { ok: true, path: rel });
      });
      return;
    }

    // ── DELETE /api/files/path ────────────────────────────────────
    if (req.method === 'DELETE') {
      if (!rel) { sendJSON(res, { error: 'Missing path' }, 400); return; }
      const target = resolveTarget(rel);
      if (!fs.existsSync(target)) { sendJSON(res, { error: 'Not found' }, 404); return; }
      fs.unlinkSync(target);
      sendJSON(res, { ok: true, path: rel });
      return;
    }

    // ── MKCOL /api/files/path ─────────────────────────────────────
    if (req.method === 'MKCOL') {
      if (!rel) { sendJSON(res, { error: 'Missing path' }, 400); return; }
      const target = resolveTarget(rel);
      fs.mkdirSync(target, { recursive: true });
      sendJSON(res, { ok: true, path: rel });
      return;
    }

    sendJSON(res, { error: 'Method not allowed' }, 405);
  } catch (e) {
    if (e.message === 'Path traversal') {
      sendJSON(res, { error: 'Forbidden' }, 403);
    } else {
      sendJSON(res, { error: e.message }, 500);
    }
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('Mobmark sync server');
  console.log(`  URL:       http://0.0.0.0:${PORT}`);
  console.log(`  Data dir:  ${DATA_DIR}`);
  console.log(`  Token:     ${TOKEN}`);
  console.log('  Endpoints: GET/PUT/DELETE/MKCOL /api/files/...');
  console.log(`  Auth:      Bearer ${TOKEN}`);
  console.log();
});
