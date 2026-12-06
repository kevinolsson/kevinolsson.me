"""Leave out the parts of the city the camera never shows, so the map loads and draws lighter.

Run from the repo root last, after split_roads.py (see README.md). Edits public/stockholm/city.json
in place and is safe to run again (venv with shapely).

What the camera can see is worked out from the camera itself, not by eye: the same orthographic
camera as CameraRig.tsx, at every place it rests (the overview, with its slow drift, and each
workplace's own zoom, turn and tilt), and all the way along every trip between them (nav.ts: the
overview zooms, workplace to workplace pulls back at most CAP x the higher zoom). Each view's
ground footprint is taken at the widest screen we expect (ASPECT, 32:9; a narrower screen sees a
part of it, as the camera keeps its height and only widens) and at the height of tall buildings
(their tops show from outside the ground footprint), and they are all merged into one area.

Around that area:
- INNER: everything as it is, MARGIN past what is seen (shadows of buildings outside reach in when
  the sun is low, and some safety).
- BAND: BAND further out, kept but lighter: buildings are plain boxes (no roof shape, no parapet,
  so no roof props either), green has no trees (drawn as `lawns`), no paths, no people (walks) and
  no traffic or lane markings (lanes). Nothing in it is on screen, it only keeps the edge soft if
  the camera is pushed past its usual places (Tweak).
- Past the band: cut, all of it (water, roads and rails are clipped at the band's edge).

The camera settings below copy the defaults in StockholmMap.tsx (Camera folder) and
flightControls.ts. If a workplace's zoom, turn or tilt, the overview, the drift or the flight cap
changes there, change it here too and re-run the chain. A view pushed past these in Tweak (the
overview zoomed far out, say) shows the cut edge; that's fine for a dev tool.

The workplaces' buildings are always kept, and every index into the lists (the stops' building
and annex, walkE's walk numbers) is renumbered to match.
"""
import json
import math
import sys

import shapely
from shapely.geometry import Point, Polygon, mapping
from shapely.prepared import prep
from shapely.ops import unary_union
from shapely.validation import make_valid

CITY = "public/stockholm/city.json"

# --- the camera, as StockholmMap.tsx and flightControls.ts set it up (scene meters: x east, z south)
OVERVIEW = dict(x=233, z=89, h=650, az=7, el=35)
STOP_H = dict(comeon=180, handelsbanken=250, ubiquiti=180, pamind=190)
STOP_AZ = dict(ubiquiti=-1, pamind=-20)  # the rest use the overview's turn
STOP_EL = dict(ubiquiti=31)  # the rest use the overview's tilt
PAMIND_AIM = 30  # m past Påmind's building, along its turn
DRIFT_TO = ("comeon", "handelsbanken")
DRIFT_REACH = 0.8  # the drift's default is 0.7 of the way; a bit more, to be safe
ARC = 0.35  # pull back on the way (x the distance)...
CAP = 1.5  # ...but never above this many times the higher stop's zoom
ASPECT = 32 / 9  # the widest screen we expect (the map column is narrower than this)
TALL = (80, 160)  # m: heights whose tops are checked too (a tall tower outside can poke in)

# --- what to keep around what is seen (decimeters)
MARGIN = 5500  # 550 m: 250 m of safety plus 300 m of long shadows when the sun is low
BAND = 5000  # 500 m of lighter city past that
MIN_PIECE = 2000  # dm²: 20 m², smaller bits cut off at an edge are dropped


def footprint(x, z, h, az, el, y=0.0, aspect=ASPECT):
    """The ground (or a plane y m up) an orthographic view covers, as a polygon in data units
    (decimeters, y north). Same camera as CameraRig: 4000 m out along (az, el), looking at (x, 0, z)."""
    a, e = math.radians(az), math.radians(el)
    sa, ca, se, ce = math.sin(a), math.cos(a), math.sin(e), math.cos(e)
    zx, zy, zz = sa * ce, se, ca * ce  # the camera's back axis
    xx, xz = ca, -sa  # right (no y part)
    yx, yy, yz = -se * sa, ce, -se * ca  # up
    pts = []
    for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        su, sv = u * h * aspect / 2, v * h / 2
        # a point on the plane through the target, then along the view to the plane y
        px, py, pz = x + xx * su + yx * sv, yy * sv, z + xz * su + yz * sv
        t = (py - y) / zy
        px, pz = px - zx * t, pz - zz * t
        pts.append((px * 10, -pz * 10))
    return Polygon(pts)


def view(k, y=0.0):
    return footprint(k["x"], k["z"], k["h"], k["az"], k["el"], y)


