"""Turn OpenFreeMap z14 vector tiles into a compact city file for the Three.js view.

Run from the repo root after fetch_tiles.py. Output: public/stockholm/city.json with coordinates in decimeters, local to a center point.
x = east, y = north (the viewer maps y to -z).
"""
import glob, json, math, os, re, sys
import mapbox_vector_tile as mvt
from shapely.geometry import shape, box, Point, Polygon, MultiPolygon, LineString, mapping
from shapely.ops import unary_union, transform

Z = 14
TILES = "scripts/stockholm/tiles/*.pbf"
OUT = "public/stockholm/city.json"
LAT0, LON0 = 59.3330, 18.0600
def _tile_lat(y):
    return math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * y / 2 ** Z))))
_tiles = [tuple(map(int, re.findall(r"(\d+)_(\d+)_(\d+)", f)[0][1:])) for f in glob.glob(TILES)]
_xs = [t[0] for t in _tiles]; _ys = [t[1] for t in _tiles]
W = min(_xs) / 2 ** Z * 360 - 180
E = (max(_xs) + 1) / 2 ** Z * 360 - 180
N = _tile_lat(min(_ys))
S = _tile_lat(max(_ys) + 1)
KX = 111320 * math.cos(math.radians(LAT0))
KY = 110574

STOPS = [
    {"id": "comeon", "name": "ComeOn", "years": "2017 – 2019", "lat": 59.349778, "lon": 18.045479, "color": "#39F56A"},
    {"id": "pamind", "name": "Påmind", "years": "2019 – 2021", "lat": 59.3320535, "lon": 18.0667141, "color": "#FD968F"},
    {"id": "handelsbanken", "name": "Handelsbanken", "years": "2021 – 2025", "lat": 59.3361939, "lon": 18.0489721, "color": "#005FA5"},
    {"id": "ubiquiti", "name": "Ubiquiti", "years": "2025 – now", "lat": 59.3339930, "lon": 18.0662738, "color": "#006FFF"},
]

def ll_to_m(lon, lat):
    return ((lon - LON0) * KX, (lat - LAT0) * KY)

def tile_to_ll(x, y, tx, ty, extent):
    n = 2 ** Z
    lon = (tx + x / extent) / n * 360 - 180
    yy = (ty + y / extent) / n
    lat = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * yy))))
    return lon, lat

x0, y0 = ll_to_m(W, S)
x1, y1 = ll_to_m(E, N)
CLIP = box(x0, y0, x1, y1)

buildings, water, green, roads, paths = [], [], [], [], []
lanes = []  # road centerlines, for lane markings and traffic
walks = []  # footway and pedestrian street centerlines, for people
ROAD_W = {"motorway": 16, "trunk": 14, "primary": 12, "secondary": 10, "tertiary": 9, "minor": 7, "service": 4}
PATH_W = {"pedestrian": 4, "footway": 2.2, "cycleway": 2.2}

for f in sorted(glob.glob(TILES)):
    _, tx, ty = map(int, re.findall(r"(\d+)_(\d+)_(\d+)", f)[0])
    d = mvt.decode(open(f, "rb").read(), default_options={"y_coord_down": True})
    def proj(geom, extent):
        tile_clip = box(0, 0, extent, extent)
        g = geom.intersection(tile_clip)
        if g.is_empty:
            return g
        return transform(lambda xs, ys, zs=None: tuple(zip(*[ll_to_m(*tile_to_ll(a, b, tx, ty, extent)) for a, b in zip(xs, ys)])), g)
    for lname, layer in d.items():
        ext = layer.get("extent", 4096)
        for feat in layer["features"]:
            p = feat["properties"]
            gtype = feat["geometry"]["type"]
            try:
                geom = shape(feat["geometry"])
            except Exception:
                continue
            if not geom.is_valid:
                geom = geom.buffer(0)
            if lname == "building" and "Polygon" in gtype:
                if p.get("hide_3d"):
                    continue
                g = proj(geom, ext)
                h = float(p.get("render_height", 10) or 10)
                mh = float(p.get("render_min_height", 0) or 0)
                for poly in getattr(g, "geoms", [g]):
                    if isinstance(poly, Polygon) and poly.area > 4:
                        buildings.append((poly, h, mh))
            elif lname == "water" and "Polygon" in gtype:
                water.append(proj(geom, ext))
            elif lname == "landcover" and "Polygon" in gtype and p.get("class") in ("grass", "wood"):
                green.append(proj(geom, ext))
            elif lname == "landuse" and "Polygon" in gtype and p.get("class") in ("cemetery", "pitch", "playground"):
                green.append(proj(geom, ext))
            elif lname == "park" and "Polygon" in gtype:
                green.append(proj(geom, ext))
            elif lname == "transportation" and "LineString" in gtype:
                cls = p.get("class")
                if p.get("brunnel") == "tunnel":
                    continue
                if cls in ROAD_W:
                    line = proj(geom, ext)
                    roads.append(line.buffer(ROAD_W[cls] / 2, cap_style=2, join_style=2))
                    if cls != "service" and p.get("brunnel") != "tunnel":
                        lanes.append((cls, line))
                elif cls == "path" and p.get("subclass") in PATH_W:
                    line = proj(geom, ext)
                    paths.append(line.buffer(PATH_W[p.get("subclass")] / 2, cap_style=2, join_style=2))
                    walks.append(line)
            elif lname == "transportation" and "Polygon" in gtype:
                roads.append(proj(geom, ext))

