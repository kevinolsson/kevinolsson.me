"""Trace a flat-colored logo image into a single-path SVG the map can extrude into raised letters.

Usage: python scripts/stockholm/trace_logo.py <image> <out.svg> [y0 y1]
  y0, y1: the band of the image to trace, as shares of its height (e.g. 0.8 1.0 for a wordmark
  under a logomark). Dark-on-light or colored-on-white both work: it keeps pixels that differ
  clearly from the background (the top-left corner's color).

Each shape's outline (and its holes) becomes a subpath; the path uses fill-rule evenodd, so holes
(the B's, the Q's) stay open.
"""
import sys
import numpy as np
from PIL import Image
from skimage import measure

img = Image.open(sys.argv[1]).convert("RGB")
a = np.asarray(img).astype(float)
h, w, _ = a.shape
y0, y1 = (float(sys.argv[3]), float(sys.argv[4])) if len(sys.argv) > 4 else (0, 1)
a = a[int(h * y0):int(h * y1)]
bg = a[0, 0]
# how far each pixel is from the background, 0..1: contouring at 0.5 follows the anti-aliased
# edge between pixels, so outlines come out smooth rather than in pixel steps
diff = np.linalg.norm(a - bg, axis=2)
soft = np.pad(np.clip(diff / max(diff.max(), 1), 0, 1), 2)
mask = soft > 0.5
rows = np.where(mask.any(axis=1))[0]
cols = np.where(mask.any(axis=0))[0]
top, left = rows.min(), cols.min()
paths = []
for c in measure.find_contours(soft, 0.5):
    c = measure.approximate_polygon(c, tolerance=1.3)
    if len(c) < 4:
        continue
    pts = [(x - left, y - top) for y, x in c[:-1]]
    paths.append("M" + " L".join(f"{x:.1f} {y:.1f}" for x, y in pts) + " Z")
vw = cols.max() - left + 1
vh = rows.max() - top + 1
svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {vw} {vh}">
  <!-- traced by scripts/stockholm/trace_logo.py from {sys.argv[1].split("/")[-1]} -->
  <path fill-rule="evenodd" d="{" ".join(paths)}"/>
</svg>
'''
open(sys.argv[2], "w").write(svg)
print(len(paths), "outlines", vw, "x", vh, file=sys.stderr)
