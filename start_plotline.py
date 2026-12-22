"""Start Plotline on loopback using the fictional catalog and an isolated Python environment."""
import argparse
import os
from pathlib import Path
import subprocess
import sys
import venv

root = Path(__file__).resolve().parent
env = root / ".venv" / "plotline-reader"
python = env / ("Scripts/python.exe" if os.name == "nt" else "bin/python")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--test", action="store_true", help="Run the app tests instead")
    parser.add_argument("--demo-plan", nargs=2, metavar=("HANDLE", "PLAN"),
                        help="Set reader, tasting or full on an existing local demo account")
    args = parser.parse_args()
    if sys.version_info < (3, 11):
        parser.error("Use Python 3.11 or later")
    if not python.exists():
        venv.create(env, with_pip=True)
    req = root / "requirements-reader.txt"
    installed = env / ".reader-requirements"
    if not installed.exists() or installed.read_bytes() != req.read_bytes():
        subprocess.run([str(python), "-m", "pip", "install", "-r", str(req)], check=True, cwd=root)
        installed.write_bytes(req.read_bytes())
    if args.test:
        cmd = ["-m", "pytest", "tests/app"]
    elif args.demo_plan:
        cmd = ["-m", "src.app.reader.demo_plan", *args.demo_plan]
    else:
        cmd = ["-m", "uvicorn", "src.app.main:create_demo", "--factory", "--host", "127.0.0.1", "--port", "8000"]
    return subprocess.call([str(python), *cmd], cwd=root)


if __name__ == "__main__":
    sys.exit(main())
