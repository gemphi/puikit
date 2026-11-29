"""The Phiegg icon as it is drawn: a vertical bar and a square cut in half, the halves on opposite sides (the mirror of
Phiogy's p), turned. Straight runs joined by arcs, every measure and radius fitted to the drawing.

python scripts/logo-bar-icon.py public/logo/phiegg-icon-drawing.png public/logo [name=value ...]

Upright (before the turn), in the drawing's pixels, y down, the bar's top-left at the origin:
- the bar: Bw wide, H tall, its pill (the slot) set in by the wall w from each side and ys from each end, round ends;
- the square's top half on the bar's right, Q wide and Hh tall from the top; its bottom half, the same turned half
  round, on the bar's left at the bottom;
- each half keeps half the square's counter: from the bar's side to w short of its outer side, w from its top, w
  short of where it was cut (its flat side);
- the outline is one eight-cornered shape (bar top-left, piece top-right, piece tip, waist, and their half turns);
  each corner has its own radius, the half turn the same, so the mark is the same after a half turn.
Phi-Pill's 3D form: the shape again swept 45 right and 45 down per 635 of height (depth, half as dark), the shape
(face), and the slot laid in as a light pill (seven tenths to white) instead of cut, as the font lays its pill.
Colourways come from logo-bar-icon.tsv: one colour, or two cut down the pill's axis (one hook each).
"""
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

src, out = Path(sys.argv[1]), Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
im = Image.open(src).convert('RGBA')
px = [p for p in im.getdata() if p[3] > 250]
FACE = '#%02x%02x%02x' % tuple(round(sum(p[i] for p in px) / len(px)) for i in range(3))
U = 8
target = np.asarray(im.getchannel('A').resize((im.width * U, im.height * U), Image.BICUBIC)) > 127
ty, tx = np.nonzero(target)
T_CX, T_CY = (tx.min() + tx.max()) / 2, (ty.min() + ty.max()) / 2
T_H = ty.max() - ty.min() + 1


def corners(poly, radii):
    """Each corner rounded at its radius. An edge is shared by its two corners: when their rounds would overlap on it,
    both shrink in proportion, so one big round (a circular top) can take most of a long edge."""
    n = len(poly)
    P = [np.array(q, float) for q in poly]
    geo = []
    for i in range(n):
        A, B = P[i - 1], P[(i + 1) % n]
        u = (A - P[i]) / np.linalg.norm(A - P[i]); v = (B - P[i]) / np.linalg.norm(B - P[i])
        th = math.acos(max(-1.0, min(1.0, float(u @ v))))
        geo.append((u, v, th, max(radii[i], 0.01) / math.tan(th / 2)))
    t = [g[3] for g in geo]
    for i in range(n):  # the edge from corner i to corner i+1
        j = (i + 1) % n
        L = np.linalg.norm(P[j] - P[i])
        if t[i] + t[j] > L:
            k = L / (t[i] + t[j]); t[i] *= k; t[j] *= k
    res = []
    for i, (u, v, th, _) in enumerate(geo):
        r = t[i] * math.tan(th / 2)
        bis = (u + v) / np.linalg.norm(u + v)
        res.append((P[i] + u * t[i], P[i] + v * t[i], P[i] + bis * (r / math.sin(th / 2)), r))
    return res


def rounded_pts(poly, radii, per=12):
    pts = []
    for s, e, c, r in corners(poly, radii):
        a0 = math.atan2(s[1] - c[1], s[0] - c[0]); a1 = math.atan2(e[1] - c[1], e[0] - c[0])
        d = (a1 - a0 + math.pi) % (2 * math.pi) - math.pi
        pts += [(c[0] + r * math.cos(a0 + d * k / per), c[1] + r * math.sin(a0 + d * k / per)) for k in range(per + 1)]
    return pts


def rounded_svg(poly, radii, f):
    cs = corners(poly, radii); s = ''
    for i, (a, b, c, r) in enumerate(cs):
        a2, b2 = f(a), f(b)
        s += ('M' if i == 0 else 'L') + f'{a2[0]:.2f} {a2[1]:.2f}'
        cross = (a[0] - c[0]) * (b[1] - c[1]) - (a[1] - c[1]) * (b[0] - c[0])
        s += f'A{r * SC:.2f} {r * SC:.2f} 0 0 {1 if cross > 0 else 0} {b2[0]:.2f} {b2[1]:.2f}'
    return s + 'Z'


NAMES = ['Bw', 'H', 'Q', 'Hh', 'w', 'ys', 'ang',
         'r_bar', 'r_round', 'r_tip', 'r_waist',      # outline: bar top-left, piece top-right, piece tip, waist
         'h_bar', 'h_round', 'h_tip', 'h_cut',          # half-counter: by the bar top, round top-right, tip, by the cut
         'c_in', 'c_top', 'c_out', 'c_cut']            # half-counter's edges: into the bar, from the top, from the outer side, from the cut
