"""Green up the parts of the map people see: open lots and courtyards become grass with trees.

Run from the repo root last (after build_city.py, add_rail.py, add_landmarks.py, add_detail.py).
Only the focus areas change: around each workplace, the overview frame and the flight paths
between workplaces. The rest of the city stays as the map data has it.

- Open land (not a building, road, plaza, path, water, park or railway) in the focus areas, wide
  enough to read, becomes green: city.green.
- Sites listed in WOODS (the Hagastaden construction site north of ComeOn) become dense woods:
  city.woods (also green ground; the viewer plants trees closer together there).
- scripts/stockholm/overrides/*-green.json, hand-checked against Google Maps:
  {"green": [polygons], "woods": [polygons], "groves": [polygons], "paved": [polygons]}, each
  polygon a list of [x, y] in map meters (x east, y north). Paved areas never turn green. Groves
  are old parks and churchyards full of big trees: city.groves (green ground, the viewer plants
  big tall trees close together there).
"""
import glob, json, math, sys
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union
from shapely.strtree import STRtree

CITY = "public/stockholm/city.json"
WORKPLACE_R = 450  # m around each workplace
CORRIDOR = 220  # m either side of a flight path between two workplaces
OVERVIEW = box(-350, -700, 800, 520)  # what the resting overview shows (over Plattan)
OPENING = 3.0  # m: open land narrower than twice this stays as it is
MIN_AREA = 150  # m²
# Big open sites that become woods: the Hagastaden construction site north of ComeOn.
WOODS = [box(-1560, 1880, -560, 2290)]

city = json.load(open(CITY))
extra = {"green": [], "woods": [], "groves": [], "paved": []}
for path in sorted(glob.glob("scripts/stockholm/overrides/*-green.json")):
    spec = json.load(open(path))
    for key in extra:
        for pts in spec.get(key, []):
            if len(pts) >= 3:
                q = Polygon(pts)
                extra[key].append(q if q.is_valid else q.buffer(0))


def ring_poly(rings):
    outer = [(rings[0][i] / 10, rings[0][i + 1] / 10) for i in range(0, len(rings[0]), 2)]
    holes = [[(r[i] / 10, r[i + 1] / 10) for i in range(0, len(r), 2)] for r in rings[1:]]
    p = Polygon(outer, [h for h in holes if len(h) >= 3])
    return p if p.is_valid else p.buffer(0)


def polys(g):
    return [p for p in getattr(g, "geoms", [g]) if isinstance(p, Polygon) and not p.is_empty]


def enc_poly(poly):
    def ring(r):
        flat = []
        for x, y in list(r.coords)[:-1]:
            flat += [round(x * 10), round(y * 10)]
        return flat
    return [ring(poly.exterior)] + [ring(i) for i in poly.interiors]


stops = [(s["x"] / 10, s["y"] / 10) for s in city["stops"]]
focus = [OVERVIEW] + [Point(p).buffer(WORKPLACE_R) for p in stops]
for i in range(len(stops)):
    for j in range(i + 1, len(stops)):
        focus.append(LineString([stops[i], stops[j]]).buffer(CORRIDOR))
focus = unary_union(focus + WOODS)
x0, y0, x1, y1 = [v / 10 for v in city["bounds"]]
focus = focus.intersection(box(x0, y0, x1, y1))

# everything that already covers the ground in the focus areas
covers = []
for b in city["buildings"]:
    covers.append(ring_poly(b["r"]))
for key in ("roads", "paths", "water", "green", "railbed", "platforms"):
    for rings in city.get(key, []):
        covers.append(ring_poly(rings))
# the lanes themselves (some roads have no paving polygon), with their sidewalks
for lane in city.get("lanes", []):
    pts = [(lane["p"][i] / 10, lane["p"][i + 1] / 10) for i in range(0, len(lane["p"]), 2)]
    covers.append(LineString(pts).buffer(lane["w"] / 2 + 3.2, cap_style=2))
for w in city.get("walks", []):
    pts = [(w[i] / 10, w[i + 1] / 10) for i in range(0, len(w), 2)]
    if len(pts) > 1:
        covers.append(LineString(pts).buffer(1.6, cap_style=2))
tree = STRtree(covers)
near = [covers[i] for i in tree.query(focus)]
taken = unary_union([c for c in near if c.is_valid and not c.is_empty]).buffer(0.8)

open_land = focus.difference(taken)
if extra["paved"]:
    open_land = open_land.difference(unary_union(extra["paved"]))
# drop slivers: keep only what is wide enough to read as a lawn
open_land = open_land.buffer(-OPENING, join_style=2).buffer(OPENING, join_style=2)
lawns, woods = [], []
woods_area = unary_union(WOODS + extra["woods"])
for p in polys(open_land):
    if p.area < MIN_AREA:
        continue
    p = p.simplify(0.6)
    if p.intersects(woods_area) and p.intersection(woods_area).area > 0.5 * p.area:
        woods.append(p)
    else:
        lawns.append(p)

# hand-placed lawns and woods go in whole, over whatever open ground the data had
for key, out in (("green", lawns), ("woods", woods)):
    for q in extra[key]:
        for p in polys(q.difference(taken.buffer(-0.8)) if key == "green" else q):
            out.append(p)
city["green"] = city.get("green", []) + [enc_poly(p) for p in lawns]
city["woods"] = [enc_poly(p) for p in woods]
city["groves"] = [enc_poly(p) for q in extra["groves"] for p in polys(q)]
with open(CITY, "w") as fh:
    json.dump(city, fh, separators=(",", ":"))
print("focus area", round(focus.area / 1e6, 2), "km²; new lawns", len(lawns), round(sum(p.area for p in lawns)),
      "m²; woods", len(woods), round(sum(p.area for p in woods)), "m²; groves", len(city["groves"]),
      file=sys.stderr)
