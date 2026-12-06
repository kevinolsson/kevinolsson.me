"""Swap the map-tile buildings in a focus area (Central) for detailed OpenStreetMap buildings.

Run from the repo root after build_city.py, add_rail.py and add_landmarks.py. The tiles merge
neighboring buildings of the same height and round heights; OpenStreetMap has each building on its
own, with floor counts, wall and roof colors, roof shapes and building parts (spires, towers).
Read through the Overpass API, cached in scripts/stockholm/cache/central.json (not committed).

Buildings it writes may carry, besides h, mh, r and ri:
- c, rc: wall and roof color (0xRRGGBB)
- rs: roof shape, "p" = pyramid (spires, domes, pyramidal roofs), "h" = hipped (a pitched roof:
  sloped sides up to a flat top shrunk toward the middle by rk)
- rh: roof height in m (included in h)
The workplaces are matched to the new buildings again.
"""
import glob, json, math, os, sys, time, urllib.error, urllib.parse, urllib.request
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import linemerge, polygonize, unary_union

CITY = "public/stockholm/city.json"
CACHE = "scripts/stockholm/cache/{}.json"
OVERRIDES = "scripts/stockholm/overrides/*.json"
LAT0, LON0 = 59.3330, 18.0600
KX = 111320 * math.cos(math.radians(LAT0))
KY = 110574
# Areas with detailed buildings: what the overview, the workplaces and the flights show.
AREAS = {
    "central": (59.3285, 18.0480, 59.3385, 18.0770),  # the station, Klara, Sergels torg, Hötorget, NK
    "barnhus": (59.3330, 18.0420, 59.3385, 18.0480),  # west of Handelsbanken, by Barnhusbron
    "vasastan": (59.3385, 18.0420, 59.3455, 18.0640),  # between Central and ComeOn
    "comeon": (59.3455, 18.0340, 59.3535, 18.0580),  # Torsplan and Hagastaden
}
LEVEL = 3.3  # m per floor
PITCHED = {"gabled", "hipped", "gambrel", "mansard", "half-hipped", "many", "crosspitched",
           "quadruple_saltbox", "saltbox", "skillion", "side_hipped", "round", "pitched"}
POINTED = {"pyramidal", "spire", "cone", "dome", "onion", "conical"}

# Workplaces that are a whole block: these buildings merge into one branded building.
# osm: OSM way ids; tile: a box (m) where the map tiles' footprint fills a gap in OSM.
HEROES = {
    # Stadshypotek: the star-shaped west wing is missing in OSM, the tiles have it
    "handelsbanken": {"osm": [1368280890, 1368280888], "tile": (-670, 341, -600, 417),
                      "c": "#C97A5C", "rc": "#C3CBC4"},  # brick, light patinated roofs
    # Epicenter: the two office buildings and the glass atrium between them
    "ubiquiti": {"osm": [24968208, 1377375560, 1377375559], "c": "#EEEDE9", "rc": "#BABEC3"},
}

# Neighbours a workplace takes in when it builds up into its exaggerated version, as a map point
# (m) inside each: ComeOn's long slab to the south, under its giant roulette; the block east of
# Påmind, which its giant P's bowl reaches into.
ANNEX = {"comeon": [(-795, 1800)], "pamind": [(440, -110)]}

# Left out: construction sites (and Hagastaden's unbuilt plots), so the woods north of ComeOn fill them.
DROP = {1445275484, 1445273909, 1445273911}  # Getingen, Genomet, Lipiden

# Untagged older buildings get Stockholm's colors: plastered facades and dark tin roofs.
OLD_WALLS = [0xE9C27D, 0xEFD9A6, 0xE6A887, 0xDA9271, 0xF1E6CF, 0xD9C7A3, 0xE2B48C]
OLD_ROOFS = [(0.6, 0x3E4247), (0.15, 0x4C5056), (0.15, 0xA9503B), (0.1, 0x6FB59C)]
OLD_KINDS = {"apartments", "residential", "house", "yes", "dormitory", "terrace"}

