"""Create a project-local Python environment without modifying user data."""

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
REQUIREMENTS = ROOT / "requirements-local.txt"


def environment_python(root: Path, windows: bool) -> Path:
    scripts = root / ".venv" / ("Scripts" if windows else "bin")
    return scripts / ("python.exe" if windows else "python")


def setup(root: Path = ROOT, bootstrap_python: str = sys.executable) -> Path:
    if sys.version_info < (3, 11):
        raise RuntimeError("Python 3.11 or newer is required; Python 3.12 is tested.")

    requirements = root / REQUIREMENTS.name
    python = environment_python(root, sys.platform == "win32")
    if not python.is_file():
        subprocess.run(
            [bootstrap_python, "-m", "venv", str(root / ".venv")], check=True
        )

    subprocess.run(
        [
            str(python),
            "-m",
            "pip",
            "install",
            "--disable-pip-version-check",
            "-r",
            str(requirements),
        ],
        check=True,
    )
    subprocess.run(
        [
            str(python),
            "-c",
            "import PIL; assert PIL.__version__ == '13.0.0'",
        ],
        check=True,
    )
    return python


def main() -> int:
    try:
        python = setup()
    except (OSError, RuntimeError, subprocess.CalledProcessError) as error:
        print(f"BongoraBD setup failed: {error}", file=sys.stderr)
        return 1
    print(f"BongoraBD local Python environment is ready: {python}")
    print("Existing database, uploads, private files and environment were not changed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
