#!/usr/bin/env python3
"""Draw the phiogy robot: a small one, the phiogy mark itself come alive, as the couches of Once City are the mark's.

Its body and face are the mark (phikit appkit/app/phiogy/asset/icon/<mark>.svg, `phiogy` or `phiogy-chin`, as
robot.tsv says), read from the file, never redrawn: the rounded p with its foot, and the two pills cut in it, the
tall bar and the small one, are its eyes. Everything else is pills on the mark's own measures, as the mark is built
on the font's:
    stem            the small eye's width: every limb is a pill one stem thick, its ends fully round
    antenna         half a stem wide, half the small eye high, on the top of the mark, its tip a stem round
    arms            a stem thick and as long as the small eye, from the mark's sides at the eyes' middle
    foot            the mark's own foot at the left; a pill as high as it at the right, so it stands
    eyes            the two pills, open as the mark has them, or squashed (happy), shut (a thin pill), or slid a
                    quarter stem (up, side, down)
Colours are Phiogy's one blue (src/providers/palette.ts), never a second hue: the figure is lit as one body, its blue
whole at the left and eased into the same blue deeper at the right, white light over its lit side (the house's ground,
as phisvg's hue.ts draws it); the eyes in the palette's light, the antenna's tip and sparks the blue's own light tone. What neither says (which mark, how wide a picture is, each pose) is robot.tsv. Writes
media/phi-media/phiogy/robot/robot-<pose>.svg: the pictures are media (`cdn:phiogy/robot/...`), never committed.
    python robot.py
"""
import colorsys
import math
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
KIT = os.path.join(HERE, '..', '..')
OUT = os.path.join(KIT, 'media', 'phi-media', 'phiogy', 'robot')
PALETTE = os.path.join(KIT, 'src', 'providers', 'palette.ts')
ICON = os.path.join(KIT, '..', 'phikit', 'crates', 'appkit', 'app', 'phiogy', 'asset', 'icon')


def table(path):
    """The rows of a table: kind, name, value, between tabs."""
    rows = {}
    for line in open(path, encoding='utf-8'):
        cell = line.rstrip('\n').split('\t')
        if len(cell) == 3 and not line.startswith('#'):
            rows.setdefault(cell[0], {})[cell[1]] = cell[2]
    return rows


def palette():
    """Phiogy's colours as the kit keeps them: the grounds as written, the accents from [hue, saturation, lightness]."""
    line = next(line for line in open(PALETTE, encoding='utf-8') if "id: 'phiogy'" in line)
    hex_of = lambda name: re.search(name + r": '(#[0-9A-Fa-f]{6})'", line).group(1)

    def hsl(name):
        h, s, l = (float(v) for v in re.search(name + r': \[([\d., ]+)\]', line).group(1).split(','))
        r, g, b = colorsys.hls_to_rgb(h / 360, l / 100, s / 100)
        return '#%02x%02x%02x' % (round(r * 255), round(g * 255), round(b * 255))
    h, s, l = (float(v) for v in re.search(r'accent: \[([\d., ]+)\]', line).group(1).split(','))
    tone = lambda lightness: '#%02x%02x%02x' % tuple(round(v * 255) for v in colorsys.hls_to_rgb(h / 360, lightness / 100, s / 100))
    # One hue: the blue, the same blue deeper (what it eases into), and its light tone (the lit tip).
    return {'light': hex_of('lightSeed'), 'blue': hsl('accent'), 'deep': tone(l - 18), 'sky': tone(min(92, l + 24))}


def ease(t):
    """The house's smootherstep: level where it leaves and where it lands, so no place shows where the light turns."""
    return t * t * t * (t * (6 * t - 15) + 10)


def body(c, x0, x1, light=0.34, steps=16, start=0.0, end=0.81):
    """The figure's one ground, across its whole width: the blue whole at the left, eased into the same blue deeper by
    `end` (the kit's 30% / 64% marks, landing half as far again), and white light over the lit side falling away as
    (1-t)^2.2. Each stop is the three laid over one another, so the body stays whole wherever it stands."""
    rgb = lambda h: [int(h[i:i + 2], 16) for i in (1, 3, 5)]
    blue, deep = rgb(c['blue']), rgb(c['deep'])
    stops = []
    for i in range(steps + 1):
        at = i / steps
        k = ease(min(1.0, max(0.0, (at - start) / (end - start))))
        base = [b * (1 - k) + d * k for b, d in zip(blue, deep)]
        w = light * (1 - at) ** 2.2
        col = '#%02x%02x%02x' % tuple(round(v * (1 - w) + 255 * w) for v in base)
        stops.append(f'<stop offset="{at * 100:.2f}%" stop-color="{col}"/>')
    return (f'<defs><linearGradient id="body" gradientUnits="userSpaceOnUse" x1="{x0:.1f}" y1="0" x2="{x1:.1f}" y2="0">'
            + ''.join(stops) + '</linearGradient></defs>')


def mark(name):
    """The mark's outline and its two eyes, each a path and its box (left, top, right, bottom)."""
    d = re.search(r' d="([^"]+)"', open(os.path.join(ICON, name + '.svg'), encoding='utf-8').read()).group(1)
    parts = [p + 'Z' for p in d.split('Z') if p.strip()]

    def box(part):
        # Every point of these shapes ends a line or a corner: the numbers after M and L in pairs, and an arc's last two.
        xs, ys = [], []
        for cmd, args in re.findall(r'([MLAZ])([^MLAZ]*)', part):
            n = [float(v) for v in args.replace(',', ' ').split()]
            if cmd == 'A':
                for i in range(0, len(n), 7):
                    xs.append(n[i + 5]); ys.append(n[i + 6])
            else:
                xs += n[0::2]; ys += n[1::2]
        return min(xs), min(ys), max(xs), max(ys)
    return [(p, box(p)) for p in parts]


