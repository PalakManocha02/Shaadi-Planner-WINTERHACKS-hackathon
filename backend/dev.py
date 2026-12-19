"""Run the local API and Vite together, using a free loopback port for the API."""
import os
import shutil
import subprocess
from http.server import ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from server import Handler

WEB = Path(__file__).resolve().parents[1] / "web"


def main() -> int:
    npm = shutil.which("npm")
    if not npm:
        raise SystemExit("Install Node.js and npm to start the web app.")
    if not (WEB / "node_modules" / "vite").is_dir():
        raise SystemExit("Run 'npm ci --prefix web' from the repo root first.")

    with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as api:
        print(f"Shaadi Planner API on http://127.0.0.1:{api.server_port}/api", flush=True)
        Thread(target=api.serve_forever, daemon=True).start()
        try:
            return subprocess.call(
                [npm, "run", "dev"], cwd=WEB,
                env={**os.environ, "SHAADI_API_PORT": str(api.server_port)},
            )
        finally:
            api.shutdown()


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except KeyboardInterrupt:
        pass
