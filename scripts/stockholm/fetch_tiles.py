"""Download OpenFreeMap z14 vector tiles covering inner Stockholm into scripts/stockholm/tiles/.

Run from the repo root: python3 scripts/stockholm/fetch_tiles.py
The tiles are not committed; build_city.py turns them into public/stockholm/city.json.
"""
import json, math, os, urllib.request

Z = 14
S, W, N, E = 59.300, 17.995, 59.360, 18.115  # inner Stockholm, Kungsholmen to Djurgården
OUT = "scripts/stockholm/tiles"

def tx(lon):
    return int((lon + 180) / 360 * 2 ** Z)

def ty(lat):
    r = math.radians(lat)
    return int((1 - math.log(math.tan(r) + 1 / math.cos(r)) / math.pi) / 2 * 2 ** Z)

tilejson = json.load(urllib.request.urlopen("https://tiles.openfreemap.org/planet"))
url = tilejson["tiles"][0]
os.makedirs(OUT, exist_ok=True)
for x in range(tx(W), tx(E) + 1):
    for y in range(ty(N), ty(S) + 1):
        path = f"{OUT}/{Z}_{x}_{y}.pbf"
        if os.path.exists(path):
            continue
        with urllib.request.urlopen(url.format(z=Z, x=x, y=y)) as r, open(path, "wb") as fh:
            fh.write(r.read())
        print("saved", path)
