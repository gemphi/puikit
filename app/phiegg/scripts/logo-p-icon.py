"""The Phiegg icon: Phi-Soft's small p and its half turn, with pills inset as in the Phiogy mark, in Phi-Pill's layers.

python p_icon.py <puikit root> <drawing.png> <out dir>

- The p: Phi-Soft's own outline and counter (smooth curves, from the font file).
- The pill in the stem, as in Phiogy's mark (app/phiogy/asset/icon/phiogy.svg): 0.42 of the stem wide, centred in
  it, from 66 above the baseline to 107 under the x-height (of 495), its top-left
  and bottom-right corners rounded at 0.455 of its width, the other two square.
- The S: the p and the p turned half round, joined; every counter and pill of both is cut through the joined shape.
  Where the copy sits (the turn's centre) and which weight are chosen by best overlap with the drawing.
- Phi-Pill's 3D form: the shape swept 45 right and 45 down per 635 of height as its depth, in a shade half as dark;
  the shape as its face; light pills (seven tenths to white) on the upright strokes would cover the cut pills, so the
  light goes on as the pills' own edge instead: each cut pill shows the depth through it, as the font's counters do.
"""
import json
import sys
from pathlib import Path

import numpy as np
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw

root, drawing, out = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3])
out.mkdir(parents=True, exist_ok=True)


