# Stockholm map data

The isometric career map at `/lab/stockholm` reads `public/stockholm/city.json`. That file is built from OpenStreetMap data, via OpenFreeMap's vector tiles.

```sh
pip install mapbox-vector-tile shapely
python3 scripts/stockholm/fetch_tiles.py   # downloads tiles into scripts/stockholm/tiles/ (not committed)
python3 scripts/stockholm/build_city.py    # writes public/stockholm/city.json
python3 scripts/stockholm/add_rail.py      # adds railways, platforms, lifted bridges and train routes
python3 scripts/stockholm/add_landmarks.py # adds Sergels torg (Plattan and the fountain)
cp public/stockholm/city.json scripts/stockholm/cache/city.base.json   # keep: the next two start from it
python3 scripts/stockholm/add_detail.py    # detailed OSM buildings around the workplaces (+ overrides/), bridges over the water
python3 scripts/stockholm/add_green.py     # lawns, woods and trees in the parts people see
python3 scripts/stockholm/split_roads.py   # cuts the huge road surface into 200 m tiles (fast to draw)
node scripts/stockholm/make_preview.mjs    # the blurred loading picture (needs the site running)
```

The tiles have no railways, so `add_rail.py` reads them from OpenStreetMap through the Overpass API
(cached in `scripts/stockholm/cache/`, not committed). It also lifts the road bridges that cross a
railway (Barnhusbron, Kungsbron and others) so trains can pass under them.

The workplaces (`STOPS` in `build_city.py`) are matched to the building under each pin.

`add_detail.py` also turns every crossing of the water into a bridge: streets get a low arch on
their lane (a lift per point, like the bridges over the tracks), footways that cross on their own
become `footbridges` (drawn with the same deck, parapets and pillars) and their walks get a lift per
point (`walkE`, so people walk over them). Pillars stand only near the shores, so boats keep the
middle of the channels. The flat paving and paths left on the water under a bridge are cut away.
Railways over the water are not lifted yet.

Map data © OpenStreetMap contributors (ODbL).

To redo only the last two steps (for example after editing `overrides/`):

```sh
cp scripts/stockholm/cache/city.base.json public/stockholm/city.json
python3 scripts/stockholm/add_detail.py && python3 scripts/stockholm/add_green.py
python3 scripts/stockholm/split_roads.py
```

## Editing and loading

The browser builds the 3D city from `city.json` when the page loads, in two web workers
(`src/components/StockholmMap/cityWorker.ts`), so there is nothing to bake or regenerate by hand:

- **An override or the map data:** re-run the chain above from `cp …city.base.json` to
  `split_roads.py`, then reload. In dev the page warns in the console if `split_roads.py` was
  skipped (the map still works, it just builds slower).
- **An area, a hero or any other component:** just save; the dev server reloads it.
- **A color, a size or a toggle:** Tweak panel, live, no rebuild.
- **The loading picture** (`public/stockholm/overview-preview.webp`) only goes stale when the
  overview changes a lot: re-run `make_preview.mjs` with the dev server up.
