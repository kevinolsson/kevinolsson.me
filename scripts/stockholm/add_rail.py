"""Add railways, platforms, lifted road bridges and train routes to public/stockholm/city.json.

Run from the repo root after build_city.py. The map tiles have no railways, so this reads
OpenStreetMap through the Overpass API (cached in scripts/stockholm/cache/rail.json, not committed).

Adds to city.json (coordinates in decimeters, x = east, y = north):
- rails:     [{k: kind, p}]  above-ground tracks; kind is main, line, yard, siding, spur or crossover
- railbed:   polygons        gravel ground under the tracks
- platforms: polygons
- bridges:   [{n, w, l, p, e}]  road bridges that cross a railway, lifted off the ground.
             e is the lift per point: 100 = the bridge height set in the viewer (layer 2+ goes higher)
- pillars:   [x, y, e, ...]  posts under the lifted bridges
- trains:    [{id, p, stop, back, hide}]  routes from the map edge; stop = where the front halts (m),
             back = reverse out after the stop, hide = [from, to, ...] stretches in tunnels (m)
Lanes that run over a lifted bridge get the same e per point (their line is made denser there),
and the road paving under the lifted part is cut away so the tracks show below it.
"""
import heapq, json, math, os, sys, urllib.parse, urllib.request
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import linemerge, unary_union
from shapely.strtree import STRtree

CITY = "public/stockholm/city.json"
CACHE = "scripts/stockholm/cache/rail.json"
LAT0, LON0 = 59.3330, 18.0600
KX = 111320 * math.cos(math.radians(LAT0))
KY = 110574

ROAD_W = {"motorway": 16, "trunk": 14, "primary": 12, "secondary": 10, "tertiary": 9}
NOT_ROADS = {"footway", "cycleway", "steps", "path", "corridor", "proposed", "pedestrian", "bridleway", "service", "construction"}
RAMP = 45  # m from each bridge end to full height
LAYER_LIFT = 1.4  # layer 2+ bridges are this much higher
PILLAR_STEP = 28  # m

# Train routes: the map edge they come from, and where they stop.
EDGES = {
    "north": (-2950, 3737),  # Ostkustbanan towards Solna and Arlanda
    "west": (-4904, 2950),  # Mälarbanan towards Sundbyberg
    "south": (-1850, -3699),  # Årsta bridge towards Södertälje
}
TRAINS = [
    {"id": "arlanda", "from": "north", "platform": 0, "back": True},
    {"id": "regional", "from": "west", "platform": 2, "back": True},
    {"id": "intercity", "from": "south", "to": "north", "back": False},
]


def ll(lon, lat):
    return ((lon - LON0) * KX, (lat - LAT0) * KY)


def fetch(bbox):
    if os.path.exists(CACHE):
        return json.load(open(CACHE))
    s, w, n, e = bbox
    b = f"({s},{w},{n},{e})"
    q = f"""[out:json][timeout:120];
(
  way["railway"~"^(rail|light_rail|tram|subway|narrow_gauge)$"]{b};
  way["railway"="platform"]{b};
  way["public_transport"="platform"]["train"]{b};
  way["highway"]["bridge"]{b};
  node["railway"="station"]{b};
);
out tags geom;"""
    req = urllib.request.Request(
        "https://overpass-api.de/api/interpreter",
        data=urllib.parse.urlencode({"data": q}).encode(),
        headers={"User-Agent": "stockholm-map-build/1.0"},
    )
    data = json.load(urllib.request.urlopen(req, timeout=180))
    os.makedirs(os.path.dirname(CACHE), exist_ok=True)
    json.dump(data, open(CACHE, "w"))
    return data


def flat(coords):
    out = []
    for x, y in coords:
        out += [round(x * 10), round(y * 10)]
    return out


def enc_poly(poly):
    def ring(r):
        return flat(list(r.coords)[:-1])
    return [ring(poly.exterior)] + [ring(i) for i in poly.interiors]


def polys(g):
    return [p for p in getattr(g, "geoms", [g]) if isinstance(p, Polygon) and not p.is_empty]


def lines(g):
    return [p for p in getattr(g, "geoms", [g]) if isinstance(p, LineString) and not p.is_empty]


