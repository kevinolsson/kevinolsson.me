"""Add hand-picked landmarks to public/stockholm/city.json.

Run from the repo root after build_city.py (and add_rail.py). Shapes come from OpenStreetMap by way id,
through the Overpass API (cached in scripts/stockholm/cache/landmarks.json, not committed).

Adds city.landmarks (coordinates in decimeters, x = east, y = north):
- plattan:  polygon rings of Sergels torg's sunken plaza (the black and white triangles)
- fountain: [x, y, radius] of Sergelfontänen, where the glass obelisk (Kristallvertikalaccent) stands
"""
import json, math, os, sys, urllib.parse, urllib.request

CITY = "public/stockholm/city.json"
CACHE = "scripts/stockholm/cache/landmarks.json"
LAT0, LON0 = 59.3330, 18.0600
KX = 111320 * math.cos(math.radians(LAT0))
KY = 110574

PLATTAN = 12108162  # Sergels torg, pedestrian area
FOUNTAIN = 40095637  # Sergelfontänen


def ll(g):
    return ((g["lon"] - LON0) * KX, (g["lat"] - LAT0) * KY)


def fetch():
    if os.path.exists(CACHE):
        return json.load(open(CACHE))
    q = f"[out:json][timeout:60];way(id:{PLATTAN},{FOUNTAIN});out tags geom;"
    req = urllib.request.Request(
        "https://overpass-api.de/api/interpreter",
        data=urllib.parse.urlencode({"data": q}).encode(),
        headers={"User-Agent": "stockholm-map-build/1.0"},
    )
    data = json.load(urllib.request.urlopen(req, timeout=90))
    os.makedirs(os.path.dirname(CACHE), exist_ok=True)
    json.dump(data, open(CACHE, "w"))
    return data


ways = {e["id"]: e for e in fetch()["elements"] if e["type"] == "way"}
plattan = [ll(g) for g in ways[PLATTAN]["geometry"]][:-1]
fountain = [ll(g) for g in ways[FOUNTAIN]["geometry"]][:-1]
cx = sum(p[0] for p in fountain) / len(fountain)
cy = sum(p[1] for p in fountain) / len(fountain)
r = sum(math.hypot(p[0] - cx, p[1] - cy) for p in fountain) / len(fountain)

city = json.load(open(CITY))
city["landmarks"] = {
    "plattan": [[v for x, y in plattan for v in (round(x * 10), round(y * 10))]],
    "fountain": [round(cx * 10), round(cy * 10), round(r * 10)],
}
with open(CITY, "w") as fh:
    json.dump(city, fh, separators=(",", ":"))
print("plattan points", len(plattan), "fountain at", round(cx), round(cy), "radius", round(r, 1), file=sys.stderr)
