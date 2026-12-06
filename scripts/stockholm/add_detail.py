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


# --- Bridges over the water -------------------------------------------------------------------
# Every street and footway that crosses water is a bridge. It rises off the quay into a low arch
# (WATER_LIFT % of the bridge height, reached WATER_RAMP m out), with its deck, parapets and a few
# pillars near the shores, so boats keep the middle of the channel. Streets get a lift per point on
# their lane, like the bridges over the tracks (the bridge's own lift wins where it is higher).
# Footways that cross on their own become footbridges (city["footbridges"], drawn with the road
# bridges' deck, parapets and pillars) and their walks get a lift per point (city["walkE"], so
# people walk over them); footways beside a lifted street (its sidewalks) rise with the street.
# The flat paving, paths and lawn left on the water under a bridge are cut away. Names come from
# OpenStreetMap's bridges (the add_rail.py cache).
from shapely.prepared import prep

WATER_LIFT = 60  # % of the bridge height, streets
FOOT_LIFT = 45  # and footbridges
WATER_RAMP = 18.0  # m from the quay to full height, streets
FOOT_RAMP = 10.0  # and footbridges
INLAND = 3.0  # the rise starts this far before the quay
GAP = 20.0  # land shorter than this between two water stretches stays under one deck
MIN_SPAN = 5.0  # shorter dips into the water are shore noise
STEP = 3.0  # m between points on a bridge
PILLAR_EVERY = 30.0
PILLAR_SHORE = 25.0  # pillars only this close to a shore: the middle of the channel stays open
PILLAR_SPAN = 25.0  # shorter crossings are one arch, without pillars


def dec_poly(rings):
    def ring(f):
        return [(f[i] / 10, f[i + 1] / 10) for i in range(0, len(f), 2)]
    pp = Polygon(ring(rings[0]), [ring(r) for r in rings[1:] if len(r) >= 6])
    return pp if pp.is_valid else pp.buffer(0)


def dec_pts(flat):
    return [(flat[i] / 10, flat[i + 1] / 10) for i in range(0, len(flat), 2)]


def smooth01(u):
    u = min(max(u, 0.0), 1.0)
    return u * u * (3 - 2 * u)


water_u = unary_union([dec_poly(r) for r in city["water"]])
water_in = prep(water_u)
shore = water_u.boundary


def lines_of(g):
    if g.is_empty:
        return []
    if isinstance(g, LineString):
        return [g]
    return [q for q in getattr(g, "geoms", []) if isinstance(q, LineString)]


def crossing_spans(pts, side):
    """Stretches (from, to in m along the line) where it crosses water, with water on both sides."""
    line = LineString(pts)
    spans = []
    for g in lines_of(line.intersection(water_u)):
        a, b = sorted((line.project(Point(g.coords[0])), line.project(Point(g.coords[-1]))))
        spans.append([a, b])
    spans.sort()
    merged = []
    for a, b in spans:
        if merged and a - merged[-1][1] < GAP:
            merged[-1][1] = max(merged[-1][1], b)
        else:
            merged.append([a, b])
    out = []
    for a, b in merged:
        if b - a < MIN_SPAN:
            continue
        across = 0
        for u in (0.25, 0.5, 0.75):
            s0 = a + (b - a) * u
            q0, q1 = line.interpolate(max(s0 - 1, 0)), line.interpolate(min(s0 + 1, line.length))
            dx, dy = q1.x - q0.x, q1.y - q0.y
            dl = math.hypot(dx, dy) or 1
            q = line.interpolate(s0)
            nx, ny = -dy / dl * side, dx / dl * side
            if water_in.contains(Point(q.x + nx, q.y + ny)) and water_in.contains(Point(q.x - nx, q.y - ny)):
                across += 1
        if across:
            # an end inside the water is a joint with the next piece of the same bridge: no ramp
            out.append((a, b, a > 0.5 or not water_in.contains(Point(pts[0])),
                        b < line.length - 0.5 or not water_in.contains(Point(pts[-1]))))
    return line, out


def arch(s, spans, top, ramp):
    e = 0.0
    for a, b, ramp_a, ramp_b in spans:
        if s < a - INLAND or s > b + INLAND:
            continue
        da = s - (a - INLAND) if ramp_a else 1e9
        db = (b + INLAND) - s if ramp_b else 1e9
        e = max(e, top * smooth01(min(da, db) / ramp))
    return e


