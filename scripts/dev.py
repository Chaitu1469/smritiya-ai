"""Cross-platform launcher for Smritiya AI backend (FastAPI) and frontend (Vite)."""
import os
import signal
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def main() -> int:
    backend_python = ROOT / "backend" / ".venv" / "Scripts" / "python.exe"
    if not backend_python.exists():
        backend_python = Path(sys.executable)

    npm_cmd = "npm.cmd" if os.name == "nt" else "npm"

    backend_proc = subprocess.Popen(
        [
            str(backend_python),
            "-m",
            "uvicorn",
            "app.main:app",
            "--app-dir",
            str(ROOT / "backend"),
            "--reload",
            "--reload-dir",
            str(ROOT / "backend" / "app"),
            "--host",
            "127.0.0.1",
            "--port",
            "8000",
        ],
        cwd=str(ROOT),
    )

    frontend_proc = subprocess.Popen(
        [npm_cmd, "--prefix", str(ROOT / "frontend"), "run", "dev"],
        cwd=str(ROOT),
    )

    print("Smritiya AI starting:")
    print("  Backend : http://127.0.0.1:8000")
    print("  Frontend: http://localhost:5173")

    try:
        while True:
            b_code = backend_proc.poll()
            f_code = frontend_proc.poll()
            if b_code is not None or f_code is not None:
                return b_code if b_code is not None else (f_code or 0)
            time.sleep(0.5)
    except KeyboardInterrupt:
        print("\nShutting down Smritiya AI...")
        for proc in (frontend_proc, backend_proc):
            if proc.poll() is None:
                proc.terminate()
        for proc in (frontend_proc, backend_proc):
            try:
                proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                proc.kill()
        return 0


if __name__ == "__main__":
    raise SystemExit(main())
