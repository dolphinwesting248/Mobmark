#!/usr/bin/env python3
"""
Mobmark REST sync server — single-file, zero-config.
Start:   python server.py
Options: PORT=8080 TOKEN=secret DATA_DIR=./data LOG=full python server.py
LOG: none | basic | full (default: full)
"""

import os
import json
from datetime import datetime, timezone
from pathlib import Path
from http import HTTPStatus
from http.server import HTTPServer, BaseHTTPRequestHandler

PORT = int(os.environ.get("PORT", 8080))
TOKEN = os.environ.get("TOKEN", "mobmark")
DATA_DIR = Path(os.environ.get("DATA_DIR", "./mobmark-data")).resolve()
LOG_LEVEL = os.environ.get("LOG", "full").lower()


def ts() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")


def format_size(n: int) -> str:
    if n < 1024:
        return f"{n}B"
    if n < 1024 * 1024:
        return f"{n / 1024:.1f}KB"
    return f"{n / (1024 * 1024):.1f}MB"


def parse_bool(val, default=False):
    if val is None:
        return default
    return str(val).lower() in ("true", "1", "yes")


class MobmarkHandler(BaseHTTPRequestHandler):

    def _log(self, level, msg):
        if LOG_LEVEL == "none":
            return
        if LOG_LEVEL == "basic" and level == "debug":
            return
        tag = {"err": " ERR", "warn": " WRN", "debug": "  OK", "basic": "  OK"}.get(level, "  --")
        print(f"[{ts()}] {tag}  {msg}")

    # suppress default http.server logs
    def log_message(self, format, *args):
        pass

    def do_AUTH(self):
        if not TOKEN:
            return True
        auth_header = self.headers.get("Authorization", "")
        if auth_header.startswith("Bearer ") and auth_header[7:] == TOKEN:
            return True
        qs = self.path.split("?")[1] if "?" in self.path else ""
        params = dict(p.split("=", 1) for p in qs.split("&") if "=" in p)
        if params.get("token") == TOKEN:
            return True
        remote = self.client_address[0]
        self._log("warn", f"AUTH FAIL  {self.command} {self.path}  ({remote})")
        self.send_error(HTTPStatus.UNAUTHORIZED, "Invalid token")
        return False

    def _send_json(self, data, status=200):
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", len(body))
        self.end_headers()
        self.wfile.write(body)

    def _read_body(self) -> str:
        length = int(self.headers.get("Content-Length", 0))
        return self.rfile.read(length).decode("utf-8") if length else ""

    def _resolve(self, rel: str) -> Path:
        rel = rel.lstrip("/")
        target = (DATA_DIR / rel).resolve()
        if not str(target).startswith(str(DATA_DIR)):
            raise ValueError("path traversal")
        return target

    @property
    def _remote(self):
        return self.client_address[0]

    # ── GET /api/files?dir=path&recursive=true ──────────────────────
    def do_GET(self):
        if not self.do_AUTH():
            return

        parsed = self.path.split("?", 1)
        path = parsed[0]
        qs = parsed[1] if len(parsed) > 1 else ""
        params = dict(p.split("=", 1) for p in qs.split("&") if "=" in p)

        prefix = "/api/files"
        if not path.startswith(prefix):
            self._log("warn", f"GET {path}  → 404  (unknown route)  ({self._remote})")
            self.send_error(HTTPStatus.NOT_FOUND)
            return

        rel = path[len(prefix):].lstrip("/")

        if rel:
            try:
                target = self._resolve(rel)
                if not target.is_file():
                    self._log("warn", f"GET {path}  → 404  ({self._remote})")
                    self.send_error(HTTPStatus.NOT_FOUND, "File not found")
                    return
                content = target.read_text(encoding="utf-8")
                body = content.encode("utf-8")
                self._log("basic", f"GET {path}  → 200  {format_size(len(body))}  ({self._remote})")
                self.send_response(200)
                self.send_header("Content-Type", "text/markdown; charset=utf-8")
                self.send_header("Content-Length", len(body))
                self.end_headers()
                self.wfile.write(body)
            except ValueError:
                self._log("err", f"GET {path}  → 403  traversal blocked  ({self._remote})")
                self.send_error(HTTPStatus.FORBIDDEN)
            return

        rec = parse_bool(params.get("recursive", ""))
        dir_param = params.get("dir", "")
        try:
            base = self._resolve(dir_param) if dir_param else DATA_DIR
        except ValueError:
            self._log("err", f"GET {path}  → 403  traversal blocked  ({self._remote})")
            self.send_error(HTTPStatus.FORBIDDEN)
            return

        if not base.exists():
            self._send_json([])
            return

        files = []
        iterator = base.rglob("*") if rec else base.iterdir()
        for f in iterator:
            if f.is_file():
                rel_path = str(f.relative_to(DATA_DIR)).replace("\\", "/")
                st = f.stat()
                files.append({
                    "path": rel_path,
                    "size": st.st_size,
                    "lastModified": int(st.st_mtime * 1000),
                })

        files.sort(key=lambda x: x["path"])
        label = f"dir={dir_param}" if dir_param else "root"
        self._log("basic", f"GET {path}  → 200  {len(files)} files  ({label}, rec={rec})  ({self._remote})")
        self._send_json(files)

    # ── PUT /api/files/path ──────────────────────────────────────────
    def do_PUT(self):
        if not self.do_AUTH():
            return
        prefix = "/api/files/"
        if not self.path.startswith(prefix):
            self._log("warn", f"PUT {self.path}  → 404  ({self._remote})")
            self.send_error(HTTPStatus.NOT_FOUND)
            return
        rel = self.path[len(prefix):]
        if not rel:
            self.send_error(HTTPStatus.BAD_REQUEST, "Missing file path")
            return
        try:
            target = self._resolve(rel)
        except ValueError:
            self._log("err", f"PUT {self.path}  → 403  traversal blocked  ({self._remote})")
            self.send_error(HTTPStatus.FORBIDDEN)
            return

        body = self._read_body()
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(body, encoding="utf-8")
        self._log("basic", f"PUT {self.path}  → 200  {format_size(len(body.encode('utf-8')))}  ({self._remote})")
        self._send_json({"ok": True, "path": rel})

    # ── DELETE /api/files/path ───────────────────────────────────────
    def do_DELETE(self):
        if not self.do_AUTH():
            return
        prefix = "/api/files/"
        if not self.path.startswith(prefix):
            self._log("warn", f"DELETE {self.path}  → 404  ({self._remote})")
            self.send_error(HTTPStatus.NOT_FOUND)
            return
        rel = self.path[len(prefix):]
        try:
            target = self._resolve(rel)
        except ValueError:
            self._log("err", f"DELETE {self.path}  → 403  traversal blocked  ({self._remote})")
            self.send_error(HTTPStatus.FORBIDDEN)
            return

        if not target.exists():
            self._log("warn", f"DELETE {self.path}  → 404  ({self._remote})")
            self.send_error(HTTPStatus.NOT_FOUND)
            return
        target.unlink()
        self._log("basic", f"DELETE {self.path}  → 200  ({self._remote})")
        self._send_json({"ok": True, "path": rel})

    # ── MKCOL /api/files/path ────────────────────────────────────────
    def do_MKCOL(self):
        if not self.do_AUTH():
            return
        prefix = "/api/files/"
        if not self.path.startswith(prefix):
            self._log("warn", f"MKCOL {self.path}  → 404  ({self._remote})")
            self.send_error(HTTPStatus.NOT_FOUND)
            return
        rel = self.path[len(prefix):]
        try:
            target = self._resolve(rel)
        except ValueError:
            self._log("err", f"MKCOL {self.path}  → 403  traversal blocked  ({self._remote})")
            self.send_error(HTTPStatus.FORBIDDEN)
            return

        target.mkdir(parents=True, exist_ok=True)
        self._log("basic", f"MKCOL {self.path}  → 200  ({self._remote})")
        self._send_json({"ok": True, "path": rel})


if __name__ == "__main__":
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    print(f"\n Mobmark sync server  |  {ts()}")
    print(" ──────────────────────────────────")
    print(f"  URL:       http://0.0.0.0:{PORT}")
    print(f"  Data dir:  {DATA_DIR}")
    print(f"  Token:     {TOKEN}")
    print(f"  Log level: {LOG_LEVEL}")
    print("  Endpoints: GET/PUT/DELETE/MKCOL /api/files/...")
    print(f"  Auth:      Bearer {TOKEN}\n")

    server = HTTPServer(("0.0.0.0", PORT), MobmarkHandler)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        server.server_close()
        print("\nStopped.")