def contours(weight):
    """The p's contours in font units, y down (top of x-height at 0, baseline at 495), flattened and as SVG."""
    f = TTFont(root / f'src/tokens/fonts/phi/Phi-Soft/PhiSoft-{weight}.woff2')
    gs, cmap = f.getGlyphSet(), f.getBestCmap()
    pen = DecomposingRecordingPen(gs); gs[cmap[ord('p')]].draw(pen)
    flat, svg, cur, s, last = [], [], [], '', None
    T = lambda p: (p[0], 495 - p[1])
    for op, args in pen.value:
        if op == 'moveTo':
            last = T(args[0]); cur = [last]; s = f'M{last[0]:.1f} {last[1]:.1f}'
        elif op == 'lineTo':
            last = T(args[0]); cur.append(last); s += f'L{last[0]:.1f} {last[1]:.1f}'
        elif op == 'qCurveTo':
            pts = [T(a) for a in args]
            # TrueType implied on-curve points between consecutive off-curve points
            seq = [last]
            for i, q in enumerate(pts[:-1]):
                seq.append(q)
                if i < len(pts) - 2:
                    seq.append(((q[0] + pts[i + 1][0]) / 2, (q[1] + pts[i + 1][1]) / 2))
            seq.append(pts[-1])
            for i in range(0, len(seq) - 2, 2):
                a, c, b = seq[i], seq[i + 1], seq[i + 2]
                for t in np.linspace(0, 1, 9)[1:]:
                    cur.append(((1 - t) ** 2 * a[0] + 2 * (1 - t) * t * c[0] + t * t * b[0], (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * c[1] + t * t * b[1]))
                s += f'Q{c[0]:.1f} {c[1]:.1f} {b[0]:.1f} {b[1]:.1f}'
            last = pts[-1]
        elif op == 'curveTo':
            c1, c2, b = (T(a) for a in args); a = last
            for t in np.linspace(0, 1, 9)[1:]:
                cur.append(tuple((1 - t) ** 3 * np.array(a) + 3 * (1 - t) ** 2 * t * np.array(c1) + 3 * (1 - t) * t * t * np.array(c2) + t ** 3 * np.array(b)))
            s += f'C{c1[0]:.1f} {c1[1]:.1f} {c2[0]:.1f} {c2[1]:.1f} {b[0]:.1f} {b[1]:.1f}'
            last = b
        elif op == 'closePath':
            flat.append(cur); svg.append(s + 'Z')
    order = sorted(range(len(flat)), key=lambda i: -np.ptp([p[0] for p in flat[i]]))
    return [flat[i] for i in order], [svg[i] for i in order]


def stem_pill(outer, counter):
    """Phiogy's stem pill, set in this p's stem: (x0, y0, x1, y1, r)."""
    x_out = min(p[0] for p in outer); x_in = min(p[0] for p in counter)
    stem = x_in - x_out
    # Phiogy's pill is 0.42 of the stem wide; here it is centred in the stem, so the p's pill and its half turn's
    # pill fall in one line in the shared stem and join into one long slot.
    w = 0.42 * stem; x0 = x_out + (stem - w) / 2
    return (x0, 107, x0 + w, 495 - 66, 0.455 * w)


def pill_pts(pl, n=10):
    x0, y0, x1, y1, r = pl
    pts = []
    for cx, cy, a0 in ((x0 + r, y0 + r, np.pi),):  # top-left round
        pts += [(cx + r * np.cos(a), cy + r * np.sin(a)) for a in np.linspace(a0, a0 + np.pi / 2, n)]
    pts += [(x1, y0)]
    cx, cy = x1 - r, y1 - r
    pts += [(cx + r * np.cos(a), cy + r * np.sin(a)) for a in np.linspace(0, np.pi / 2, n)]
    pts += [(x0, y1)]
    return pts


def pill_svg(pl):
    x0, y0, x1, y1, r = pl
    return (f'M{x0:.1f} {y0 + r:.1f}A{r:.1f} {r:.1f} 0 0 1 {x0 + r:.1f} {y0:.1f}L{x1:.1f} {y0:.1f}L{x1:.1f} {y1 - r:.1f}'
            f'A{r:.1f} {r:.1f} 0 0 1 {x1 - r:.1f} {y1:.1f}L{x0:.1f} {y1:.1f}Z')


def turn(pts, c):
    return [(2 * c[0] - x, 2 * c[1] - y) for x, y in pts]


# The drawing, as a mask in its own pixels (half way up its edge).
im = Image.open(drawing).convert('RGBA')
U = 8
target = np.asarray(im.getchannel('A').resize((im.width * U, im.height * U), Image.BICUBIC)) > 127
ty, tx = np.nonzero(target)
t_h = ty.max() - ty.min() + 1
t_box = (tx.min(), ty.min(), tx.max(), ty.max())


def spin(pts, ang, o):
    a = np.radians(ang); ca, sa = np.cos(a), np.sin(a)
    return [(o[0] + (x - o[0]) * ca - (y - o[1]) * sa, o[1] + (x - o[0]) * sa + (y - o[1]) * ca) for x, y in pts]


def render(weight_parts, c, ang=0.0):
    """The joined S with every counter and pill cut, scaled so its height matches the drawing's, placed on its box."""
    outer, counter, pill = weight_parts
    shapes_in = [outer, turn(outer, c)]
    holes = [counter, turn(counter, c), pill_pts(pill), turn(pill_pts(pill), c)]
    base = np.array(shapes_in[0] + shapes_in[1]); o = ((base[:, 0].min() + base[:, 0].max()) / 2, (base[:, 1].min() + base[:, 1].max()) / 2)
    shapes_in = [spin(q, ang, o) for q in shapes_in]; holes = [spin(q, ang, o) for q in holes]
    allp = np.array(shapes_in[0] + shapes_in[1])
    x0, y0 = allp.min(axis=0); x1, y1 = allp.max(axis=0)
    s = t_h / (y1 - y0)
    cx_t, cx_s = (t_box[0] + t_box[2]) / 2, (x0 + x1) / 2
    f = lambda pts: [((x - cx_s) * s + cx_t, (y - y0) * s + t_box[1]) for x, y in pts]
    img = Image.new('1', target.shape[::-1], 0); d = ImageDraw.Draw(img)
    for sh in shapes_in:
        d.polygon(f(sh), fill=1)
    for h in holes:
        d.polygon(f(h), fill=0)
    return np.asarray(img, dtype=bool), (x1 - x0) / (y1 - y0)


def score(parts, ang, lift=0.0):
    """The copy shares the p's stem: the half turn is about the middle of the stem, half way down the whole p
    (x-height top 0 to descender 767); `lift` nudges it up or down."""
    outer, counter, pill = parts
    x_out = min(q[0] for q in outer); x_in = min(q[0] for q in counter)
    c = ((x_out + x_in) / 2, (495 + 272) / 2 + lift)
    r, _ = render(parts, c, ang)
    return np.count_nonzero(r & target) / np.count_nonzero(r | target), c


best = None
for weight in ('Light', 'Regular', 'SemiBold', 'Bold'):
    flat, svg = contours(weight)
    outer, counter = flat[0], flat[1]
    parts = (outer, counter, stem_pill(outer, counter))
    for ang in np.arange(-70, 71, 1.0):
        for lift in (-80, -40, 0, 40, 80):
            iou, c = score(parts, ang, lift)
            if best is None or iou > best[0]:
                best = [iou, weight, 0, lift, ang, c]
    print(weight, 'best so far', [round(best[0], 3), best[1], best[3], best[4]])
iou, weight, dx, dy, ANG, c = best
print('chosen', weight, 'lift', dy, 'turned', ANG, 'overlap', round(iou, 3))

flat, svg = contours(weight)
outer, counter = flat[0], flat[1]
pill = stem_pill(outer, counter)
r, _ = render((outer, counter, pill), c, ANG)
chk = np.zeros(target.shape + (3,), np.uint8) + 255
chk[target & r] = (241, 21, 162); chk[target & ~r] = (40, 160, 255); chk[~target & r] = (255, 170, 0)
Image.fromarray(chk).save(out / 'fit-check.png')
json.dump({'weight': weight, 'dx': dx, 'dy': dy, 'turned': ANG, 'centre': c, 'overlap': iou, 'pill': pill}, open(out / 'choice.json', 'w'), indent=1)

# SVG: the joined outer shapes filled, every counter and pill cut through them by a mask; in a 100 box, 76 tall.
base = np.array(outer + turn(outer, c)); O = ((base[:, 0].min() + base[:, 0].max()) / 2, (base[:, 1].min() + base[:, 1].max()) / 2)
allp = np.array(spin(outer + turn(outer, c), ANG, O))
x0, y0 = allp.min(axis=0); x1, y1 = allp.max(axis=0)
S = 76 / (y1 - y0)
DEPTH = 76 * 45 / 635
OX = (100 - DEPTH - (x1 - x0) * S) / 2 - x0 * S
OY = (100 - DEPTH - 76) / 2 - y0 * S
g = f'matrix({S:.5f} 0 0 {S:.5f} {OX:.3f} {OY:.3f}) rotate({ANG:.2f} {O[0]:.1f} {O[1]:.1f})'
turned = f'rotate(180 {c[0]:.1f} {c[1]:.1f})'
body = f'<path d="{svg[0]}"/><path d="{svg[0]}" transform="{turned}"/>'
cuts = f'<path d="{svg[1]}"/><path d="{svg[1]}" transform="{turned}"/><path d="{pill_svg(pill)}"/><path d="{pill_svg(pill)}" transform="{turned}"/>'
FACE = '#f115a2'
mix = lambda col, o, t: '#' + ''.join(f'{round(a + (b - a) * t):02x}' for a, b in zip([int(col[i:i + 2], 16) for i in (1, 3, 5)], [int(o[i:i + 2], 16) for i in (1, 3, 5)]))
DARK, LIGHT = mix(FACE, '#000000', 0.5), mix(FACE, '#ffffff', 0.7)
mask = lambda mid: f'<mask id="{mid}" maskUnits="userSpaceOnUse" x="-2000" y="-2000" width="6000" height="6000"><rect x="-2000" y="-2000" width="6000" height="6000" fill="#fff"/><g fill="#000">{cuts}</g></mask>'
flat_svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g transform="{g}">'
            f'<defs>{mask("cut")}</defs><g mask="url(#cut)" fill="{FACE}">{body}</g></g></svg>\n')
