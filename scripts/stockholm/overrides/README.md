# Hand-tuned looks for the detailed areas

Checked against Google Maps 3D, one file per area.

- `<area>.json`: buildings by OpenStreetMap way id, read by `add_detail.py`:
  `{"24210274": {"c": "#E8C48A", "rc": "#3E4247", "h": 24, "roof": "flat" | "hip" | "point"}}`
  (`c` wall, `rc` roof, `h` height in m; every field is optional)
- `<area>-green.json`: read by `add_green.py`:
  `{"green": [[[x, y], ...]], "woods": [...], "groves": [...], "paved": [...]}` in map meters
  (x east, y north, 0, 0 at 59.333 N 18.06 E). Paved areas never turn green. Groves are old parks
  and churchyards: green, with big tall trees close together.
- `<name>-bridge.json`: a street lifted over another one, read by `add_detail.py`:
  `{"name", "near": [x, y] on the street that goes over, "over": [x, y] the crossing's middle,
  "flat": m at full height either side, "ramp": m down to the ground, "width": m,
  "pillars": [m along the street from the middle]}`. The two streets no longer meet.
