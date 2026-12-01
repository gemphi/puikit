"""Finished renders as the media store's pictures: each line on stdin is `<source picture>\t<target .webp>`; the
target is written at most SIDE pixels on its long side, WebP quality 80 (as import_collections.py makes them), and
skipped when it is already newer than its source. Prints how many it made.
    python scripts/media/webp.py [side] < pairs.tsv
"""
import sys
from pathlib import Path

from PIL import Image

SIDE = int(sys.argv[1]) if len(sys.argv) > 1 else 768
made = 0
for line in sys.stdin:
    if not line.strip():
        continue
    src, dst = (Path(p) for p in line.rstrip('\n').split('\t'))
    if dst.exists() and dst.stat().st_mtime >= src.stat().st_mtime:
        continue
    dst.parent.mkdir(parents=True, exist_ok=True)
    im = Image.open(src).convert('RGBA')
    im.thumbnail((SIDE, SIDE), Image.LANCZOS)
    im.save(dst, 'WEBP', quality=80, method=4)
    made += 1
print(f'webp: {made} made')
