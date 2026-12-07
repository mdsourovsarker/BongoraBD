import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import Setup_Bongora


class SetupTests(unittest.TestCase):
    def test_bootstrap_installs_into_project_venv_and_preserves_user_data(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            (root / "requirements-local.txt").write_text(
                "Pillow==13.0.0\n", encoding="utf-8"
            )
            backend = root / "backend"
            backend.mkdir()
            preserved = {
                backend / "bongora.sqlite3": b"existing database",
                backend / "admin_setup_key.txt": b"existing setup key",
                backend / ".env": b"private settings",
            }
            for path, content in preserved.items():
                path.write_bytes(content)
            (backend / "uploads").mkdir()
            (backend / "uploads" / "existing.webp").write_bytes(b"existing upload")
            (backend / "private").mkdir()
            (backend / "private" / "existing.bin").write_bytes(b"existing private file")

            calls = []

            def run(command, check):
                calls.append((command, check))
                if command[1:3] == ["-m", "venv"]:
                    python = root / ".venv" / "Scripts" / "python.exe"
                    python.parent.mkdir(parents=True)
                    python.write_bytes(b"venv interpreter")

            with (
                patch.object(Setup_Bongora.sys, "version_info", (3, 12)),
                patch.object(Setup_Bongora.sys, "platform", "win32"),
                patch.object(Setup_Bongora.subprocess, "run", side_effect=run),
            ):
                python = Setup_Bongora.setup(root, "python-bootstrap")

            self.assertEqual(python, root / ".venv" / "Scripts" / "python.exe")
            self.assertEqual(len(calls), 3)
            self.assertEqual(calls[0][0][:3], ["python-bootstrap", "-m", "venv"])
            self.assertIn(str(root / "requirements-local.txt"), calls[1][0])
            self.assertEqual(calls[2][0][1], "-c")
            for path, content in preserved.items():
                self.assertEqual(path.read_bytes(), content)
            self.assertEqual(
                (backend / "uploads" / "existing.webp").read_bytes(),
                b"existing upload",
            )
            self.assertEqual(
                (backend / "private" / "existing.bin").read_bytes(),
                b"existing private file",
            )

    def test_existing_venv_is_reused_and_old_python_is_rejected(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            python = root / ".venv" / "Scripts" / "python.exe"
            python.parent.mkdir(parents=True)
            python.write_bytes(b"existing venv")
            (root / "requirements-local.txt").write_text(
                "Pillow==13.0.0\n", encoding="utf-8"
            )
            with (
                patch.object(Setup_Bongora.sys, "version_info", (3, 12)),
                patch.object(Setup_Bongora.sys, "platform", "win32"),
                patch.object(Setup_Bongora.subprocess, "run") as run,
            ):
                self.assertEqual(Setup_Bongora.setup(root), python)
            self.assertEqual(run.call_count, 2)

            with (
                patch.object(Setup_Bongora.sys, "version_info", (3, 10)),
                patch.object(Setup_Bongora.subprocess, "run") as run,
                self.assertRaisesRegex(RuntimeError, "Python 3.11 or newer"),
            ):
                Setup_Bongora.setup(root)
            run.assert_not_called()

    def test_dependency_install_failures_are_reported(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            python = root / ".venv" / "Scripts" / "python.exe"
            python.parent.mkdir(parents=True)
            python.write_bytes(b"existing venv")
            (root / "requirements-local.txt").write_text(
                "Pillow==13.0.0\n", encoding="utf-8"
            )
            with (
                patch.object(Setup_Bongora.sys, "version_info", (3, 12)),
                patch.object(Setup_Bongora.sys, "platform", "win32"),
                patch.object(
                    Setup_Bongora.subprocess,
                    "run",
                    side_effect=subprocess.CalledProcessError(1, ["pip"]),
                ),
                self.assertRaises(subprocess.CalledProcessError),
            ):
                Setup_Bongora.setup(root)


if __name__ == "__main__":
    unittest.main()
