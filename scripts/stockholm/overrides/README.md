# Hand-tuned looks for the detailed areas

Checked against Google Maps 3D, one file per area.

- `<area>.json`: buildings by OpenStreetMap way id, read by `add_detail.py`:
  `{"24210274": {"c": "#E8C48A", "rc": "#3E4247", "h": 24, "roof": "flat" | "hip" | "point"}}`
  (`c` wall, `rc` roof, `h` height in m; every field is optional)
- `<area>-green.json`: read by `add_green.py`:
  `{"green": [[[x, y], ...]], "woods": [...], "paved": [...]}` in map meters (x east, y north,
  0, 0 at 59.333 N 18.06 E). Paved areas never turn green.