def pill(x0, y0, x1, y1, fill):
    w, h = x1 - x0, y1 - y0
    return f'<rect x="{x0:.1f}" y="{y0:.1f}" width="{w:.1f}" height="{h:.1f}" rx="{min(w, h) / 2:.1f}" fill="{fill}"/>'


def limb(x, y, length, degrees, side, stem, fill):
    """A pill one stem thick from (x, y), hanging at 0 degrees and swung out (to `side`) and up as the angle grows."""
    a = math.radians(degrees)
    ex, ey = x + side * math.sin(a) * length, y + math.cos(a) * length
    return f'<path d="M{x:.1f},{y:.1f} L{ex:.1f},{ey:.1f}" stroke="{fill}" stroke-width="{stem:.1f}" stroke-linecap="round" fill="none"/>'


def figure(t, c, pose):
    (outline, (ox0, oy0, ox1, oy1)), (_, bar), (_, dot) = mark(t['mark']['face'])
    stem, tall = dot[2] - dot[0], (dot[3] - dot[1]) / 2
    left, right, eyes, spark = t['pose'][pose].split()
    # The canvas in the mark's units: room for the antenna and a spark above, the arms at the sides, the feet under.
    room = stem * 2.4
    vx, vy, vw, vh = ox0 - room, oy0 - tall - room * 1.3, (ox1 - ox0) + room * 2, (oy1 - oy0) + tall + room * 1.6
    width = float(t['size']['width'])
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vx:.1f} {vy:.1f} {vw:.1f} {vh:.1f}" width="{width:g}" height="{width * vh / vw:.0f}" role="img">',
           f'<title>phiogy robot, {pose}</title>',
           '<desc>The phiogy robot: the phiogy mark, a rounded p with its foot, standing on two feet, its two cut pills its '
           f'eyes, with pill arms and a pill antenna lit at the tip. Pose: {pose}.</desc>', body(c, vx, vx + vw)]
    middle, eye_mid = (ox0 + ox1) / 2, (bar[1] + bar[3]) / 2
    # The arms from the sides at the eyes' middle, behind the mark.
    out.append(limb(ox0 + stem / 2, eye_mid, tall * 2, float(left), -1, stem, 'url(#body)'))
    out.append(limb(ox1 - stem / 2, eye_mid, tall * 2, float(right), 1, stem, 'url(#body)'))
    # The antenna: half a stem wide, half the small eye high, on the top, and its lit tip.
    out.append(pill(middle - stem / 4, oy0 - tall, middle + stem / 4, oy0 + stem, 'url(#body)'))
    out.append(f'<circle cx="{middle:.1f}" cy="{oy0 - tall:.1f}" r="{stem / 2:.1f}" fill="{c["sky"]}"/>')
    # The second foot at the right: as high as the mark's own foot, which is the mark's height under its bowl.
    foot = oy1 - bar[3]
    out.append(pill(middle + stem / 2, oy1 - foot * 0.6, ox1 - stem * 0.6, oy1, 'url(#body)'))
    # The mark, filled whole; the eyes over it.
    out.append(f'<path d="{outline}" fill="url(#body)"/>')
    for (x0, y0, x1, y1) in (bar, dot):
        h = y1 - y0
        match eyes:
            case 'happy':
                y0, y1 = y0 + h * 0.3, y1 - h * 0.3
            case 'shut':
                y0, y1 = (y0 + y1) / 2 - stem * 0.18, (y0 + y1) / 2 + stem * 0.18
            case 'up':
                y0, y1 = y0 - stem / 4, y1 - stem / 4
            case 'side':
                x0, x1 = x0 + stem / 4, x1 + stem / 4
            case 'down':
                y0, y1 = y0 + stem / 4, y1 + stem / 4
            case _:
                pass
        out.append(pill(x0, y0, x1, y1, c['light']))
    # A thought, three dots rising by the antenna; or a cheer, three short pills over it.
    match spark:
        case 'thought':
            out.append(''.join(f'<circle cx="{middle + stem * (1.2 + i * 1.1):.1f}" cy="{oy0 - tall - stem * (0.2 + i * 0.9):.1f}" r="{stem * (0.18 + i * 0.1):.1f}" fill="{c["sky"]}"/>' for i in range(3)))
        case 'cheer':
            for a in (-45, 0, 45):
                ax, ay = math.sin(math.radians(a)), -math.cos(math.radians(a))
                r1, r2 = stem * 1.2, stem * 2.1
                out.append(f'<path d="M{middle + ax * r1:.1f},{oy0 - tall + ay * r1:.1f} L{middle + ax * r2:.1f},{oy0 - tall + ay * r2:.1f}" stroke="{c["sky"]}" stroke-width="{stem * 0.4:.1f}" stroke-linecap="round"/>')
        case _:
            pass
    out.append('</svg>')
    return '\n'.join(out) + '\n'


def main():
    t, c = table(os.path.join(HERE, 'robot.tsv')), palette()
    os.makedirs(OUT, exist_ok=True)
    for pose in t['pose']:
        with open(os.path.join(OUT, f'robot-{pose}.svg'), 'w', encoding='utf-8', newline='\n') as f:
            f.write(figure(t, c, pose))
    print('drew', len(t['pose']), 'pictures into', os.path.relpath(OUT, KIT), 'with the mark', t['mark']['face'])


if __name__ == '__main__':
    main()