def catmull_rom_closed(pts, n=24):
    """Points along a closed centripetal Catmull-Rom curve (THREE.CatmullRomCurve3, closed)."""
    out = []
    m = len(pts)
    for i in range(m):
        p0, p1, p2, p3 = (pts[(i + j - 1) % m] for j in range(4))

        def knot(t, a, b):
            return t + max(math.dist(a, b), 1e-6) ** 0.5

        t0 = 0.0
        t1 = knot(t0, p0, p1)
        t2 = knot(t1, p1, p2)
        t3 = knot(t2, p2, p3)
        for s in range(n):
            t = t1 + (t2 - t1) * s / n

            def lerp(a, b, ta, tb):
                w = (t - ta) / (tb - ta)
                return tuple(a[c] + (b[c] - a[c]) * w for c in range(2))

            a1 = lerp(p0, p1, t0, t1)
            a2 = lerp(p1, p2, t1, t2)
            a3 = lerp(p2, p3, t2, t3)
            b1 = lerp(a1, a2, t0, t2)
            b2 = lerp(a2, a3, t1, t3)
            out.append(lerp(b1, b2, t1, t2))
    return out


def keyframes(d):
    stops = {}
    for s in d["stops"]:
        r = d["buildings"][s["building"]]["r"][0]
        xs, ys = r[0::2], r[1::2]
        cx, cy = sum(xs) / len(xs) / 10, sum(ys) / len(ys) / 10
        k = dict(x=cx, z=-cy, h=STOP_H.get(s["id"], 300), az=STOP_AZ.get(s["id"], OVERVIEW["az"]),
                 el=STOP_EL.get(s["id"], OVERVIEW["el"]))
        if s["id"] == "pamind":
            a = math.radians(k["az"])
            k["x"] -= math.sin(a) * PAMIND_AIM
            k["z"] -= math.cos(a) * PAMIND_AIM
        stops[s["id"]] = k
    return stops


def seen(d, y=0.0):
    """Everything the camera shows at height y, over every place and trip, merged."""
    o = OVERVIEW
    stops = keyframes(d)
    toward = [(o["x"] + DRIFT_REACH * (stops[i]["x"] - o["x"]), o["z"] + DRIFT_REACH * (stops[i]["z"] - o["z"]))
              for i in DRIFT_TO]
    drift = [dict(o, x=x, z=z) for x, z in catmull_rom_closed([(o["x"], o["z"]), *toward])]
    views = [view(k, y) for k in drift] + [view(k, y) for k in stops.values()]
    # overview <-> a workplace (from anywhere on the drift): nav.ts zoomPath
    for ov in drift[::4]:
        for s in stops.values():
            for i in range(41):
                zz = i / 40
                h = ov["h"] * (s["h"] / ov["h"]) ** zz
                f = (h / ov["h"]) * (1 - zz)
                views.append(view(dict(x=s["x"] + (ov["x"] - s["x"]) * f, z=s["z"] + (ov["z"] - s["z"]) * f, h=h,
                                       az=ov["az"] + (s["az"] - ov["az"]) * zz,
                                       el=ov["el"] + (s["el"] - ov["el"]) * zz), y))
    # workplace to workplace: straight over, pulling back (nav.ts cameraAt); the turn and tilt can run
    # ahead of or behind the move (glide, whip, glide), so both ends' are tried all the way
    names = list(stops)
    for i, an in enumerate(names):
        for bn in names[i + 1:]:
            a, b = stops[an], stops[bn]
            dist = math.hypot(b["x"] - a["x"], b["z"] - a["z"])
            pull = min(dist * ARC, (CAP - 1) * max(a["h"], b["h"]))
            for j in range(41):
                u = j / 40
                k = dict(x=a["x"] + (b["x"] - a["x"]) * u, z=a["z"] + (b["z"] - a["z"]) * u,
                         h=a["h"] + (b["h"] - a["h"]) * u + math.sin(math.pi * u) ** 2 * pull)
                for w in (0.0, u, 1.0):
                    views.append(view(dict(k, az=a["az"] + (b["az"] - a["az"]) * w,
                                           el=a["el"] + (b["el"] - a["el"]) * w), y))
    return unary_union(views)


# --- geometry helpers for the data's flat rings (decimeters)
def to_shape(rings):
    pts = [list(zip(r[0::2], r[1::2])) for r in rings if len(r) >= 6]
    if not pts:
        return None
    p = Polygon(pts[0], pts[1:])
    return p if p.is_valid else make_valid(p)


def to_rings(geom):
    """A shapely (multi)polygon back to the data's list of PolygonRings."""
    out = []
    polys = getattr(geom, "geoms", [geom])
    for p in polys:
        if p.is_empty:
            continue
        if p.geom_type in ("MultiPolygon", "GeometryCollection"):
            out += to_rings(p)
            continue
        if p.geom_type != "Polygon" or p.area < 1:
            continue
        rings = [p.exterior, *p.interiors]
        flat = []
        for r in rings:
            c = list(r.coords)[:-1]
            if len(c) < 3:
                continue
            flat.append([int(round(v)) for xy in c for v in xy])
        if flat:
            out.append(flat)
    return out


