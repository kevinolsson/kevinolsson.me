"""Draw the UBIQUITI wordmark as clean geometry: straight stems, true circles and arcs.

Usage: python scripts/stockholm/ubiquiti_wordmark.py src/components/StockholmMap/assets/ubiquiti-wordmark.svg \
           [src/components/StockholmMap/assets/ubiquiti-u.svg]

The second file, if given, gets the U from the same logo: a thick U whose right stem steps down,
with three pixel squares flying off its top right.

The letters are measured off the logo Kevin sent (cap height 148 px, strokes 30 px) and rebuilt
from rectangles and arcs, so the raised letters on the map come out smooth instead of following
a pixel trace. Each letter is one outline plus its counters; the path uses fill-rule evenodd.
"""
import math
import sys

STEP = math.radians(3)  # one point every 3 degrees along an arc

TOP = 942.0
BASE = 1090.0
STROKE = 30.0


def arc(cx, cy, r, a0, a1, ry=None):
    """Points along an arc from angle a0 to a1 (degrees, SVG y down, so +90 points down)."""
    ry = r if ry is None else ry
    a0, a1 = math.radians(a0), math.radians(a1)
    n = max(2, int(abs(a1 - a0) / STEP) + 1)
    return [(cx + r * math.cos(a0 + (a1 - a0) * k / (n - 1)),
             cy + ry * math.sin(a0 + (a1 - a0) * k / (n - 1))) for k in range(n)]


def rect(x0, y0, x1, y1):
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


def letter_u(x0):
    w, r_out = 125.0, 62.5
    cx = x0 + w / 2
    cy = BASE + 3 - r_out  # the bowl dips a touch under the baseline, like the logo
    r_in = r_out - STROKE
    # down the left stem, round the inner bowl, up and down the right stem, back round the outside
    pts = [(x0, TOP), (x0 + STROKE, TOP), (x0 + STROKE, cy)] + arc(cx, cy, r_in, 180, 0)[1:-1] + \
          [(x0 + w - STROKE, cy), (x0 + w - STROKE, TOP), (x0 + w, TOP), (x0 + w, cy)] + \
          arc(cx, cy, r_out, 0, 180)[1:-1] + [(x0, cy)]
    return [pts]


def letter_b(x0):
    # stem, an upper bowl and a slightly bigger lower bowl, meeting at a notch on the right
    c1, r1 = (x0 + 67.5, 977.5), 35.5
    c2, r2 = (x0 + 68.5, 1048.5), 41.5
    d = math.dist(c1, c2)
    a = (d * d + r1 * r1 - r2 * r2) / (2 * d)
    h = math.sqrt(r1 * r1 - a * a)
    ux, uy = (c2[0] - c1[0]) / d, (c2[1] - c1[1]) / d
    px, py = c1[0] + a * ux, c1[1] + a * uy
    meet = (px + h * uy, py - h * ux)  # the right-hand crossing
    t1 = math.degrees(math.atan2(meet[1] - c1[1], meet[0] - c1[0]))
    t2 = math.degrees(math.atan2(meet[1] - c2[1], meet[0] - c2[0]))
    outer = [(x0, TOP), (c1[0], TOP)] + arc(*c1, r1, -90, t1)[1:] + arc(*c2, r2, t2, 90)[1:] + [(x0, BASE)]
    sx = x0 + STROKE
    up = [(sx, 968.0), (x0 + 55.5, 968.0)] + arc(x0 + 55.5, 985.5, 17.5, -90, 90)[1:-1] + [(x0 + 55.5, 1003.0), (sx, 1003.0)]
    lo = [(sx, 1029.0), (x0 + 62.0, 1029.0)] + arc(x0 + 62.0, 1047.0, 18.0, -90, 90)[1:-1] + [(x0 + 62.0, 1065.0), (sx, 1065.0)]
    return [outer, up, lo]


def letter_i(x0):
    return [rect(x0, TOP, x0 + STROKE, BASE)]


def letter_q(x0):
    # a round O (its counter a touch taller than wide) with a slanted tail out of the bottom right
    R = 76.75
    cx, cy = x0 + R, 1016.0
    # where the tail leaves the ring: two points on the outer circle
    t_left, t_right = 71.4, 44.7
    ring = arc(cx, cy, R, t_left, t_right + 360)
    p1, p2 = ring[0], ring[-1]
    # the tail: down and to the right from the gap in the ring, to under the baseline
    outer = ring + [(p2[0] + 35.0, 1112.0), (p1[0] + 25.0, 1112.0)]
    counter = arc(cx, cy + 0.5, 43.5, 0, 360, ry=50.5)[:-1]
    return [outer, counter]


def letter_t(x0):
    w = 122.0
    sx = x0 + (w - STROKE) / 2
    return [[(x0, TOP), (x0 + w, TOP), (x0 + w, TOP + 26), (sx + STROKE, TOP + 26), (sx + STROKE, BASE),
             (sx, BASE), (sx, TOP + 26), (x0, TOP + 26)]]


# letter, its left edge (px in the logo)
WORD = [(letter_u, 557), (letter_b, 708), (letter_i, 843), (letter_q, 895), (letter_u, 1070),
        (letter_i, 1221), (letter_t, 1271), (letter_i, 1413)]

subpaths = [p for make, x in WORD for p in make(float(x))]
xs = [x for p in subpaths for x, _ in p]
ys = [y for p in subpaths for _, y in p]
x0, y0 = min(xs), min(ys)
d = " ".join("M" + " L".join(f"{x - x0:.2f} {y - y0:.2f}" for x, y in p) + " Z" for p in subpaths)
svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {max(xs) - x0:.1f} {max(ys) - y0:.1f}">
  <!-- drawn by scripts/stockholm/ubiquiti_wordmark.py: the UBIQUITI wordmark from stems and arcs -->
  <path fill-rule="evenodd" d="{d}"/>
</svg>
'''
open(sys.argv[1], "w").write(svg)
print(len(subpaths), "outlines", file=sys.stderr)


def write(path, subs, note):
    xs = [x for p in subs for x, _ in p]
    ys = [y for p in subs for _, y in p]
    x0, y0 = min(xs), min(ys)
    d = " ".join("M" + " L".join(f"{x - x0:.2f} {y - y0:.2f}" for x, y in p) + " Z" for p in subs)
    open(path, "w").write(f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {max(xs) - x0:.1f} {max(ys) - y0:.1f}">
  <!-- drawn by scripts/stockholm/ubiquiti_wordmark.py: {note} -->
  <path fill-rule="evenodd" d="{d}"/>
</svg>
''')


if len(sys.argv) > 2:
    # the U, measured off the same logo (px): stems 199 wide, the bowl round about (999.5, 416.5)
    cx, cy, r_out, r_in = 999.5, 416.5, 398.5, 199.5
    u = [(601.0, 18.0), (800.0, 18.0), (800.0, cy)] + arc(cx, cy, r_in, 180, 0)[1:-1] + \
        [(1199.0, cy), (1199.0, 262.0), (1298.0, 262.0), (1298.0, 362.0), (1398.0, 362.0), (1398.0, cy)] + \
        arc(cx, cy, r_out, 0, 180)[1:-1] + [(601.0, cy)]
    squares = [rect(1225, 87, 1297, 160), rect(1299, 162, 1398, 260), rect(1325, 12, 1373, 61)]
    write(sys.argv[2], [u] + squares, "the U from the Ubiquiti logo, with its pixels")
