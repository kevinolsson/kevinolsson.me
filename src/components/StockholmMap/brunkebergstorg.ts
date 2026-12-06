/*
 * Brunkebergstorg, the square south of Riksbanken, between the street (Brunkebergstorg, wrapping
 * round its north and west sides) and the Gallerian block with Hotel At Six and Hobo. Checked
 * against Google Maps 3D and OpenStreetMap. Map meters: x east, y north (0, 0 at 59.333 N 18.06 E).
 * Drawn by Brunkebergstorg.tsx; scripts/stockholm/overrides/brunkebergstorg-green.json keeps the
 * square paved.
 */

type XY = [number, number];

export const BRUNKEBERGSTORG = {
  // the square's paving: the pedestrian area the map data has here
  square: [
    [343.6, -168.8],
    [352.7, -163.3],
    [375.9, -156.6],
    [381.0, -150.0],
    [381.9, -145.5],
    [384.1, -145.2],
    [394.7, -268.3],
    [390.2, -270.1],
    [353.6, -207.2],
    [340.5, -182.4],
    [339.6, -176.9]
  ] as XY[],
  // the paving grid runs along the Gallerian's front (degrees)
  turn: 4.9,
  // the Gallerian's front, north to south: the cafés line up along it
  front: [
    [384.1, -145.2],
    [394.7, -268.3]
  ] as XY[],
  // the two round sunken fountains: x, y, radius
  fountains: [
    [365, -189, 6],
    [374.5, -222, 6]
  ] as [number, number, number][],
  // the round raised planter with flowers (and a small tree in it): x, y, radius
  flowers: [[374.8, -168.6, 5]] as [number, number, number][],
  // trees in round planters: x, y, planter radius
  trees: [
    [355.8, -169.8, 2.2],
    [347.2, -180.0, 2],
    [382.1, -247.6, 2.2],
    [381.5, -196.5, 1.8]
  ] as [number, number, number][],
  // café terraces along the Gallerian's front: from y to y, depth (m)
  cafes: [
    { name: "Hotel At Six", from: -200, to: -232, depth: 4.5 },
    { name: "Hobo", from: -237, to: -262, depth: 4 }
  ],
  // bike racks: middle, direction (degrees from east), bikes
  bikes: [
    { at: [350.5, -197] as XY, dir: -62, n: 8 },
    { at: [361, -163.2] as XY, dir: 16, n: 6 }
  ],
  // zebra crossings over the street: middle, the street's direction (degrees from east), width
  crossings: [
    { at: [350, -157.7] as XY, dir: 198, w: 7 },
    { at: [347, -204] as XY, dir: -63.4, w: 7 }
  ]
};