# OSM color names to toy-map colors (softened, so the city stays in one palette).
NAMED = {
    "black": 0x3A3D42, "darkgray": 0x55595F, "darkgrey": 0x55595F, "gray": 0x6E7278, "grey": 0x6E7278,
    "dimgray": 0x5F6368, "lightgray": 0xBDC0C4, "lightgrey": 0xBDC0C4, "silver": 0xC4C7CB,
    "white": 0xF4F2ED, "ivory": 0xF5F0E1, "beige": 0xE8DCC4, "linen": 0xF1E9DC,
    "yellow": 0xEED7A1, "lightyellow": 0xF3E9C4, "khaki": 0xE2D29C, "gold": 0xE9C56E,
    "orange": 0xE6A66E, "salmon": 0xE59A82, "darksalmon": 0xDC9A84, "pink": 0xEFB7B5,
    "red": 0xB4533C, "firebrick": 0xA94A3A, "darkred": 0x8E3B30, "maroon": 0x7E3A31, "brown": 0x8A6A55,
    "sienna": 0x9C6A4E, "tan": 0xD8BE98, "green": 0x5E9E7E, "darkgreen": 0x4C7D63,
    "mediumaquamarine": 0x6FB59C, "aquamarine": 0x7FC7B0, "teal": 0x4E8F8C, "seagreen": 0x5A9C7A,
    "blue": 0x4E78B0, "lightblue": 0xA9CBE0, "steelblue": 0x5B83A8, "navy": 0x34476B,
    "lightgreen": 0x8CC6B2, "palegreen": 0x9ED2B8, "mediumseagreen": 0x5FAE8A, "olive": 0x8A8A55,
    "cream": 0xF3EBD6, "wheat": 0xEED9B0, "peru": 0xC98A5A, "chocolate": 0xA9643F, "coral": 0xE88C6E,
    "rosybrown": 0xC29A90, "slategray": 0x6F7A86, "slategrey": 0x6F7A86, "lightslategray": 0x8A96A3,
}


def ll(lon, lat):
    return ((lon - LON0) * KX, (lat - LAT0) * KY)


def fetch(name, bbox):
    path = CACHE.format(name)
    if os.path.exists(path):
        return json.load(open(path))
    S, W, N, E = bbox
    b = f"({S},{W},{N},{E})"
    q = f"""[out:json][timeout:120];
(way["building"]{b};way["building:part"]{b};relation["building"]{b};relation["building:part"]{b};);
out geom;"""
    for attempt in range(5):
        try:
            req = urllib.request.Request(
                "https://overpass-api.de/api/interpreter",
                data=urllib.parse.urlencode({"data": q}).encode(),
                headers={"User-Agent": "stockholm-map-build/1.0"},
            )
            data = json.load(urllib.request.urlopen(req, timeout=180))
            break
        except (urllib.error.HTTPError, urllib.error.URLError, TimeoutError) as err:
            print("overpass busy, retrying:", err, file=sys.stderr)
            time.sleep(15 * (attempt + 1))
    else:
        raise SystemExit("Overpass did not answer")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    json.dump(data, open(path, "w"))
    return data


def hash01(n, salt):
    x = (n * 2654435761 + salt * 97531) & 0xFFFFFFFF
    x ^= x >> 15
    x = (x * 2246822519) & 0xFFFFFFFF
    x ^= x >> 13
    return x / 0xFFFFFFFF


def color(v, soften=0.15):
    if not v:
        return None
    v = v.strip().lower()
    if v.startswith("#") and len(v) in (4, 7):
        if len(v) == 4:
            v = "#" + "".join(ch * 2 for ch in v[1:])
        try:
            c = int(v[1:], 16)
        except ValueError:
            return None
        # soften toward the map's light palette
        r, g, b = c >> 16, (c >> 8) & 255, c & 255
        r, g, b = (round(x + (240 - x) * soften) for x in (r, g, b))
        return (r << 16) | (g << 8) | b
    return NAMED.get(v)


def num(v):
    if v is None:
        return None
    try:
        return float(str(v).replace(",", ".").split()[0].rstrip("m"))
    except ValueError:
        return None


def merge_lines(lines):
    u = unary_union(lines)
    return [u] if isinstance(u, LineString) else linemerge(u)


def polygon_of(e):
    if e["type"] == "way":
        pts = [ll(g["lon"], g["lat"]) for g in e.get("geometry", [])]
        if len(pts) < 4:
            return None
        p = Polygon(pts)
        return p if p.is_valid else p.buffer(0)
    outers, inners = [], []
    for m in e.get("members", []):
        if m.get("type") != "way" or not m.get("geometry"):
            continue
        line = LineString([ll(g["lon"], g["lat"]) for g in m["geometry"]])
        (inners if m.get("role") == "inner" else outers).append(line)
    if not outers:
        return None
    shell = unary_union(list(polygonize(merge_lines(outers))))
    if inners:
        holes = unary_union(list(polygonize(merge_lines(inners))))
        shell = shell.difference(holes)
    return shell if shell.is_valid else shell.buffer(0)


