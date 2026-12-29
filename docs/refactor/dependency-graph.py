from pathlib import Path
import re

root = Path(__file__).resolve().parents[2] / 'src'
for path in sorted(root.rglob('*')):
    if path.suffix not in {'.ts', '.tsx'} or 'test' in path.parts:
        continue
    imports = re.findall(r'''(?:from\s+|import\s+)["']([^"']+)["']''', path.read_text())
    local = [value for value in imports if value.startswith(('@/', '.'))]
    print(f'{path.relative_to(root.parent)}: {", ".join(local)}')