P0 = [26.6, 51.0, 19.4, 30.5, 9.5, 7.8, 47.0, 14.0, 16.0, 2.0, 4.0, 3.0, 9.0, 1.5, 2.0, 0.0, 9.5, 9.5, 9.5]
# The top half-counter's own edges, set only by the user (not fitted): t_in and t_out stand in for c_in and c_out on
# the top half alone, so the two halves can carry their thin wall in different places (the mark is then no longer the
# same after a half turn). Unset, the top half is the half turn of the bottom one.
TOP = {'t_in': None, 't_out': None}


def parts(v):
    p = dict(zip(NAMES, v))
    Bw, H, Q, Hh, w, ys = p['Bw'], p['H'], p['Q'], p['Hh'], p['w'], p['ys']
    turn = lambda q: (Bw - q[0], H - q[1])  # the half turn about the bar's centre
    half = [(0, 0), (Bw + Q, 0), (Bw + Q, Hh), (Bw, Hh)]
    hr = [p['r_bar'], p['r_round'], p['r_tip'], p['r_waist']]
    outline = half + [turn(q) for q in half]
    outline_r = hr + hr
    slot = [(w, ys), (Bw - w, ys), (Bw - w, H - ys), (w, H - ys)]
    sr = (Bw - 2 * w) / 2
    ci, ct, co, cc = p['c_in'], p['c_top'], p['c_out'], p['c_cut']
    edges = lambda i, o: [(Bw - i, ct), (Bw + Q - o, ct), (Bw + Q - o, Hh - cc), (Bw - i, Hh - cc)]
    ti = ci if TOP['t_in'] is None else TOP['t_in']
    to = co if TOP['t_out'] is None else TOP['t_out']
    cr = [p['h_bar'], p['h_round'], p['h_tip'], p['h_cut']]
    return p, (outline, outline_r), (slot, [sr] * 4), (edges(ti, to), cr), ([turn(q) for q in edges(ci, co)], cr)


def place(v):
    """Turn the upright mark and set it on the drawing: same height, same box centre."""
    p, (o, orr), *_ = parts(v)
    cx, cy = p['Bw'] / 2, p['H'] / 2
    a = math.radians(-p['ang']); ca, sa = math.cos(a), math.sin(a)
    spin = lambda q: ((q[0] - cx) * ca - (q[1] - cy) * sa, (q[0] - cx) * sa + (q[1] - cy) * ca)
    pts = np.array([spin(q) for q in rounded_pts(o, orr)])
    x0, y0 = pts.min(axis=0); x1, y1 = pts.max(axis=0)
    return spin, (x0, y0, x1, y1)


def raster(v):
    p, (o, orr), (sl, slr), (c1, c1r), (c2, c2r) = parts(v)
    spin, (x0, y0, x1, y1) = place(v)
    s = T_H / (y1 - y0)
    f = lambda pts: [((q[0] - (x0 + x1) / 2) * s + T_CX, (q[1] - (y0 + y1) / 2) * s + T_CY) for q in (spin(r) for r in pts)]
    img = Image.new('1', target.shape[::-1], 0); d = ImageDraw.Draw(img)
    d.polygon(f(rounded_pts(o, orr)), fill=1)
    for poly, rr in ((sl, slr), (c1, c1r), (c2, c2r)):
        d.polygon(f(rounded_pts(poly, rr)), fill=0)
    return np.asarray(img, dtype=bool)


def loss(v):
    try:
        if min(v[:15]) < 0.2 or min(v[16:]) < 0.5 or v[15] < -6 or v[15] > 8 or v[5] * 2 >= v[1] or v[4] * 2 >= v[0] or v[3] >= v[1]:
            return 10 ** 9
        return int(np.count_nonzero(raster(v) ^ target))
    except Exception:
        return 10 ** 9


best_v, best = None, None
for ang in (49.0, 47.0, 45.0, 43.0, 41.0):
    for grow in (0.0, 2.0, 4.0):
        v = list(P0); v[6] = ang; v[16] -= grow / 2; v[17] -= grow; v[18] -= grow / 2
        l = loss(v)
        if best is None or l < best:
            best, best_v = l, v
v = best_v
print('start', best, 'of', int(target.sum()), 'turn', v[6])
for step in (2.0, 1.0, 0.5, 0.25, 0.1):
    moved = True
    while moved:
        moved = False
        for i in range(len(v)):
            for sg in (1, -1):
                w2 = list(v); w2[i] += sg * step * (2 if i == 6 else 1)
                l = loss(w2)
                if l < best:
                    best, v, moved = l, w2, True
    print('step', step, 'mismatch', best, f'({100 * best / target.sum():.1f}%)')
# The user's changes over the fit, as name=value after the paths (e.g. r_tip=9 c_top=8.5): what they ask for wins.
for arg in sys.argv[3:]:
    name, value = arg.split('=')
    if name in TOP:
        TOP[name] = float(value)
    else:
        v[NAMES.index(name)] = float(value)
p = dict(zip(NAMES, v))
print({k: round(x, 2) for k, x in p.items()})