def polys(g):
    return [p for p in getattr(g, "geoms", [g]) if isinstance(p, Polygon) and not p.is_empty]


def enc_poly(poly):
    def ring(r):
        flat = []
        for x, y in list(r.coords)[:-1]:
            flat += [round(x * 10), round(y * 10)]
        return flat
    return [ring(poly.exterior)] + [ring(i) for i in poly.interiors]


city = json.load(open(CITY))
boxes = []
for name, (S, W, N, E) in AREAS.items():
    x0, y0 = ll(W, S)
    x1, y1 = ll(E, N)
    boxes.append(box(x0, y0, x1, y1))
AREA = unary_union(boxes)

# hand-tuned looks per building (OSM way id -> {"c", "rc", "h", "roof"}), checked against Google Maps
overrides = {}
for path in sorted(glob.glob(OVERRIDES)):
    if path.endswith("-green.json") or path.endswith("-bridge.json"):
        continue  # lawns, woods and paved areas: add_green.py; bridges: below
    for k, v in json.load(open(path)).items():
        overrides[int(k)] = v

# heights of the tile buildings, as a fallback where OSM has no floor count
tile_polys = []
keep = []
for b in city["buildings"]:
    ring = b["r"][0]
    pts = [(ring[i] / 10, ring[i + 1] / 10) for i in range(0, len(ring), 2)]
    p = Polygon(pts)
    if not p.is_valid:
        p = p.buffer(0)
    if AREA.contains(p.representative_point()):
        tile_polys.append((p, b["h"], b))
    else:
        keep.append(b)


def tile_height(p):
    best, area = None, 0
    for tp, h, _ in tile_polys:
        a = tp.intersection(p).area if tp.intersects(p) else 0
        if a > area:
            best, area = h, a
    return best


elements, seen = [], set()
for name, bbox in AREAS.items():
    for e in fetch(name, bbox)["elements"]:
        if (e["type"], e.get("id")) not in seen:
            seen.add((e["type"], e.get("id")))
            elements.append(e)
items = []
for e in elements:
    t = e.get("tags", {})
    if e["type"] not in ("way", "relation"):
        continue
    if e.get("id") in DROP or t.get("building") == "construction":
        continue
    poly = polygon_of(e)
    if poly is None or poly.is_empty:
        continue
    for p in polys(poly):
        if p.area < 8 or not AREA.contains(p.representative_point()):
            continue
        items.append({"p": p.simplify(0.25), "t": t, "part": "building:part" in t, "id": e["id"]})

# A building whose parts cover most of it is drawn as its parts (OSM's simple 3D buildings).
parts = [it for it in items if it["part"]]
outlines = []
for it in items:
    if it["part"]:
        continue
    covered = sum(it["p"].intersection(q["p"]).area for q in parts if q["p"].intersects(it["p"]))
    if covered >= 0.5 * it["p"].area:
        continue
    outlines.append(it)
chosen = outlines + parts

out = []
for it in chosen:
    p, t = it["p"], it["t"]
    levels = num(t.get("building:levels"))
    roof_levels = num(t.get("roof:levels")) or 0
    shape = (t.get("roof:shape") or "").lower()
    h = num(t.get("height"))
    rh = num(t.get("roof:height"))
    if rh is None:
        if shape in POINTED:
            rh = None  # set from the height below
        elif shape in PITCHED or roof_levels > 0:
            rh = max(2.5, roof_levels * 2.6) if roof_levels else 3.5
        else:
            rh = 0
    if h is None:
        if levels is not None:
            h = levels * LEVEL + (rh or 0) + 0.6
        else:
            h = tile_height(p) or 14.0
    if rh is None:
        rh = h * 0.35
    rh = min(rh, h * 0.6)
    mh = num(t.get("min_height"))
    if mh is None:
        ml = num(t.get("building:min_level"))
        mh = ml * LEVEL if ml else 0.0
    if mh >= h - 1:
        continue
    ov = overrides.get(it["id"], {})
    if "h" in ov:
        h = float(ov["h"])
    if ov.get("roof") == "flat":
        rh, shape = 0, ""
    elif ov.get("roof") == "hip" and rh == 0:
        rh = 3.5
    elif ov.get("roof") == "point":
        shape, rh = "pyramidal", max(rh, h * 0.35)
    b = {"h": round(h, 1), "mh": round(mh, 1), "r": enc_poly(p), "_id": it["id"], "_p": p}
    # overrides are exact colors; OSM's are softened into the map's palette
    c = color(ov["c"], 0) if ov.get("c") else color(t.get("building:colour"))
    rc = color(ov["rc"], 0) if ov.get("rc") else color(t.get("roof:colour"))
    old = (roof_levels > 0 or shape in PITCHED) or (
        t.get("building") in OLD_KINDS and (levels or 0) <= 8 and "building:part" not in t)
    if old and c is None:
        c = OLD_WALLS[int(hash01(it["id"], 1) * len(OLD_WALLS))]
    if old and rc is None:
        r, acc = hash01(it["id"], 2), 0
        for share, col in OLD_ROOFS:
            acc += share
            if r <= acc:
                rc = col
                break
    if c is not None:
        b["c"] = c
    if rc is not None:
        b["rc"] = rc
    convex = p.area / p.convex_hull.area if p.convex_hull.area else 0
    if shape in POINTED and not p.interiors and convex > 0.75:
        b["rs"], b["rh"], b["rk"] = "p", round(rh, 1), 0
    elif rh > 0 and not p.interiors and convex > 0.8:
        b["rs"], b["rh"], b["rk"] = "h", round(rh, 1), 0.45
    elif p.area > 60:
        # flat roof with a parapet, like the rest of the city
        inset = p.buffer(-0.8, join_style=2).simplify(0.4)
        ins = [q for q in polys(inset) if q.area > 20]
        if ins:
            b["ri"] = [enc_poly(q) for q in ins]
    out.append(b)