def resample(line, spans, ramp):
    """The line's own points plus one every STEP m on and around the bridge stretches."""
    pts = list(line.coords)
    cum = [0.0]
    for i in range(1, len(pts)):
        cum.append(cum[-1] + math.dist(pts[i - 1], pts[i]))
    ss = set(cum)
    for a, b, _, _ in spans:
        s = max(a - INLAND, 0.0)
        while s <= min(b + INLAND, line.length):
            ss.add(round(s, 2))
            s += STEP
    return sorted(ss)


def close_dips(ss, es, reach=35.0, floor=20):
    """A short sag between two lifted stretches (a rail bridge's ramp next to the water) is filled."""
    out = list(es)
    for i, s in enumerate(ss):
        if es[i] >= floor:
            continue
        left = max((es[j] for j in range(i) if s - ss[j] <= reach), default=0)
        right = max((es[j] for j in range(i + 1, len(ss)) if ss[j] - s <= reach), default=0)
        if left >= floor and right >= floor:
            out[i] = max(es[i], min(left, right))
    return out


# OpenStreetMap's bridges, for names and widths
osm_bridges = []
try:
    for el in json.load(open("scripts/stockholm/cache/rail.json"))["elements"]:
        tg = el.get("tags", {})
        if el.get("type") == "way" and tg.get("bridge") and "highway" in tg and el.get("geometry"):
            osm_bridges.append((tg.get("name"), num(tg.get("width")), tg["highway"],
                                LineString([ll(g["lon"], g["lat"]) for g in el["geometry"]])))
except (OSError, KeyError, ValueError):
    pass
FOOT_KINDS = {"footway", "cycleway", "path", "pedestrian", "steps"}


def bridge_name(q, foot):
    best, bestd = None, 15.0
    for name, w, hw, g in osm_bridges:
        if not name or (hw in FOOT_KINDS) != foot:
            continue
        d = g.distance(q)
        if d < bestd:
            best, bestd = name, d
    return best or ("footbridge" if foot else "bridge")


corridors = []
pillars_w = []
water_bridges = 0
lifted_runs = []  # (LineString of a lifted stretch, half width + sidewalk, lifts along it) for the walks
for lane in city["lanes"]:
    pts = dec_pts(lane["p"])
    half = lane["w"] / 2
    line, spans = crossing_spans(pts, half + 3)
    old = lane.get("e")
    if spans:
        ss = resample(line, spans, WATER_RAMP)
        cum = [0.0]
        for i in range(1, len(pts)):
            cum.append(cum[-1] + math.dist(pts[i - 1], pts[i]))

        def old_at(s):
            if not old:
                return 0
            for i in range(1, len(cum)):
                if s <= cum[i] or i == len(cum) - 1:
                    t = 0 if cum[i] == cum[i - 1] else min(max((s - cum[i - 1]) / (cum[i] - cum[i - 1]), 0), 1)
                    return old[i - 1] + (old[i] - old[i - 1]) * t
            return 0

        es = [max(old_at(s), arch(s, spans, WATER_LIFT, WATER_RAMP)) for s in ss]
        es = close_dips(ss, es)
        qs = [line.interpolate(s) for s in ss]
        lane["p"] = [v for q in qs for v in (round(q.x * 10), round(q.y * 10))]
        lane["e"] = [round(e) for e in es]
        for a, b, _, _ in spans:
            run = [(q.x, q.y) for q, s in zip(qs, ss) if a - INLAND <= s <= b + INLAND]
            run_e = [e for e, s in zip(es, ss) if a - INLAND <= s <= b + INLAND]
            if len(run) < 2:
                continue
            mid = line.interpolate((a + b) / 2)
            city["bridges"].append({"n": bridge_name(mid, False), "w": lane["w"], "l": 1,
                                    "p": [round(v * 10) for xy in run for v in xy], "e": [round(e) for e in run_e]})
            if b - a >= PILLAR_SPAN:
                s = a + PILLAR_EVERY / 2
                while s < b:
                    q = line.interpolate(s)
                    e = arch(s, spans, WATER_LIFT, WATER_RAMP)
                    if water_in.contains(q) and q.distance(shore) <= PILLAR_SHORE and e >= 0.6 * WATER_LIFT:
                        pillars_w += [round(q.x * 10), round(q.y * 10), round(e)]
                    s += PILLAR_EVERY
            water_bridges += 1
        old = lane["e"]
        pts = dec_pts(lane["p"])
    # every lifted stretch over water (new or from the bridges over the tracks): cut under it,
    # and let the sidewalks beside it follow it
    if old:
        run, run_e = [], []
        for xy, e in zip(pts, old):
            if e > 15:
                run.append(xy)
                run_e.append(e)
            else:
                if len(run) > 1:
                    lifted_runs.append((LineString(run), half + 4, run_e))
                run, run_e = [], []
        if len(run) > 1:
            lifted_runs.append((LineString(run), half + 4, run_e))
