# Stockholm map data

The isometric career map at `/lab/stockholm` reads `public/stockholm/city.json`. That file is built from OpenStreetMap data, via OpenFreeMap's vector tiles.

```sh
pip install mapbox-vector-tile shapely
python3 scripts/stockholm/fetch_tiles.py   # downloads tiles into scripts/stockholm/tiles/ (not committed)
python3 scripts/stockholm/build_city.py    # writes public/stockholm/city.json
```

The workplaces (`STOPS` in `build_city.py`) are matched to the building under each pin.

Map data © OpenStreetMap contributors (ODbL).