# merge each block workplace into one building
merged = {}
for stop_id, spec in HEROES.items():
    members = [b for b in out if b.get("_id") in spec["osm"]]
    shapes = [b["_p"] for b in members]
    h = max([b["h"] for b in members] or [0])
    if spec.get("tile"):
        area = box(*spec["tile"])
        tp = max(tile_polys, key=lambda t: t[0].intersection(area).area)
        shapes.append(tp[0])
        h = max(h, tp[1])
    if not shapes:
        continue
    u = unary_union([q.buffer(1.5, join_style=2) for q in shapes]).buffer(-1.5, join_style=2)
    poly = max(polys(u), key=lambda q: q.area).simplify(0.3)
    hero = {"h": round(h, 1), "mh": 0.0, "r": enc_poly(poly)}
    # how the block looks before it turns into the brand
    for key in ("c", "rc"):
        if spec.get(key):
            hero[key] = color(spec[key], 0)
    inset = poly.buffer(-0.8, join_style=2).simplify(0.4)
    ins = [q for q in polys(inset) if q.area > 20]
    if ins:
        hero["ri"] = [enc_poly(q) for q in ins]
    out = [b for b in out if b not in members]
    merged[stop_id] = hero
    out.append(hero)
    print(stop_id, "block from", len(members), "OSM buildings", "+ tile wing" if spec.get("tile") else "",
          "area", round(poly.area), "h", round(h, 1), file=sys.stderr)
# Where OSM has no building but the tiles do (OSM gaps), keep the tile building. Low tile slabs
# (5 m placeholders over whole blocks) and the workplace blocks' own pieces stay out.
osm_shapes = [b["_p"] for b in out if "_p" in b]
hero_shapes = []
for hero in merged.values():
    ring = hero["r"][0]
    hero_shapes.append(Polygon([(ring[i] / 10, ring[i + 1] / 10) for i in range(0, len(ring), 2)]).buffer(0))
from shapely.strtree import STRtree
osm_tree = STRtree(osm_shapes)
filled = 0
for tp, h, tb in tile_polys:
    if h < 8 or tp.area < 120:
        continue
    if any(tp.intersection(hs).area > 0.2 * tp.area for hs in hero_shapes):
        continue
    covered = sum(tp.intersection(osm_shapes[i]).area for i in osm_tree.query(tp))
    if covered < 0.3 * tp.area:
        out.append(tb)
        filled += 1
print("kept", filled, "tile buildings where OSM has none", file=sys.stderr)
for b in out:
    b.pop("_id", None)
    b.pop("_p", None)

city["buildings"] = keep + out
merged = {k: next(i for i, b in enumerate(city["buildings"]) if b is v) for k, v in merged.items()}
print("replaced", len(tile_polys), "tile buildings with", len(out), "OSM buildings",
      f"({len(parts)} parts, {sum(1 for b in out if b.get('rs') == 'h')} pitched,",
      f"{sum(1 for b in out if b.get('rs') == 'p')} pointed,", f"{sum(1 for b in out if 'c' in b or 'rc' in b)} colored)",
      file=sys.stderr)