def densify(coords, step):
    out = [coords[0]]
    for (ax, ay), (bx, by) in zip(coords, coords[1:]):
        d = math.hypot(bx - ax, by - ay)
        n = max(1, math.ceil(d / step))
        for k in range(1, n + 1):
            out.append((ax + (bx - ax) * k / n, ay + (by - ay) * k / n))
    return out


def smooth(u):
    u = min(max(u, 0.0), 1.0)
    return u * u * (3 - 2 * u)


city = json.load(open(CITY))
x0, y0, x1, y1 = [v / 10 for v in city["bounds"]]
CLIP = box(x0, y0, x1, y1)
lat_s, lat_n = LAT0 + y0 / KY, LAT0 + y1 / KY
lon_w, lon_e = LON0 + x0 / KX, LON0 + x1 / KX
osm = fetch((round(lat_s, 4), round(lon_w, 4), round(lat_n, 4), round(lon_e, 4)))
ways = [e for e in osm["elements"] if e["type"] == "way"]
geom = lambda e: [ll(g["lon"], g["lat"]) for g in e["geometry"]]


def rail_kind(t):
    s = t.get("service")
    if s in ("yard", "siding", "spur", "crossover"):
        return s
    return "main" if t.get("usage") == "main" else "line"


# --- tracks, gravel bed, platforms ---------------------------------------------------------
rail_ways = [e for e in ways if e["tags"].get("railway") == "rail"]
above = [e for e in rail_ways if not e["tags"].get("tunnel")]
rails_out, rail_lines = [], []
for e in above:
    ls = LineString(geom(e)).intersection(CLIP)
    for part in lines(ls):
        part = part.simplify(0.3)
        rail_lines.append(part)
        rails_out.append({"k": rail_kind(e["tags"]), "p": flat(part.coords)})
rail_union = unary_union(rail_lines)
bed = unary_union([l.buffer(2.4, cap_style=2, join_style=1) for l in rail_lines]).simplify(0.4)
railbed_out = [enc_poly(p) for p in polys(bed) if p.area > 20]

plat_out = []
for e in ways:
    t = e["tags"]
    if t.get("railway") != "platform" and not (t.get("public_transport") == "platform" and t.get("train")):
        continue
    if t.get("tunnel") or t.get("layer", "0").startswith("-"):
        continue
    pts = geom(e)
    shape_ = Polygon(pts) if len(pts) > 3 and e["geometry"][0] == e["geometry"][-1] else LineString(pts).buffer(2.5, cap_style=2)
    if not shape_.is_valid:
        shape_ = shape_.buffer(0)
    for p in polys(shape_.intersection(CLIP)):
        if p.area > 15:
            plat_out.append(enc_poly(p.simplify(0.3)))

# --- road bridges over the tracks ----------------------------------------------------------
bridge_ways = [
    e for e in ways
    if "highway" in e["tags"] and e["tags"].get("bridge") and e["tags"]["highway"] not in NOT_ROADS
]
groups = {}
for e in bridge_ways:
    key = e["tags"].get("name") or f"way{e['id']}"
    groups.setdefault(key, []).append(e)
