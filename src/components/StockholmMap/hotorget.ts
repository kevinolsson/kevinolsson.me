/*
 * Hötorget, the market square between PUB (west), Konserthuset (east), Hötorgshallen (south) and
 * the street (north), and the pedestrian passage from it past Hötorgshallen toward Sergels torg.
 * Checked against Google Maps 3D. Map meters: x east, y north (0, 0 at 59.333 N 18.06 E).
 * Drawn by Hotorget.tsx; scripts/stockholm/overrides/hotorget-green.json keeps it paved.
 */

type XY = [number, number];

export const HOTORGET = {
  // the square's paving, along PUB's and Konserthuset's fronts
  square: [
    [103.6, 163.6],
    [121.4, 155.6],
    [158.8, 174.2],
    [165.2, 196.1],
    [162.4, 201.7],
    [160.1, 200.6],
    [143.4, 233.6],
    [145.2, 234.5],
    [142.3, 240.4],
    [146.0, 249.8],
    [82.4, 218.5],
    [79.1, 212.9]
  ] as XY[],
  // the passage south-east of it, between Hötorgshallen and the towers' podium
  passage: [
    [159.0, 174.4],
    [165.1, 195.8],
    [216.0, 220.9],
    [215.9, 204.3],
    [169.5, 180.6],
    [188.8, 142.2],
    [206.3, 88.8],
    [195.2, 84.4],
    [174.2, 122.7],
    [178.5, 125.2]
  ] as XY[],
  // the square's frame: along the fronts (north-north-west) and across them (east-north-east)
  along: [-0.451, 0.892] as XY,
  across: [0.892, 0.451] as XY,
  // the market stalls in three double rows, back to back: x, y, which way they face (1 = across)
  stalls: [
    [115.5, 168.9, -1],
    [110.7, 178.3, -1],
    [96.5, 206.5, -1],
    [91.7, 215.9, -1],
    [121.8, 163.9, 1],
    [112.3, 182.8, 1],
    [107.5, 192.2, 1],
    [102.8, 201.6, 1],
    [136.1, 168.1, -1],
    [131.3, 177.5, -1],
    [126.5, 186.9, -1],
    [117.0, 205.7, -1],
    [112.3, 215.1, -1],
    [107.5, 224.5, -1],
    [132.8, 182.0, 1],
    [128.1, 191.4, 1],
    [123.3, 200.8, 1],
    [149.2, 179.8, -1],
    [144.4, 189.2, -1],
    [130.2, 217.4, -1],
    [125.4, 226.8, -1],
    [150.7, 184.2, 1],
    [141.9, 201.8, 1],
    [137.1, 211.2, 1],
    [132.4, 220.6, 1]
  ] as [number, number, number][],
  // trees along PUB's front
  trees: [
    [108.5, 170.6],
    [104.0, 179.5],
    [99.5, 188.4],
    [95.0, 197.3],
    [90.4, 206.2],
    [85.9, 215.2]
  ] as XY[],
  // Konserthuset's colonnade front, south to north: the steps and columns stand in front of it
  front: [
    [160.1, 200.6],
    [143.4, 233.6]
  ] as XY[]
};
