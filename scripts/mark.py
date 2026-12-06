"""An app's mark, made of a letter of the face its logo is set in.

    python scripts/mark.py <app key> <letter> [turned] [pair|double|stem|square|full] [stemless] [as=<field>]   # writes the app's `icon` in app/phi-kit/src/registry.json

The letter is taken from Phi-Pill Bold (src/tokens/fonts/phi/Phi-Pill), as it is: its body's outline, hole and all.
`turned` turns it upside down, so a b stands as a p whose tail is as short and as flat as a b's head. Phi-Pill is a
colour font whose letters stand in depth: behind the body lies its side, the same shape a little lower and to the
right. The mark keeps that depth on the side the face keeps it, whichever way the letter is turned, by laying the
body's own outline behind itself in steps down to where the face's side ends.

The middle may be other than the letter's own hole. `pair`: the hole as an upright pill at the left and, at its
right and level with its head, a square half as high; `double`: the same with a square twice as wide as the pill; `stem`: as `double`, the pill
moved onto the stem's axis and run along the stem to twice its length, or as far as its wall lets it. `square`: a square alone, in the middle,
three quarters as high as the hole; `full`: as high as the hole. A square alone keeps the face's own build: the
letter stays thicker at the square's sides than over and under it. Each is cut through the letter as the hole is.

`stemless` leaves out the light that runs down the letter's stem (a plain middle keeps the face's lights), so the
stem is whole and the letter keeps its hole and its other light.

`as=letter` writes the drawing as the app's `letter` in place of its `icon`: the mark as it stands in the app's name.

Nothing is drawn by hand: every measure is read from the font.
"""
import json
import math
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
ROUND = 0.3        # how round the square's corners are, a share of its side
ALONE = 0.75       # a square alone: its side, a share of the hole's height
APART = 0.4        # the room between the pill and its square, a share of the pill's width
# The depth, and the letter's own light. Whoever draws the mark may give them colours (a logo gives the face's own);
# left alone the depth is a share of the mark's ink and the light is not drawn.
SIDE = 'var(--mark-side, color-mix(in srgb, currentColor 46%, transparent))'
PILL = 'var(--mark-pill, transparent)'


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


def signed(poly):
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(poly, poly[1:] + poly[:1])) / 2