bridges = []  # (name, width, layer, densified coords, lift per point 0..1)
JOIN = 1.5  # m: chain ends closer than this to another chain of the same bridge are joined
for name, es in groups.items():
    hw = es[0]["tags"]["highway"]
    w = 7 if hw.endswith("_link") else ROAD_W.get(hw, 7)
    layer = max(int(e["tags"].get("layer", "1") or 1) for e in es)
    merged = unary_union([LineString(geom(e)) for e in es])
    merged = [merged] if isinstance(merged, LineString) else linemerge(merged)
    chains = []
    for chain in lines(merged):
        for c in lines(chain.intersection(CLIP)):
            if c.length >= 5:
                chains.append(densify(list(c.coords), 3))
    if not chains:
        continue
    # pieces of one bridge that touch: one lifted structure, ramping only at its free ends
    n = len(chains)
    parent = list(range(n))
    def root(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i
    lsg = [LineString(c) for c in chains]
    joins = []  # (chain, end index, other chain, nearest point index)
    for i, c in enumerate(chains):
        for end in (0, len(c) - 1):
            pt = Point(c[end])
            for j in range(n):
                if j == i or lsg[j].distance(pt) > JOIN:
                    continue
                k = min(range(len(chains[j])), key=lambda q: (chains[j][q][0] - pt.x) ** 2 + (chains[j][q][1] - pt.y) ** 2)
                joins.append((i, end, j, k))
                parent[root(i)] = root(j)
    comps = {}
    for i in range(n):
        comps.setdefault(root(i), []).append(i)
    for members in comps.values():
        if not any(lsg[i].intersects(rail_union) for i in members):
            continue
        # distance along the structure to the nearest free end (Dijkstra over all points)
        node = {}
        for i in members:
            for q in range(len(chains[i])):
                node[(i, q)] = len(node)
        adj_b = [[] for _ in node]
        for i in members:
            c = chains[i]
            for q in range(len(c) - 1):
                d = math.hypot(c[q + 1][0] - c[q][0], c[q + 1][1] - c[q][1])
                a, b = node[(i, q)], node[(i, q + 1)]
                adj_b[a].append((b, d))
                adj_b[b].append((a, d))
        joined = set()
        for i, end, j, k in joins:
            if i in members and j in members:
                a, b = node[(i, end)], node[(j, k)]
                adj_b[a].append((b, 0.0))
                adj_b[b].append((a, 0.0))
                joined.add((i, end))
        dist = [1e18] * len(node)
        pq = []
        for i in members:
            for end in (0, len(chains[i]) - 1):
                if (i, end) not in joined:
                    dist[node[(i, end)]] = 0.0
                    pq.append((0.0, node[(i, end)]))
        if not pq:  # a closed loop: no ends to ramp from
            dist = [RAMP] * len(node)
        heapq.heapify(pq)
        while pq:
            d, u = heapq.heappop(pq)
            if d > dist[u]:
                continue
            for v, wv in adj_b[u]:
                if d + wv < dist[v]:
                    dist[v] = d + wv
                    heapq.heappush(pq, (d + wv, v))
        for i in members:
            lift = [smooth(dist[node[(i, q)]] / RAMP) for q in range(len(chains[i]))]
            bridges.append((name, w, layer, chains[i], lift))
print("lifted bridges:", sorted({b[0] for b in bridges}), file=sys.stderr)

# Segments of every lifted bridge, for nearest-point lookups.
seg_geoms, seg_info = [], []
for bi, (name, w, layer, pts, lift) in enumerate(bridges):
    scale = LAYER_LIFT if layer >= 2 else 1.0
    for i in range(len(pts) - 1):
        seg_geoms.append(LineString([pts[i], pts[i + 1]]))
        seg_info.append((bi, i, scale))
seg_tree = STRtree(seg_geoms)


def lift_at(x, y, dx, dy, reach):
    """Lift (0..LAYER_LIFT) at a point running in direction (dx, dy), or 0 when not on a bridge."""
    best, bestd = 0.0, 1e9
    pt = Point(x, y)
    for j in seg_tree.query(pt.buffer(reach)):
        bi, i, scale = seg_info[j]
        name, w, layer, pts, lift = bridges[bi]
        (ax, ay), (bx, by) = pts[i], pts[i + 1]
        sx, sy = bx - ax, by - ay
        sl = math.hypot(sx, sy) or 1e-9
        if abs((dx * sx + dy * sy) / sl) < 0.8:  # crossing under or over, not running along it
            continue
        d = seg_geoms[j].distance(pt)
        if d > w / 2 + 2 or d >= bestd:
            continue
        t = max(0.0, min(1.0, ((x - ax) * sx + (y - ay) * sy) / (sl * sl)))
        best, bestd = (lift[i] + (lift[i + 1] - lift[i]) * t) * scale, d
    return best


# Lanes that run over a lifted bridge: denser points and a lift per point.
bridge_area = unary_union([LineString(b[3]).buffer(b[1] / 2 + 3) for b in bridges])
lifted_lanes = 0
for lane in city["lanes"]:
    pts = [(lane["p"][i] / 10, lane["p"][i + 1] / 10) for i in range(0, len(lane["p"]), 2)]
    if not LineString(pts).intersects(bridge_area):
        lane.pop("e", None)
        continue
    dense = densify(pts, 3)
    e = []
    for i, (x, y) in enumerate(dense):
        a = dense[max(i - 1, 0)]
        b = dense[min(i + 1, len(dense) - 1)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        dl = math.hypot(dx, dy) or 1e-9
        e.append(round(100 * lift_at(x, y, dx / dl, dy / dl, lane["w"] / 2 + 8)))
    if max(e) > 0:
        lane["p"] = flat(dense)
        lane["e"] = e
        lifted_lanes += 1
    else:
        lane.pop("e", None)
print("lanes over lifted bridges:", lifted_lanes, file=sys.stderr)

# Cut the road paving away under the lifted part of each bridge.
cuts = []
for name, w, layer, pts, lift in bridges:
    run = []
    for p, f in zip(pts, lift):
        if f > 0.2:
            run.append(p)
        elif len(run) > 1:
            cuts.append(LineString(run).buffer(w / 2 + 0.8, cap_style=2))
            run = []
        else:
            run = []
    if len(run) > 1:
        cuts.append(LineString(run).buffer(w / 2 + 0.8, cap_style=2))
cut = unary_union(cuts)
roads_out = []
for rings in city["roads"]:
    outer = [(rings[0][i] / 10, rings[0][i + 1] / 10) for i in range(0, len(rings[0]), 2)]
    holes = [[(r[i] / 10, r[i + 1] / 10) for i in range(0, len(r), 2)] for r in rings[1:]]
    poly = Polygon(outer, holes)
    if not poly.is_valid:
        poly = poly.buffer(0)
    if not poly.intersects(cut):
        roads_out.append(rings)
        continue
    for p in polys(poly.difference(cut)):
        if p.area > 4:
            roads_out.append(enc_poly(p))
city["roads"] = roads_out

# Pillars: every few meters along the high part, never on a track or a road below.
ground_lanes = []
for lane in city["lanes"]:
    pts = [(lane["p"][i] / 10, lane["p"][i + 1] / 10) for i in range(0, len(lane["p"]), 2)]
    e = lane.get("e")
    if e is None:
        ground_lanes.append(LineString(pts).buffer(lane["w"] / 2 + 1.5))
        continue
    run = []
    for p, v in zip(pts, e):
        if v == 0:
            run.append(p)
        else:
            if len(run) > 1:
                ground_lanes.append(LineString(run).buffer(lane["w"] / 2 + 1.5))
            run = []
    if len(run) > 1:
        ground_lanes.append(LineString(run).buffer(lane["w"] / 2 + 1.5))
blocked = unary_union([rail_union.buffer(3.2)] + [g for g in ground_lanes if g.intersects(bridge_area)])
pillars = []
for name, w, layer, pts, lift in bridges:
    scale = LAYER_LIFT if layer >= 2 else 1.0
    line = LineString(pts)
    s = PILLAR_STEP / 2
    while s < line.length:
        p = line.interpolate(s)
        i = min(range(len(pts)), key=lambda k: (pts[k][0] - p.x) ** 2 + (pts[k][1] - p.y) ** 2)
        if lift[i] > 0.6 and not blocked.contains(p):
            pillars += [round(p.x * 10), round(p.y * 10), round(100 * lift[i] * scale)]
        s += PILLAR_STEP

# --- train routes -------------------------------------------------------------------------
PENALTY = {"main": 1.0, "line": 1.1, "crossover": 1.4, "yard": 2.5, "siding": 3.0, "spur": 6.0}
key = lambda g: (round(g["lon"], 7), round(g["lat"], 7))
node_xy, adj = {}, {}
for e in rail_ways:
    kind = rail_kind(e["tags"])
    tunnel = bool(e["tags"].get("tunnel"))
    g = e["geometry"]
    for a, b in zip(g, g[1:]):
        ka, kb = key(a), key(b)
        pa, pb = ll(a["lon"], a["lat"]), ll(b["lon"], b["lat"])
        node_xy[ka], node_xy[kb] = pa, pb
        d = math.hypot(pb[0] - pa[0], pb[1] - pa[1])
        # trains keep to the tracks above ground where they can (Citybanan is for commuter trains)
        cost = d * PENALTY[kind] * (3 if tunnel else 1)
        adj.setdefault(ka, []).append((kb, cost, tunnel))
        adj.setdefault(kb, []).append((ka, cost, tunnel))


def nearest_node(x, y, ok=lambda k: True):
    return min((k for k in node_xy if ok(k)), key=lambda k: (node_xy[k][0] - x) ** 2 + (node_xy[k][1] - y) ** 2)


def dijkstra(src, dst):
    dist, prev = {src: 0.0}, {}
    pq = [(0.0, src)]
    while pq:
        d, u = heapq.heappop(pq)
        if u == dst:
            break
        if d > dist[u]:
            continue
        for v, w, tun in adj[u]:
            nd = d + w
            if nd < dist.get(v, 1e18):
                dist[v], prev[v] = nd, (u, tun)
                heapq.heappush(pq, (nd, v))
    path, tun = [dst], []
    while path[-1] != src:
        u, t = prev[path[-1]]
        path.append(u)
        tun.append(t)
    return path[::-1], tun[::-1]


# The long-distance platforms at Stockholm Central and the track that runs along each one.
station = next(
    e for e in osm["elements"]
    if e["type"] == "node" and e.get("tags", {}).get("railway") == "station" and e["tags"].get("name") == "Stockholm Central"
)
sx_, sy_ = ll(station["lon"], station["lat"])
platform_tracks = []
for rings in plat_out:
    outer = Polygon([(rings[0][i] / 10, rings[0][i + 1] / 10) for i in range(0, len(rings[0]), 2)])
    if outer.centroid.distance(Point(sx_, sy_)) > 450 or outer.area < 300:
        continue
    near = [l for l in rail_lines if l.distance(outer) < 4 and l.length > 60]
    if not near:
        continue
    track = max(near, key=lambda l: l.intersection(outer.buffer(4)).length)
    # the platform end nearest the station building: trains stop there
    end = min(outer.exterior.coords, key=lambda c: (c[0] - sx_) ** 2 + (c[1] - sy_) ** 2)
    platform_tracks.append((outer.centroid.x, track, end))
platform_tracks.sort(key=lambda t: t[0])
print("platform tracks at Central:", len(platform_tracks), file=sys.stderr)

edge_nodes = {name: nearest_node(x, y) for name, (x, y) in EDGES.items()}
trains_out = []
for spec in TRAINS:
    src = edge_nodes[spec["from"]]
    if spec.get("to"):
        dst = edge_nodes[spec["to"]]
        stop_xy = (sx_, sy_)
    else:
        _, track, end = platform_tracks[min(spec["platform"], len(platform_tracks) - 1)]
        on = track.interpolate(track.project(Point(end)))
        dst = nearest_node(on.x, on.y)
        stop_xy = (on.x, on.y)
    path, tun = dijkstra(src, dst)
    pts = [node_xy[k] for k in path]
    # distance along the route, and the tunnel stretches
    cum = [0.0]
    for a, b in zip(pts, pts[1:]):
        cum.append(cum[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))
    inside = [i for i, p in enumerate(pts) if CLIP.contains(Point(p))]
    i0, i1 = inside[0], inside[-1]
    base = cum[i0]
    route = pts[i0 : i1 + 1]
    hide = []
    for i in range(i0, i1):
        if tun[i]:
            a, b = cum[i] - base, cum[i + 1] - base
            if hide and abs(hide[-1] - a) < 0.5:
                hide[-1] = b
            else:
                hide += [a, b]
    line = LineString(route)
    stop = line.project(Point(stop_xy))
    if not spec.get("to"):
        stop = line.length - 8
    trains_out.append({
        "id": spec["id"],
        "p": flat(route),
        "stop": round(stop, 1),
        "back": spec["back"],
        "hide": [round(v, 1) for v in hide],
    })
    print("train", spec["id"], "route", round(line.length), "m, stop at", round(stop), "m, tunnels", [round(v) for v in hide], file=sys.stderr)

city["rails"] = rails_out
city["railbed"] = railbed_out
city["platforms"] = plat_out
city["bridges"] = [
    {"n": n, "w": w, "l": layer, "p": flat(pts), "e": [round(100 * f * (LAYER_LIFT if layer >= 2 else 1.0)) for f in lift]}
    for n, w, layer, pts, lift in bridges
]
city["pillars"] = pillars
city["trains"] = trains_out
with open(CITY, "w") as fh:
    json.dump(city, fh, separators=(",", ":"))
print(
    "rails", len(rails_out), "railbed", len(railbed_out), "platforms", len(plat_out),
    "bridges", len(bridges), "pillars", len(pillars) // 3, "trains", len(trains_out),
    "size", round(os.path.getsize(CITY) / 1e6, 2), "MB", file=sys.stderr,
)
