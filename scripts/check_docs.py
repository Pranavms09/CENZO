from pathlib import Path
import re
import sys

LIMITS = {
    "CLAUDE.md": 800,
    "MEMORY.md": 400,
    "architecture.md": 1200,
    "progress.md": 500,
    "docs/PRD.md": 1500,
    "docs/TRD.md": 1500,
    "docs/UI-UX.md": 1200,
    "docs/DB-SCHEMA.md": 1000,
    "docs/SECURITY.md": 1000,
    "docs/DESIGN.md": 1200,
    "docs/README.md": 300,
    "docs/DOCUMENTATION-CHECKLIST.md": 300,
}

root = Path(__file__).resolve().parent.parent
failed = False

for filename, limit in LIMITS.items():
    path = root / filename

    if not path.exists():
        print(f"MISSING  {filename}")
        failed = True
        continue

    content = path.read_text(encoding="utf-8")
    words = re.findall(r"\b[\w'-]+\b", content)
    count = len(words)

    status = "OK" if count <= limit else "OVER LIMIT"
    print(f"{status:10} {filename}: {count}/{limit} words")

    if count > limit:
        failed = True

sys.exit(1 if failed else 0)