def mark(letter, turned=False, middle='plain', stemless=False):
    font = TTFont(FONT)
    glyphs = font.getGlyphSet()
    name = font.getBestCmap()[ord(letter)]
    layer = {l.name.split('.')[-1]: l.name for l in font['COLR'].ColorLayers[name]}
    body = contours(glyphs, layer['body'])
    bx0, by0, bx1, by1 = bounds(body)
    sx0, sy0, sx1, sy1 = bounds(contours(glyphs, layer['side']))
    right, down = sx1 - bx1, by0 - sy0                     # how far the face's side lies to the right and below
    light = contours(glyphs, layer['pill']) if 'pill' in layer else []
    pill = light if middle == 'plain' else []
    if stemless and len(pill) > 1:
        # Without the stem's own light: the letter's lights but the tallest, which runs down the stem.
        tall = max(pill, key=lambda poly: bounds([poly])[3] - bounds([poly])[1])
        pill = [poly for poly in pill if poly is not tall]
    if turned:
        body = [[(x, by0 + by1 - y) for x, y in poly] for poly in body]
        pill = [[(x, by0 + by1 - y) for x, y in poly] for poly in pill]
    if middle != 'plain' and len(body) > 1:
        # The hole is the smaller outline, an upright bar. Whatever stands in its place is wound the way it is, so it
        # is cut through the letter as the hole is, and stands centred where the hole stood.
        at = min(range(len(body)), key=lambda k: abs(signed(body[k])))
        hx0, hy0, hx1, hy1 = bounds([body[at]])
        wind = signed(body[at]) > 0

        def square(x0, y1, side):
            # A square from its head's left corner, its corners rounded by a share of its side.
            r = side * ROUND; x1, y0 = x0 + side, y1 - side
            corner = lambda cx, cy, a0: [(cx + r * math.cos(math.radians(a0 + 90 * k / STEP)), cy + r * math.sin(math.radians(a0 + 90 * k / STEP))) for k in range(STEP + 1)]
            poly = corner(x1 - r, y1 - r, 0) + corner(x0 + r, y1 - r, 90) + corner(x0 + r, y0 + r, 180) + corner(x1 - r, y0 + r, 270)
            return poly if (signed(poly) > 0) == wind else poly[::-1]

        if middle in ('pair', 'double', 'stem'):
            # The hole as an upright pill at the left and, a share of its width to its right and level with its head, a
            # square: half as high as the pill (`pair`), or twice as wide as the pill (`double`). The two stand
            # together where the hole stood alone, so the pill moves left by half of what the square adds.
            wide = hx1 - hx0
            side = (hy1 - hy0) / 2 if middle == 'pair' else wide * 2
            gap = wide * APART; left = (gap + side) / 2
            bar = [(x - left, y) for x, y in body[at]]
            if middle == 'stem':
                # The pill stands on the stem's own axis (where the face lays the stem's light) and runs along the
                # stem, toward its end, to twice its length or as far as leaves the wall it has at its sides. Its
                # round ends are the hole's own: the half toward the stem's end is moved, the sides grow.
                light = max(light, key=lambda poly: bounds([poly])[3] - bounds([poly])[1])
                axis = (bounds([light])[0] + bounds([light])[2]) / 2
                wall = axis - wide / 2 - bx0
                below = hy0 - by0 > by1 - hy1                # the stem's end lies below the hole, or above it
                more = min(hy1 - hy0, (hy0 - by0 if below else by1 - hy1) - wall)
                over = (hx0 + hx1) / 2 - axis; half = (hy0 + hy1) / 2
                bar = [(x - over, y + (-more if below else more) * ((y < half) == below)) for x, y in body[at]]
            inside = [bar, square(hx1 - left + gap, hy1, side)]
        else:
            # A square alone, in the middle of where the bar stood: three quarters as high as the bar was (`square`),
            # or as high (`full`). The face draws its uprights thicker than its bars: what is left of the letter at
            # the square's sides must stay thicker than what is left over and under it, so the square is never
            # pushed to a side, and one too wide for that is refused.
            side = (hy1 - hy0) * (1 if middle == 'full' else ALONE)
            x0, y1 = (hx0 + hx1 - side) / 2, (hy0 + hy1 + side) / 2
            # The letter's own thickness over and under its hole: read on the hole's axis, where the bowl closes.
            axis = (hx0 + hx1) / 2
            cross = sorted(a[1] + (b[1] - a[1]) * (axis - a[0]) / (b[0] - a[0]) for poly in body[:at] + body[at + 1:]
                           for a, b in zip(poly, poly[1:] + poly[:1]) if (a[0] - axis) * (b[0] - axis) < 0)
            under = max(y for y in cross if y < hy0); over = min(y for y in cross if y > hy1)
            walls = {'left': x0 - bx0, 'right': bx1 - x0 - side, 'over': over - y1, 'under': y1 - side - under}
            assert min(walls['left'], walls['right']) > max(walls['over'], walls['under']), walls
            mark.walls = {k: round(v) for k, v in walls.items()}
            inside = [square(x0, y1, side)]
        body = body[:at] + body[at + 1:] + inside
    depth = [[(x + right * i / DEEP, y - down * i / DEEP) for x, y in poly] for i in range(1, DEEP + 1) for poly in body]
    x0, y0, x1, y1 = bounds(body + depth)
    scale = BOX * (1 - 2 * MARGIN) / max(x1 - x0, y1 - y0)
    ox = (BOX - (x1 - x0) * scale) / 2 - x0 * scale
    oy = (BOX - (y1 - y0) * scale) / 2 + y1 * scale        # y turns over: the font's is up, the box's is down
    path = lambda polys: ' '.join('M' + ' L'.join('%g %g' % (round(x * scale + ox, 2), round(oy - y * scale, 2)) for x, y in poly) + ' Z' for poly in polys)
    # What a logo needs to set the mark among its letters, as shares of the box: how high the small letters are,
    # how far down the line they stand on is, and where the ink begins.
    small = bounds(contours(glyphs, font.getBestCmap()[ord('x')] + '.body'))[3]
    line = (by0 + by1 - small) if turned else by0
    mark.measure = {'small': round(small * scale / BOX, 4), 'line': round((oy - line * scale) / BOX, 4), 'from': round((bx0 * scale + ox) / BOX, 4),
                    'em': round(font['head'].unitsPerEm * scale / BOX, 4), 'advance': round(font['hmtx'][name][0] * scale / BOX, 4)}
    return [
        # The depth's copies overlap one another; filled together, only what every copy's hole shares stays open, as
        # the hole of a letter that stands in depth does.
        {'d': path(depth), 'fill': SIDE, 'stroke': 'none', 'sw': 0},
        {'d': path(body), 'fill': 'currentColor', 'stroke': 'none', 'sw': 0},
    ] + ([{'d': path(pill), 'fill': PILL, 'stroke': 'none', 'sw': 0}] if pill else [])


if __name__ == '__main__':
    key, letter = sys.argv[1], sys.argv[2]
    parts = mark(letter, 'turned' in sys.argv[3:], next((m for m in ('pair', 'double', 'stem', 'square', 'full') if m in sys.argv[3:]), 'plain'), 'stemless' in sys.argv[3:])
    registry = json.loads(REGISTRY.read_text(encoding='utf-8'))
    field = next((a[3:] for a in sys.argv[3:] if a.startswith('as=')), 'icon')
    next(a for a in registry if a['key'] == key)[field] = parts
    REGISTRY.write_text(json.dumps(registry, indent=2, ensure_ascii=False) + '\n', encoding='utf-8', newline='\n')
    print('measures, as shares of the box:', mark.measure, getattr(mark, 'walls', ''))
    print(key, 'mark:', letter, 'turned' if 'turned' in sys.argv[3:] else 'as it stands', '-', sum(len(p['d']) for p in parts), 'characters of path')
