"""An app's mark, made of a letter of the face its logo is set in.

    python scripts/mark.py <app key> <letter> [turned]     # writes the app's `icon` in app/phi-kit/src/registry.json

The letter is taken from Phi-Pill Bold (src/tokens/fonts/phi/Phi-Pill), as it is: its body's outline, hole and all.
`turned` turns it upside down, so a b stands as a p whose tail is as short and as flat as a b's head. Phi-Pill is a
colour font whose letters stand in depth: behind the body lies its side, the same shape a little lower and to the
right. The mark keeps that depth on the side the face keeps it, whichever way the letter is turned, by laying the
body's own outline behind itself in steps down to where the face's side ends.

Nothing is drawn by hand: every measure is read from the font.
"""
import json
import sys
from pathlib import Path

from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
FONT = ROOT / 'src/tokens/fonts/phi/Phi-Pill/PhiPill-Bold.woff2'
REGISTRY = ROOT / 'app/phi-kit/src/registry.json'

BOX = 100          # the registry draws an icon in a box this wide and high
MARGIN = 0.06      # the room left round the mark, a share of the box
STEP = 12          # how many straight pieces a curve is drawn in
DEEP = 6           # how many copies of the outline make the depth
SIDE = 'color-mix(in srgb, currentColor 46%, transparent)'


def contours(glyphs, name):
    """A glyph's outlines as lists of points, its curves drawn in straight pieces."""
    pen = DecomposingRecordingPen(glyphs)
    glyphs[name].draw(pen)
    out, cur, at = [], [], (0, 0)
    for op, pts in pen.value:
        if op == 'moveTo':
            cur = [pts[0]]; at = pts[0]
        elif op == 'lineTo':
            cur.append(pts[0]); at = pts[0]
        elif op == 'curveTo':
            a, b, c = pts
            for i in range(1, STEP + 1):
                t = i / STEP; u = 1 - t
                cur.append((u**3 * at[0] + 3 * u * u * t * a[0] + 3 * u * t * t * b[0] + t**3 * c[0],
                            u**3 * at[1] + 3 * u * u * t * a[1] + 3 * u * t * t * b[1] + t**3 * c[1]))
            at = c
        elif op in ('closePath', 'endPath'):
            if cur: out.append(cur)
            cur = []
    return out


def bounds(polys):
    xs = [p[0] for poly in polys for p in poly]; ys = [p[1] for poly in polys for p in poly]
    return min(xs), min(ys), max(xs), max(ys)


def mark(letter, turned=False):
    font = TTFont(FONT)
    glyphs = font.getGlyphSet()
    name = font.getBestCmap()[ord(letter)]
    layer = {l.name.split('.')[-1]: l.name for l in font['COLR'].ColorLayers[name]}
    body = contours(glyphs, layer['body'])
    bx0, by0, bx1, by1 = bounds(body)
    sx0, sy0, sx1, sy1 = bounds(contours(glyphs, layer['side']))
    right, down = sx1 - bx1, by0 - sy0                     # how far the face's side lies to the right and below
    if turned: body = [[(x, by0 + by1 - y) for x, y in poly] for poly in body]
    depth = [[(x + right * i / DEEP, y - down * i / DEEP) for x, y in poly] for i in range(1, DEEP + 1) for poly in body]
    x0, y0, x1, y1 = bounds(body + depth)
    scale = BOX * (1 - 2 * MARGIN) / max(x1 - x0, y1 - y0)
    ox = (BOX - (x1 - x0) * scale) / 2 - x0 * scale
    oy = (BOX - (y1 - y0) * scale) / 2 + y1 * scale        # y turns over: the font's is up, the box's is down
    path = lambda polys: ' '.join('M' + ' L'.join('%g %g' % (round(x * scale + ox, 2), round(oy - y * scale, 2)) for x, y in poly) + ' Z' for poly in polys)
    return [
        # The depth's copies overlap one another; filled together, only what every copy's hole shares stays open, as
        # the hole of a letter that stands in depth does.
        {'d': path(depth), 'fill': SIDE, 'stroke': 'none', 'sw': 0},
        {'d': path(body), 'fill': 'currentColor', 'stroke': 'none', 'sw': 0},
    ]


if __name__ == '__main__':
    key, letter = sys.argv[1], sys.argv[2]
    parts = mark(letter, 'turned' in sys.argv[3:])
    registry = json.loads(REGISTRY.read_text(encoding='utf-8'))
    next(a for a in registry if a['key'] == key)['icon'] = parts
    REGISTRY.write_text(json.dumps(registry, indent=2, ensure_ascii=False) + '\n', encoding='utf-8', newline='\n')
    print(key, 'mark:', letter, 'turned' if 'turned' in sys.argv[3:] else 'as it stands', '-', sum(len(p['d']) for p in parts), 'characters of path')