for g, reach, _ in lifted_runs:
    if g.intersects(water_u):
        corridors.append(g.buffer(reach, cap_style=2))
print("bridges over water (streets):", water_bridges, file=sys.stderr)

lift_tree = STRtree([g for g, _, _ in lifted_runs])


def street_lift(q, reach_extra=3.0):
    """The lift of the lifted street beside point q (0 when there is none)."""
    best, bestd = 0, 1e9
    for k in lift_tree.query(q.buffer(20)):
        g, reach, es = lifted_runs[k]
        d = g.distance(q)
        if d <= reach + reach_extra and d < bestd:
            cs = list(g.coords)
            i = min(range(len(cs)), key=lambda j: (cs[j][0] - q.x) ** 2 + (cs[j][1] - q.y) ** 2)
            best, bestd = es[i], d
    return best


paved_u = unary_union([dec_poly(r) for r in city["roads"]] + [dec_poly(r) for r in city["paths"]])
footbridges = []
walk_e = {}
for wi, flat in enumerate(city["walks"]):
    pts = dec_pts(flat)
    if len(pts) < 2:
        continue
    line, spans = crossing_spans(pts, 3.0)
    if not spans:
        continue
    ss = resample(line, spans, FOOT_RAMP)
    qs = [line.interpolate(s) for s in ss]
    es = [0.0] * len(ss)
    for span in spans:
        a, b = span[0], span[1]
        mid = line.interpolate((a + b) / 2)
        if street_lift(mid) > 0:
            # a sidewalk of a lifted street: it rises with the street
            for i, s in enumerate(ss):
                if a - INLAND - WATER_RAMP <= s <= b + INLAND + WATER_RAMP:
                    es[i] = max(es[i], street_lift(qs[i]))
            continue
        # a footbridge on its own: as wide as the paving it crosses on (3 to 14 m)
        seg = LineString([line.interpolate(a).coords[0]]
                         + [(q.x, q.y) for q, s in zip(qs, ss) if a < s < b]
                         + [line.interpolate(b).coords[0]])
        if seg.length < 1:
            continue
        under = paved_u.intersection(seg.buffer(8, cap_style=2)).intersection(water_u).area
        w = min(max(under / seg.length, 3.0), 14.0)
        for i, s in enumerate(ss):
            es[i] = max(es[i], arch(s, [span], FOOT_LIFT, FOOT_RAMP))
        run = [(q.x, q.y) for q, s in zip(qs, ss) if a - INLAND <= s <= b + INLAND]
        run_e = [arch(s, [span], FOOT_LIFT, FOOT_RAMP) for s in ss if a - INLAND <= s <= b + INLAND]
        footbridges.append({"n": bridge_name(mid, True), "w": round(w, 1),
                            "p": [round(v * 10) for xy in run for v in xy], "e": [round(e) for e in run_e]})
        corridors.append(LineString(run).buffer(w / 2 + 1, cap_style=2))
        if b - a >= PILLAR_SPAN:
            s = a + PILLAR_EVERY / 2
            while s < b:
                q = line.interpolate(s)
                e = arch(s, [span], FOOT_LIFT, FOOT_RAMP)
                if water_in.contains(q) and q.distance(shore) <= PILLAR_SHORE and e >= 0.6 * FOOT_LIFT:
                    pillars_w += [round(q.x * 10), round(q.y * 10), round(e)]
                s += PILLAR_EVERY
    if max(es) > 0:
        city["walks"][wi] = [v for q in qs for v in (round(q.x * 10), round(q.y * 10))]
        walk_e[str(wi)] = [round(e) for e in es]

# Sidewalks mapped as footways along a lifted street (over the water or the tracks) rise with it
# the whole length of the bridge, ramps included, not only where they cross the water: otherwise a
# walk piece ends up on the deck with its neighbour on the ground, and people turn round mid-bridge.
# Only where the walk runs along the street (paths passing under it stay down). Where a lifted walk
# still ends beside walks on the ground, it ramps down to them over WALK_RAMP m.
WALK_RAMP = 8.0


def street_lift_along(q, ux, uy):
    best, bestd = 0, 1e9
    for k in lift_tree.query(q.buffer(20)):
        g, reach, es = lifted_runs[k]
        d = g.distance(q)
        if d > reach + 3.0 or d >= bestd:
            continue
        cs = list(g.coords)
        i = min(range(len(cs)), key=lambda j: (cs[j][0] - q.x) ** 2 + (cs[j][1] - q.y) ** 2)
        a, b = cs[max(i - 1, 0)], cs[min(i + 1, len(cs) - 1)]
        dl = math.hypot(b[0] - a[0], b[1] - a[1]) or 1
        if abs((b[0] - a[0]) / dl * ux + (b[1] - a[1]) / dl * uy) < 0.8:
            continue
        best, bestd = es[i], d
    return best