# Into a 100-unit box: the mark 76 tall, centred, room down and right for the depth.
p, (o, orr), (sl, slr), (c1, c1r), (c2, c2r) = parts(v)
spin, (x0, y0, x1, y1) = place(v)
SC = 76 / (y1 - y0)
DEPTH = 76 * 45 / 635
OX = (100 - DEPTH) / 2 - (x0 + x1) / 2 * SC
OY = (100 - DEPTH) / 2 - (y0 + y1) / 2 * SC
F = lambda q: (spin(q)[0] * SC + OX, spin(q)[1] * SC + OY)
# Arcs in the SVG are drawn after the turn, so the sweep is read from the turned points.
def svg_of(poly, rr):
    cs = corners(poly, rr); s = ''
    for i, (a, b, c, r) in enumerate(cs):
        a2, b2, c2_ = F(a), F(b), F(c)
        s += ('M' if i == 0 else 'L') + f'{a2[0]:.2f} {a2[1]:.2f}'
        cross = (a2[0] - c2_[0]) * (b2[1] - c2_[1]) - (a2[1] - c2_[1]) * (b2[0] - c2_[0])
        s += f'A{r * SC:.2f} {r * SC:.2f} 0 0 {1 if cross > 0 else 0} {b2[0]:.2f} {b2[1]:.2f}'
    return s + 'Z'


outline, slot, h1, h2 = svg_of(o, orr), svg_of(sl, slr), svg_of(c1, c1r), svg_of(c2, c2r)
mix = lambda col, other, t: '#' + ''.join(f'{round(a + (b - a) * t):02x}' for a, b in zip([int(col[i:i + 2], 16) for i in (1, 3, 5)], [int(other[i:i + 2], 16) for i in (1, 3, 5)]))
flat = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">'
        f'<path fill="{FACE}" fill-rule="evenodd" d="{outline} {slot} {h1} {h2}"/></svg>\n')
# The two sides of the pill's axis: each is one hook of the S (a half-square with its half of the bar), so a
# two-colour mark is cut lengthwise down the pill. Half-planes, big enough to cover the box.
ax0, ax1 = np.array(F((p['Bw'] / 2, -p['H']))), np.array(F((p['Bw'] / 2, 2 * p['H'])))
nrm = np.array([-(ax1 - ax0)[1], (ax1 - ax0)[0]]); nrm = nrm / np.linalg.norm(nrm) * 300
side = lambda s: 'M' + 'L'.join(f'{q[0]:.2f} {q[1]:.2f}' for q in (ax0, ax1, ax1 + s * nrm, ax0 + s * nrm)) + 'Z'
TOP_SIDE = 1 if np.dot(np.array(F((p['Bw'] + p['Q'], 0))) - ax0, nrm) > 0 else -1


def three_of(one, other):
    """Phi-Pill's three layers (depth, face, light pill) in one colour, or in two cut down the pill's axis."""
    def layers(col, clip=''):
        c = f' clip-path="url(#{clip})"' if clip else ''
        return (f'<path fill="{mix(col, "#000000", 0.5)}" fill-rule="evenodd" transform="translate({DEPTH:.2f} {DEPTH:.2f})"{c} d="{outline} {h1} {h2}"/>'
                f'<path fill="{col}" fill-rule="evenodd"{c} d="{outline} {h1} {h2}"/>'
                f'<path fill="{mix(col, "#ffffff", 0.7)}"{c} d="{slot}"/>')
    head = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">'
    if one == other:
        return head + layers(one) + '</svg>\n'
    clips = (f'<defs><clipPath id="top"><path d="{side(TOP_SIDE)}"/></clipPath>'
             f'<clipPath id="bottom"><path d="{side(-TOP_SIDE)}"/></clipPath></defs>')
    return head + clips + layers(one, 'top') + layers(other, 'bottom') + '</svg>\n'


# Colourways from logo-bar-icon.tsv (name, one, other): one is the top hook's colour, other the bottom's; "drawing" is
# the drawing's own colour. The first row is the icon itself (phiegg-icon-3d.svg), the rest phiegg-icon-3d-<name>.svg.
rows = [l.split('\t') for l in Path(__file__).with_suffix('.tsv').read_text(encoding='utf-8').splitlines()[1:] if l.strip()]
pick = lambda c: FACE if c == 'drawing' else c
for k, (name, one, other, *_) in enumerate(rows):
    (out / ('phiegg-icon-3d.svg' if k == 0 else f'phiegg-icon-3d-{name}.svg')).write_text(three_of(pick(one), pick(other)), encoding='utf-8')
(out / 'phiegg-icon-flat.svg').write_text(flat, encoding='utf-8')
# The parts as data, for marks drawn inline (site.json brand.sIcon): the outline, the pill, the two half-counters,
# and the depth's offset, all in the 100-unit box.
import json
(out / 'phiegg-icon-parts.json').write_text(json.dumps({'outline': outline, 'pill': slot, 'holes': f'{h1} {h2}', 'depth': round(DEPTH, 2)}), encoding='utf-8')
r = raster(v)
chk = np.zeros(target.shape + (3,), np.uint8) + 255
chk[target & r] = (241, 21, 162); chk[target & ~r] = (40, 160, 255); chk[~target & r] = (255, 170, 0)
Image.fromarray(chk).save(out / 'fit-check.png')
print('wrote', out)
