# Portable copy verification

The original uploaded database and every original uploaded image are included
with their exact original byte hashes. Existing accounts/password hashes remain.
There is one existing admin in this snapshot. No sample users or products added.

Executed on an extracted disposable copy:
- ZIP CRC/integrity passed.
- Launcher startup and second startup both passed health and homepage checks.
- Every existing column value of every original table was compared against the
  original snapshot after both startups: unchanged.
- Additive migrations created the new schema safely.
- Recovery backup ZIP created before migrations on each startup.

Python launcher tested on Linux. Windows .bat execution and automatic opening
of the Windows browser were not directly tested. Python 3.10+ is required.
No Python runtime is bundled, and no universal standalone EXE claim is made.
Data added on the owner's computers after the original upload is not included.