lifted_area = unary_union([g.buffer(reach + 3.0) for g, reach, _ in lifted_runs]) if lifted_runs else None
along = 0
for wi, flat in enumerate(city["walks"]):
    if lifted_area is None:
        break
    pts = dec_pts(flat)
    if len(pts) < 2:
        continue
    line = LineString(pts)
    if not line.intersects(lifted_area):
        continue
    old = walk_e.get(str(wi))
    cum = [0.0]
    for i in range(1, len(pts)):
        cum.append(cum[-1] + math.dist(pts[i - 1], pts[i]))
    ss = sorted(set(cum + [k * STEP for k in range(int(line.length / STEP) + 1)]))
    es = []
    for s0 in ss:
        q = line.interpolate(s0)
        q0, q1 = line.interpolate(max(s0 - 1, 0)), line.interpolate(min(s0 + 1, line.length))
        dl = math.hypot(q1.x - q0.x, q1.y - q0.y) or 1
        e = street_lift_along(q, (q1.x - q0.x) / dl, (q1.y - q0.y) / dl)
        if old:
            j = min(range(len(cum)), key=lambda k: abs(cum[k] - s0))
            e = max(e, old[j])
        es.append(e)
    if max(es) <= 0 or (old and max(es) <= max(old) and len(old) == len(ss)):
        continue
    city["walks"][wi] = [v for s0 in ss for v in (round(line.interpolate(s0).x * 10), round(line.interpolate(s0).y * 10))]
    walk_e[str(wi)] = [round(e) for e in es]
    along += 1

# a lifted walk end next to walks on the ground ramps down to them
ends = {}
for wi, flat in enumerate(city["walks"]):
    if len(flat) < 4:
        continue
    e = walk_e.get(str(wi))
    for k, end in ((0, (flat[0] / 10, flat[1] / 10)), (1, (flat[-2] / 10, flat[-1] / 10))):
        ends.setdefault((round(end[0] / 1.5), round(end[1] / 1.5)), []).append((wi, k, end, (e[0] if k == 0 else e[-1]) if e else 0))
ramped = 0
for wi_s, e in list(walk_e.items()):
    wi = int(wi_s)
    flat = city["walks"][wi]
    pts = dec_pts(flat)
    for k in (0, 1):
        lift_end = e[0] if k == 0 else e[-1]
        if lift_end <= 5:
            continue
        x, y = pts[0] if k == 0 else pts[-1]
        near = [n for dx in (-1, 0, 1) for dy in (-1, 0, 1)
                for n in ends.get((round(x / 1.5) + dx, round(y / 1.5) + dy), [])
                if n[0] != wi and math.dist(n[2], (x, y)) <= 1.5]
        if not near or any(abs(n[3] - lift_end) <= 8 for n in near):
            continue
        # ramp down to the ground walks over WALK_RAMP m from this end
        cum = [0.0]
        for i in range(1, len(pts)):
            cum.append(cum[-1] + math.dist(pts[i - 1], pts[i]))
        total = cum[-1]
        for i in range(len(e)):
            dist = cum[i] if k == 0 else total - cum[i]
            if dist < WALK_RAMP:
                e[i] = round(min(e[i], lift_end * smooth01(dist / WALK_RAMP)))
        ramped += 1
print("walks along lifted streets:", along, "lifted walk ends ramped to the ground:", ramped, file=sys.stderr)
city["footbridges"] = footbridges
city["walkE"] = walk_e
city["pillars"] = city.get("pillars", []) + pillars_w
print("footbridges:", len(footbridges), "walks lifted:", len(walk_e), "pillars in the water:", len(pillars_w) // 3,
      file=sys.stderr)

# the flat paving, paths and lawn on the water under the bridges
cut = unary_union(corridors).intersection(water_u.buffer(1.0))
for key in ("roads", "paths", "green", "woods", "groves"):
    kept = []
    for rings in city.get(key, []):
        pp = dec_poly(rings)
        if not pp.intersects(cut):
            kept.append(rings)
            continue
        for q in polys(pp.difference(cut)):
            if q.area > 4:
                kept.append(enc_poly(q))
    city[key] = kept

with open(CITY, "w") as fh:
    json.dump(city, fh, separators=(",", ":"))
print("size", round(os.path.getsize(CITY) / 1e6, 2), "MB", file=sys.stderr)
