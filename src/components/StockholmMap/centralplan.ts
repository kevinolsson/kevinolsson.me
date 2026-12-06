/*
 * Centralplan, the plaza between Stockholm Central's east front and Vasagatan, from
 * Klarabergsviadukten in the north to the ramps in the south. Checked against Google Maps 3D.
 * Map meters: x east, y north (0, 0 at 59.333 N 18.06 E). Drawn by Centralplan.tsx;
 * scripts/stockholm/overrides/centralplan-green.json keeps it paved.
 */

type XY = [number, number];

export const CENTRALPLAN = {
  // the plaza's paving: between the station's front and Vasagatan, and along its north side
  plaza: [
    [-242.7, -284.0],
    [-138.1, -232.2],
    [-79.5, -204.8],
    [-0.0, -375.2],
    [-13.2, -381.3],
    [-75.6, -413.2],
    [-81.3, -404.5],
    [-40.8, -382.3],
    [-51.8, -363.3],
    [-34.5, -352.5],
    [-42.0, -339.3],
    [-46.4, -341.5],
    [-66.5, -307.9],
    [-61.6, -305.3],
    [-79.4, -275.3],
    [-83.9, -277.8],
    [-104.0, -243.9],
    [-100.2, -241.7],
    [-108.5, -227.0],
    [-128.0, -237.9],
    [-120.8, -252.0],
    [-181.5, -282.9],
    [-202.8, -272.7],
    [-238.1, -289.4],
    [-224.6, -310.6]
  ] as XY[],
  // Vasagatan's curb, north to south: the taxis, trees and benches line up along it
  curb: [
    [-80.7, -208.0],
    [-3.2, -374.1]
  ] as XY[],
  // the round centerpiece: x, y, radius
  centerpiece: [-76, -250, 4.5] as [number, number, number],
  // along the curb (m from its north end): the taxi rank, and trees in planters with a bench
  taxis: { from: 50, n: 4 },
  trees: [108, 121, 134, 147, 160],
  // bike racks along the station front, far enough out that its wall doesn't hide them from the
  // camera: middle, direction (degrees from east), bikes
  bikes: [
    { at: [-86.4, -256.4] as XY, dir: -59.4, n: 10 },
    { at: [-48.9, -320.2] as XY, dir: -59.2, n: 8 }
  ],
  // a zebra crossing over Vasagatan at the main entrance: middle, the street's direction, width
  crossing: { at: [-28.5, -290.3] as XY, dir: -65, w: 25 },
  // where people walk, back and forth: the station doors to the crossing, to the viaduct, to the
  // ramps in the south, and along the curb
  walks: [
    [
      [-58, -304],
      [-39.8, -295.6],
      [-17.2, -285],
      [-12, -283]
    ],
    [
      [-77, -274],
      [-70, -250],
      [-88, -224],
      [-104, -222]
    ],
    [
      [-44, -343],
      [-40, -360],
      [-28, -384],
      [-14, -378]
    ],
    [
      [-74, -222],
      [-47, -282],
      [-31, -330],
      [-20, -360]
    ]
  ] as XY[][]
};