# Phi-Pill's layers: the depth (the face's shape, counters open, swept down and right); the face with its counters
# open; and the stem's pills, not cut but laid on the face in the light tone, as the font lays its light pill on each
# upright stroke.
counters = f'<path d="{svg[1]}"/><path d="{svg[1]}" transform="{turned}"/>'
pills = f'<path d="{pill_svg(pill)}"/><path d="{pill_svg(pill)}" transform="{turned}"/>'
open_mask = f'<mask id="open" maskUnits="userSpaceOnUse" x="-2000" y="-2000" width="6000" height="6000"><rect x="-2000" y="-2000" width="6000" height="6000" fill="#fff"/><g fill="#000">{counters}</g></mask>'
three = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g transform="{g}"><defs>{open_mask}</defs>'
         f'<g transform="translate({DEPTH / S:.1f} {DEPTH / S:.1f})"><g mask="url(#open)" fill="{DARK}">{body}</g></g>'
         f'<g mask="url(#open)" fill="{FACE}">{body}</g>'
         f'<g fill="{LIGHT}">{pills}</g>'
         f'</g></svg>\n')
(out / 'phiegg-icon-flat.svg').write_text(flat_svg, encoding='utf-8')
(out / 'phiegg-icon.svg').write_text(three, encoding='utf-8')
print('wrote', out)
