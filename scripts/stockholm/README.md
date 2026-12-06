# Stockholm map data

The isometric career map at `/lab/stockholm` reads `public/stockholm/city.json`. That file is built from OpenStreetMap data, via OpenFreeMap's vector tiles.

```sh
pip install mapbox-vector-tile shapely
python3 scripts/stockholm/fetch_tiles.py   # downloads tiles into scripts/stockholm/tiles/ (not committed)
python3 scripts/stockholm/build_city.py    # writes public/stockholm/city.json
python3 scripts/stockholm/add_rail.py      # adds railways, platforms, lifted bridges and train routes
python3 scripts/stockholm/add_landmarks.py # adds Sergels torg (Plattan and the fountain)
```

The tiles have no railways, so `add_rail.py` reads them from OpenStreetMap through the Overpass API
(cached in `scripts/stockholm/cache/`, not committed). It also lifts the road bridges that cross a
railway (Barnhusbron, Kungsbron and others) so trains can pass under them.

The workplaces (`STOPS` in `build_city.py`) are matched to the building under each pin.

Map data © OpenStreetMap contributors (ODbL).