# match the workplaces to the new buildings
bpolys = []
for b in city["buildings"]:
    ring = b["r"][0]
    pp = Polygon([(ring[i] / 10, ring[i + 1] / 10) for i in range(0, len(ring), 2)])
    bpolys.append(pp if pp.is_valid else pp.buffer(0))
for s in city["stops"]:
    pt = Point(s["x"] / 10, s["y"] / 10)
    hits = [i for i, pp in enumerate(bpolys) if pp.contains(pt)]
    if s["id"] in merged:
        best, d = merged[s["id"]], bpolys[merged[s["id"]]].distance(pt)
    elif hits:
        best = max(hits, key=lambda i: city["buildings"][i]["h"])
        d = 0.0
    else:
        best = min(range(len(bpolys)), key=lambda i: bpolys[i].distance(pt))
        d = bpolys[best].distance(pt)
    s.update({"building": best, "dist": round(d, 1), "footprint": round(bpolys[best].area),
              "height": city["buildings"][best]["h"]})
    annex = []
    for x, y in ANNEX.get(s["id"], []):
        inside = [i for i, pp in enumerate(bpolys) if pp.contains(Point(x, y)) and i != best]
        if inside:
            annex.append(max(inside, key=lambda i: city["buildings"][i]["h"]))
    if annex:
        s["annex"] = annex
    else:
        s.pop("annex", None)
    print(s["name"], "-> building", best, "h", city["buildings"][best]["h"], "area", round(bpolys[best].area), file=sys.stderr)

# Hand-made bridges (overrides/*-bridge.json): a street lifted over another one, ramping down to
# the ground at both ends, so the two no longer meet. {"name", "near": [x, y] on the street that
# goes over, "over": [x, y] the middle of the crossing, "flat": m at full height either side of the
# middle, "ramp": m down to the ground, "width": m, "pillars": [m along the street from the middle]}.
# The street's lane gets a lift per point (made denser on the bridge), and the bridge its deck and
# pillars, as add_rail.py does for the bridges over the tracks.
def ramp_lift(d, flat, ramp):
    if d <= flat:
        return 1.0
    u = min((d - flat) / ramp, 1.0)
    return 1 - u * u * (3 - 2 * u)


for path in sorted(glob.glob("scripts/stockholm/overrides/*-bridge.json")):
    spec = json.load(open(path))

    def lane_pts(l):
        return [(l["p"][i] / 10, l["p"][i + 1] / 10) for i in range(0, len(l["p"]), 2)]

    near = Point(spec["near"])
    li = min(range(len(city["lanes"])), key=lambda i: LineString(lane_pts(city["lanes"][i])).distance(near))
    lane = city["lanes"][li]
    pts = lane_pts(lane)
    line = LineString(pts)
    s0 = line.project(Point(spec["over"]))
    flat, ramp = spec["flat"], spec["ramp"]
    a, b = max(s0 - flat - ramp, 0.0), min(s0 + flat + ramp, line.length)
    cum = [0.0]
    for i in range(1, len(pts)):
        cum.append(cum[-1] + math.dist(pts[i - 1], pts[i]))
    ss = sorted(set(cum + [a + k * 3.0 for k in range(int((b - a) / 3.0) + 1)] + [b]))
    new_p, new_e, deck_p, deck_e = [], [], [], []
    for s in ss:
        q = line.interpolate(s)
        e = round(100 * ramp_lift(abs(s - s0), flat, ramp)) if a <= s <= b else 0
        new_p += [round(q.x * 10), round(q.y * 10)]
        new_e.append(e)
        if a <= s <= b:
            deck_p += [round(q.x * 10), round(q.y * 10)]
            deck_e.append(e)
    old_e = lane.get("e")
    if old_e:
        print("bridge", spec["name"], ": its lane is already lifted, left as it is", file=sys.stderr)
        continue
    lane["p"], lane["e"] = new_p, new_e
    city.setdefault("bridges", []).append({"n": spec["name"], "w": spec["width"], "l": 1, "p": deck_p, "e": deck_e})
    for off in spec.get("pillars", []):
        q = line.interpolate(s0 + off)
        city.setdefault("pillars", []).extend([round(q.x * 10), round(q.y * 10), 100])
    print("bridge", spec["name"], "on lane", li, round(b - a), "m long", file=sys.stderr)

with open(CITY, "w") as fh:
    json.dump(city, fh, separators=(",", ":"))
print("size", round(os.path.getsize(CITY) / 1e6, 2), "MB", file=sys.stderr)
