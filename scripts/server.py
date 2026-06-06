#!/usr/bin/env python3
"""
Mobmark REST sync server — single-file, zero-config.
Start:   python server.py
Options: PORT=8080 TOKEN=secret DATA_DIR=./data python server.py
"""

import os
import json
import mimetypes
from datetime import datetime, timezone
from pathlib import Path
from http import HTTPStatus
from http.server import HTTPServer, BaseHTTPRequestHandler

PORT = int(os.environ.get("PORT", 8080))
TOKEN = os.environ.get("TOKEN", "mobmark")
DATA_DIR = Path(os.environ.get("DATA_DIR", "./mobmark-data")).resolve()


def auth(handler) -> bool:
    auth_header = handler.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        return auth_header[7:] == TOKEN
    # Also allow ?token= query param for testConnection GET
    return False


def parse_bool(val: str, default: bool = False) -> bool:
    if val is None:
        return default
    return val.lower() in ("true", "1", "yes")


class MobmarkHandler(BaseHTTPRequestHandler):

    def do_AUTH(self) -> bool:
        """Check Bearer token OR ?token= query param."""
        if not TOKEN:
            return True
        auth_header = self.headers.get("Authorization", "")
        if auth_header.startswith("Bearer ") and auth_header[7:] == TOKEN:
            return True
        # fallback: query param
        qs = self.path.split("?")[1] if "?" in self.path else ""
        params = dict(p.split("=", 1) for p in qs.split("&") if "=" in p)
        if params.get("token") == TOKEN:
            return True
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
        """Resolve a remote path relative to DATA_DIR, prevent traversal."""
        rel = rel.lstrip("/")
        target = (DATA_DIR / rel).resolve()
        if not str(target).startswith(str(DATA_DIR)):
            raise ValueError("path traversal")
        return target

    # ── GET /api/files?dir=path ──────────────────────────────────────
    def do_GET(self):
        if not self.do_AUTH():
            return

        parsed = self.path.split("?", 1)
        path = parsed[0]
        qs = parsed[1] if len(parsed) > 1 else ""
        params = dict(p.split("=", 1) for p in qs.split("&") if "=" in p)

        prefix = "/api/files"
        if not path.startswith(prefix):
            self.send_error(HTTPStatus.NOT_FOUND)
            return

        rel = path[len(prefix):].lstrip("/")

        if rel:
            # Single file download
            try:
                target = self._resolve(rel)
                if not target.is_file():
                    self.send_error(HTTPStatus.NOT_FOUND, "File not found")
                    return
                content = target.read_text(encoding="utf-8")
                body = content.encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "text/markdown; charset=utf-8")
                self.send_header("Content-Length", len(body))
                self.end_headers()
                self.wfile.write(body)
            except ValueError:
                self.send_error(HTTPStatus.FORBIDDEN)
            return

        # Directory listing
        rec = parse_bool(params.get("recursive", ""), False)
        dir_param = params.get("dir", "")
        try:
            base = self._resolve(dir_param) if dir_param else DATA_DIR
        except ValueError:
            self.send_error(HTTPStatus.FORBIDDEN)
            return

        if not base.exists():
            self._send_json([])
            return

        files = []
        if rec:
            for f in base.rglob("*"):
                if f.is_file():
                    rel_path = str(f.relative_to(DATA_DIR)).replace("\\", "/")
                    st = f.stat()
                    files.append({
                        "path": rel_path,
                        "size": st.st_size,
                        "lastModified": int(st.st_mtime * 1000),
                    })
        else:
            for f in base.iterdir():
                if f.is_file():
                    rel_path = str(f.relative_to(DATA_DIR)).replace("\\", "/")
                    st = f.stat()
                    files.append({
                        "path": rel_path,
                        "size": st.st_size,
                        "lastModified": int(st.st_mtime * 1000),
                    })

        files.sort(key=lambda x: x["path"])
        self._send_json(files)

    # ── PUT /api/files/path ──────────────────────────────────────────
    def do_PUT(self):
        if not self.do_AUTH():
            return
        prefix = "/api/files/"
        if not self.path.startswith(prefix):
            self.send_error(HTTPStatus.NOT_FOUND)
            return
        rel = self.path[len(prefix):]
        if not rel:
            self.send_error(HTTPStatus.BAD_REQUEST, "Missing file path")
            return
        try:
            target = self._resolve(rel)
        except ValueError:
            self.send_error(HTTPStatus.FORBIDDEN)
            return

        body = self._read_body()
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(body, encoding="utf-8")
        self._send_json({"ok": True, "path": rel})

    # ── DELETE /api/files/path ───────────────────────────────────────
    def do_DELETE(self):
        if not self.do_AUTH():
            return
        prefix = "/api/files/"
        if not self.path.startswith(prefix):
            self.send_error(HTTPStatus.NOT_FOUND)
            return
        rel = self.path[len(prefix):]
        try:
            target = self._resolve(rel)
        except ValueError:
            self.send_error(HTTPStatus.FORBIDDEN)
            return

        if not target.exists():
            self.send_error(HTTPStatus.NOT_FOUND)
            return
        target.unlink()
        self._send_json({"ok": True, "path": rel})

    # ── MKCOL /api/files/path ────────────────────────────────────────
    def do_MKCOL(self):
        if not self.do_AUTH():
            return
        prefix = "/api/files/"
        if not self.path.startswith(prefix):
            self.send_error(HTTPStatus.NOT_FOUND)
            return
        rel = self.path[len(prefix):]
        try:
            target = self._resolve(rel)
        except ValueError:
            self.send_error(HTTPStatus.FORBIDDEN)
            return

        target.mkdir(parents=True, exist_ok=True)
        self._send_json({"ok": True, "path": rel})


if __name__ == "__main__":
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    print(f"Mobmark sync server")
    print(f"  URL:       http://0.0.0.0:{PORT}")
    print(f"  Data dir:  {DATA_DIR}")
    print(f"  Token:     {TOKEN}")
    print(f"  Endpoints: GET/PUT/DELETE/MKCOL /api/files/...")
    print(f"  Auth:      Bearer {TOKEN}")
    print()

    server = HTTPServer(("0.0.0.0", PORT), MobmarkHandler)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        server.server_close()
        print("\nStopped.")