def any_in(flat, area):
    return any(area.contains(Point(flat[i], flat[i + 1])) for i in range(0, len(flat) - 1, 2))


def clip_layer(layer, keep):
    """Polygons cut to `keep`. Whole ones inside (give or take half a meter: what an earlier run cut
    sits on the edge) stay exactly as they are, and slivers under MIN_PIECE are dropped, so running
    it again changes nothing."""
    out = []
    loose = prep(keep.buffer(5))
    for rings in layer:
        s = to_shape(rings)
        if s is None or s.is_empty or not s.intersects(keep):
            continue
        if loose.contains(s):
            out.append(rings)
        else:
            out += [r for r in to_rings(s.intersection(keep)) if to_shape(r).area >= MIN_PIECE]
    return out


def main():
    d = json.load(open(CITY))
    v0 = seen(d, 0.0)
    tall = [seen(d, y) for y in TALL]
    inner = unary_union([v0, tall[0]]).buffer(MARGIN)
    inner_tall = tall[1].buffer(MARGIN)  # for buildings taller than TALL[1]
    outer = inner.buffer(BAND)
    band = outer.difference(inner)
    prepared = [prep(g) for g in (inner, outer, inner_tall)]
    p_inner, p_outer, p_tall = prepared
    before = {k: len(v) for k, v in d.items() if isinstance(v, list)}

    # buildings: whole inside, plain boxes in the band, gone past it (the workplaces' always stay)
    keep_ids = {s["building"] for s in d["stops"]} | {i for s in d["stops"] for i in s.get("annex", [])}
    new_index = {}
    buildings = []
    for i, b in enumerate(d["buildings"]):
        s = to_shape(b["r"])
        if s is None:
            continue
        full = i in keep_ids or p_inner.intersects(s) or (b["h"] > TALL[1] and p_tall.intersects(s))
        if not full and not p_outer.intersects(s):
            continue
        if not full:
            b = {k: v for k, v in b.items() if k not in ("ri", "rs", "rh", "rk")}
        new_index[i] = len(buildings)
        buildings.append(b)
    d["buildings"] = buildings
    for s in d["stops"]:
        s["building"] = new_index[s["building"]]
        if "annex" in s:
            s["annex"] = [new_index[i] for i in s["annex"]]

    # ground layers
    for k in ("water", "roads", "railbed", "platforms"):
        if k in d:
            d[k] = clip_layer(d[k], outer)
    d["paths"] = clip_layer(d["paths"], inner)
    # green: with its trees inside, as plain lawn in the band
    lawns = []
    for k in ("green", "woods", "groves"):
        if k not in d:
            continue
        lawns += clip_layer(d[k], band)
        d[k] = clip_layer(d[k], inner)
    d["lawns"] = clip_layer(d.get("lawns", []), outer) + lawns

    # lines: kept whole when they reach in (no half lanes or walks)
    d["lanes"] = [l for l in d.get("lanes", []) if any_in(l["p"], p_inner)]
    walks, walk_e = [], {}
    for i, w in enumerate(d.get("walks", [])):
        if any_in(w, p_inner):
            if str(i) in d.get("walkE", {}):
                walk_e[str(len(walks))] = d["walkE"][str(i)]
            walks.append(w)
    d["walks"], d["walkE"] = walks, walk_e
    for k in ("rails", "bridges", "footbridges"):
        if k in d:
            d[k] = [l for l in d[k] if any_in(l["p"], p_outer)]
    if "pillars" in d:
        pl = d["pillars"]
        d["pillars"] = [v for i in range(0, len(pl), 3) if p_outer.contains(Point(pl[i], pl[i + 1]))
                        for v in pl[i:i + 3]]

    # the ground and the boats' water grid only need to reach the band's edge
    x0, y0, x1, y1 = outer.bounds
    d["bounds"] = [math.floor(x0), math.floor(y0), math.ceil(x1), math.ceil(y1)]

    json.dump(d, open(CITY, "w"), separators=(",", ":"))
    after = {k: len(v) for k, v in d.items() if isinstance(v, list)}
    for k in after:
        if before.get(k) != after[k]:
            print(f"{k}: {before.get(k, 0)} -> {after[k]}", file=sys.stderr)
    b = inner.bounds
    print(f"inner {[round(v / 10) for v in b]} m, outer {[round(v / 10) for v in outer.bounds]} m",
          file=sys.stderr)
    if len(sys.argv) > 1:
        json.dump({"seen": mapping(v0), "inner": mapping(inner),
                   "outer": mapping(outer)}, open(sys.argv[1], "w"))


if __name__ == "__main__":
    main()