def clean(geoms, simplify=1.0, min_area=20):
    u = unary_union([g for g in geoms if not g.is_empty]).intersection(CLIP).simplify(simplify)
    out = []
    for poly in getattr(u, "geoms", [u]):
        if isinstance(poly, Polygon) and poly.area >= min_area:
            out.append(poly)
    return out

def enc_poly(poly):
    def ring(r):
        cs = list(r.coords)[:-1]
        flat = []
        for x, y in cs:
            flat += [round(x * 10), round(y * 10)]
        return flat
    return [ring(poly.exterior)] + [ring(i) for i in poly.interiors]

water_p = clean(water, 1.5, 50)
water_u = unary_union(water_p)
green_p = [g for g in clean(green, 1.0, 30)]
green_p = [g.difference(water_u) for g in green_p]
green_p = [p for g in green_p for p in getattr(g, "geoms", [g]) if isinstance(p, Polygon) and p.area > 30]
road_p = clean(roads, 0.8, 10)
road_u = unary_union(road_p)
path_p = [p for g in clean(paths, 0.6, 6) for p in getattr(g.difference(road_u), "geoms", [g.difference(road_u)]) if isinstance(p, Polygon) and p.area > 6]

bout = []
for poly, h, mh in buildings:
    g = poly.intersection(CLIP).simplify(0.4)
    for pp in getattr(g, "geoms", [g]):
        if isinstance(pp, Polygon) and pp.area > 4:
            b = {"h": round(h, 1), "mh": round(mh, 1), "r": enc_poly(pp), "_poly": pp}
            # inset outline for the roof parapet, only on roofs big enough to read
            if pp.area > 60:
                inset = pp.buffer(-0.8, join_style=2).simplify(0.4)
                parts = [q for q in getattr(inset, "geoms", [inset]) if isinstance(q, Polygon) and q.area > 20]
                if parts:
                    b["ri"] = [enc_poly(q) for q in parts]
            bout.append(b)

# merge centerlines per class so markings run continuously
from shapely.ops import linemerge
lane_out = []
for cls in ("motorway", "trunk", "primary", "secondary", "tertiary", "minor"):
    ls = [l for c, l in lanes if c == cls]
    if not ls:
        continue
    merged = linemerge(unary_union(ls)).intersection(CLIP).simplify(1.0)
    for ln in getattr(merged, "geoms", [merged]):
        if isinstance(ln, LineString) and ln.length > 15:
            flat = []
            for x, y in ln.coords:
                flat += [round(x * 10), round(y * 10)]
            lane_out.append({"c": cls, "w": ROAD_W[cls], "p": flat})

# find the building under each stop
stops_out = []
for s in STOPS:
    x, y = ll_to_m(s["lon"], s["lat"])
    pt = Point(x, y)
    best, bestd = None, 1e9
    for i, b in enumerate(bout):
        dd = b["_poly"].distance(pt)
        if dd < bestd:
            best, bestd = i, dd
            if dd == 0:
                # prefer the tallest building containing the point
                pass
    hits = [i for i, b in enumerate(bout) if b["_poly"].contains(pt)]
    if hits:
        best = max(hits, key=lambda i: bout[i]["h"])
        bestd = 0
    so = {k: v for k, v in s.items() if k not in ("lat", "lon")}
    so.update({"x": round(x * 10), "y": round(y * 10), "building": best, "dist": round(bestd, 1),
               "footprint": round(bout[best]["_poly"].area), "height": bout[best]["h"]})
    stops_out.append(so)
    print(s["name"], "-> building", best, "dist", round(bestd, 1), "area", round(bout[best]["_poly"].area), "h", bout[best]["h"], file=sys.stderr)

for b in bout:
    del b["_poly"]

walk_out = []
walk_parts = [q for w in walks for q in getattr(w, "geoms", [w]) if isinstance(q, LineString) and q.length > 0.5]
merged_w = linemerge(unary_union(walk_parts)).intersection(CLIP).simplify(1.0)
for ln in getattr(merged_w, "geoms", [merged_w]):
    if isinstance(ln, LineString) and ln.length > 20:
        flat = []
        for x, y in ln.coords:
            flat += [round(x * 10), round(y * 10)]
        walk_out.append(flat)
print("walks", len(walk_out), file=sys.stderr)

city = {
    "unit": "dm",
    "center": {"lat": LAT0, "lon": LON0},
    "bounds": [round(x0 * 10), round(y0 * 10), round(x1 * 10), round(y1 * 10)],
    "stops": stops_out,
    "buildings": bout,
    "water": [enc_poly(p) for p in water_p],
    "green": [enc_poly(p) for p in green_p],
    "roads": [enc_poly(p) for p in road_p],
    "paths": [enc_poly(p) for p in path_p],
    "lanes": lane_out,
    "walks": walk_out,
}
os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, "w") as fh:
    json.dump(city, fh, separators=(",", ":"))
print("lanes", len(lane_out), file=sys.stderr)
print("buildings", len(bout), "water", len(water_p), "green", len(green_p), "roads", len(road_p), "paths", len(path_p), file=sys.stderr)
print("size MB", round(os.path.getsize(OUT) / 1e6, 2), file=sys.stderr)
