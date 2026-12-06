# Stockholm map data

The isometric career map at `/lab/stockholm` reads `public/stockholm/city.json`. That file is built from OpenStreetMap data, via OpenFreeMap's vector tiles.

```sh
pip install mapbox-vector-tile shapely
python3 scripts/stockholm/fetch_tiles.py   # downloads tiles into scripts/stockholm/tiles/ (not committed)
python3 scripts/stockholm/build_city.py    # writes public/stockholm/city.json
python3 scripts/stockholm/add_rail.py      # adds railways, platforms, lifted bridges and train routes
python3 scripts/stockholm/add_landmarks.py # adds Sergels torg (Plattan and the fountain)
cp public/stockholm/city.json scripts/stockholm/cache/city.base.json   # keep: the next two start from it
python3 scripts/stockholm/add_detail.py    # detailed OSM buildings around the workplaces (+ overrides/)
python3 scripts/stockholm/add_green.py     # lawns, woods and trees in the parts people see
python3 scripts/stockholm/split_roads.py   # cuts the huge road surface into 200 m tiles (fast to draw)
node scripts/stockholm/make_preview.mjs    # the blurred loading picture (needs the site running)
```

The tiles have no railways, so `add_rail.py` reads them from OpenStreetMap through the Overpass API
(cached in `scripts/stockholm/cache/`, not committed). It also lifts the road bridges that cross a
railway (Barnhusbron, Kungsbron and others) so trains can pass under them.

The workplaces (`STOPS` in `build_city.py`) are matched to the building under each pin.

Map data © OpenStreetMap contributors (ODbL).

To redo only the last two steps (for example after editing `overrides/`):

```sh
cp scripts/stockholm/cache/city.base.json public/stockholm/city.json
python3 scripts/stockholm/add_detail.py && python3 scripts/stockholm/add_green.py
python3 scripts/stockholm/split_roads.py
```
