"""Cut the map's big flat polygons into tiles, so the browser can triangulate them fast.

Run from the repo root last, after add_green.py (see README.md). Edits public/stockholm/city.json
in place and is safe to run again.

The road surface comes out of the map data as one polygon with thousands of holes (every block is
a hole). Triangulating a polygon with that many holes is slow: three's earcut joins each hole to
the outline one by one, so it took about 2.8 s of the map's 3.9 s build. Cut into 200 m tiles,
each piece has a handful of holes and the whole surface triangulates in a few milliseconds. The
tiles meet edge to edge on the grid, so nothing changes on screen.

Any polygon in these layers with more than HOLES holes or POINTS points is cut; the rest stay.
"""
import json
import shapely
from shapely.geometry import Polygon
from shapely.validation import make_valid

CITY = "public/stockholm/city.json"
LAYERS = ["roads", "paths", "green", "water", "woods", "groves"]
TILE = 2000  # decimeters: 200 m
HOLES = 40
POINTS = 2000


def to_polygon(rings):
    pts = [list(zip(r[0::2], r[1::2])) for r in rings if len(r) >= 6]
    if not pts:
        return None
    p = Polygon(pts[0], pts[1:])
    return p if p.is_valid else make_valid(p)


def to_rings(p):
    """A shapely polygon as the map's rings: flat [x, y, ...] in whole decimeters, outer first."""
    out = []
    for ring in [p.exterior, *p.interiors]:
        flat = []
        for x, y in list(ring.coords)[:-1]:
            flat += [round(x), round(y)]
        if len(flat) >= 6:
            out.append(flat)
    return out if out and len(out[0]) >= 6 else None


def polygons(g):
    if g.is_empty:
        return []
    if g.geom_type == "Polygon":
        return [g]
    if hasattr(g, "geoms"):
        return [q for part in g.geoms for q in polygons(part)]
    return []


def split(rings):
    p = to_polygon(rings)
    if p is None:
        return [rings]
    x0, y0, x1, y1 = p.bounds
    out = []
    tx = int(x0 // TILE) * TILE
    while tx < x1:
        ty = int(y0 // TILE) * TILE
        while ty < y1:
            piece = shapely.clip_by_rect(p, tx, ty, tx + TILE, ty + TILE)
            for q in polygons(piece):
                if q.area < 1:
                    continue
                r = to_rings(q)
                if r:
                    out.append(r)
            ty += TILE
        tx += TILE
    return out


city = json.load(open(CITY))
for layer in LAYERS:
    before = city.get(layer)
    if not before:
        continue
    after = []
    cut = 0
    for rings in before:
        if len(rings) - 1 > HOLES or sum(len(r) for r in rings) // 2 > POINTS:
            after += split(rings)
            cut += 1
        else:
            after.append(rings)
    if cut:
        print(f"{layer}: cut {cut} polygon(s), {len(before)} -> {len(after)} polygons")
    city[layer] = after

with open(CITY, "w") as fh:
    json.dump(city, fh, separators=(",", ":"))
