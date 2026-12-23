"""Standalone localhost launcher for the KisanMitra FastAPI advisory web app.

Automatically picks the first available port in 8000-8010 so WinError 10048
never interrupts a live demo, starts Uvicorn, waits for /api/health, and opens
the default web browser.
"""

from __future__ import annotations

import os
import socket
import sys
import threading
import time
import urllib.request
import webbrowser
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

import uvicorn  # noqa: E402


def _is_port_listening(host: str, port: int) -> bool:
    for family, addr in ((socket.AF_INET, host), (socket.AF_INET6, "::1")):
        try:
            with socket.socket(family, socket.SOCK_STREAM) as probe:
                probe.settimeout(0.15)
                if probe.connect_ex((addr, port)) == 0:
                    return True
        except OSError:
            continue
    return False


def find_free_port(host: str = "127.0.0.1", start: int = 8000, end: int = 8099) -> int:
    excl_opt = getattr(socket, "SO_EXCLUSIVEADDRUSE", None)
    for port in range(start, end + 1):
        if _is_port_listening(host, port):
            continue
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
            if excl_opt is not None:
                sock.setsockopt(socket.SOL_SOCKET, excl_opt, 1)
            try:
                sock.bind((host, port))
                return port
            except OSError:
                continue
    raise RuntimeError(f"No free port available between {start} and {end} on {host}.")


def _open_browser_when_ready(url: str, timeout_s: float = 15.0) -> None:
    health_url = f"{url}/api/health"
    deadline = time.time() + timeout_s
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(health_url, timeout=1.5) as resp:
                if resp.status == 200:
                    webbrowser.open(url)
                    return
        except Exception:
            time.sleep(0.25)
    webbrowser.open(url)


def main() -> None:
    host = "127.0.0.1"
    port = find_free_port(host=host, start=8000, end=8099)
    url = f"http://{host}:{port}"

    print("=" * 64)
    print("  KisanMitra — Integrated Farm Advisory Web App (English-Only)")
    print(f"  App URL : {url}")
    print(f"  API Spec: {url}/docs")
    print("  Press Ctrl+C to stop the server.")
    print("=" * 64)

    no_browser = os.environ.get("KISANMITRA_NO_BROWSER", "").strip() == "1"
    if not no_browser:
        threading.Thread(target=_open_browser_when_ready, args=(url,), daemon=True).start()

    uvicorn.run("app:app", host=host, port=port, log_level="info")


if __name__ == "__main__":
    main()
