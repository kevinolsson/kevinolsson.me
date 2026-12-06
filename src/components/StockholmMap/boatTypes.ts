/*
 * The boat types: how they move and the toy parts they are built from. Pure data (no three).
 * Sizes are meters; part x points to the bow, z to starboard, y is the height above the hull base.
 */

export type PartMesh = "hull" | "box" | "sail" | "cyl";
export type PartColor =
  "hull" | "cabin" | "windows" | "stripe" | "chimney" | "sail";

export interface BoatPart {
  mesh: PartMesh;
  color: PartColor;
  x: number;
  y: number;
  // length (along x), height, width (along z)
  l: number;
  h: number;
  w: number;
  // sails swing out from the mast: the main to one side, the jib points forward
  yaw?: "boom" | "jib";
}

export interface BoatSpec {
  name: string;
  len: number;
  width: number;
  // cruising speed range (m/s) and turn rate (rad/s)
  vmin: number;
  vmax: number;
  turn: number;
  accel: number;
  // navigation class: 0 small boats, 1 ferries
  cls: number;
  // how far right of the route they keep, as a share of the room there is
  laneMin: number;
  laneMax: number;
  parts: BoatPart[];
}

const hull = (len: number, width: number, h: number): BoatPart => ({
  mesh: "hull",
  color: "hull",
  x: 0,
  y: 0,
  l: len,
  h,
  w: width
});

export const BOAT_SPECS: BoatSpec[] = [
  {
    name: "motorboat",
    len: 8,
    width: 2.8,
    vmin: 6,
    vmax: 9,
    turn: 0.6,
    accel: 1.2,
    cls: 0,
    laneMin: 0.15,
    laneMax: 0.8,
    parts: [
      hull(8, 2.8, 0.9),
      { mesh: "box", color: "cabin", x: -0.3, y: 0.9, l: 2.6, h: 1, w: 2 }
    ]
  },
  {
    name: "cruiser",
    len: 12,
    width: 3.8,
    vmin: 5.5,
    vmax: 8,
    turn: 0.45,
    accel: 1,
    cls: 0,
    laneMin: 0.15,
    laneMax: 0.7,
    parts: [
      hull(12, 3.8, 1.2),
      { mesh: "box", color: "windows", x: -0.8, y: 1.2, l: 5, h: 0.9, w: 3 },
      { mesh: "box", color: "hull", x: -0.8, y: 2.1, l: 5.6, h: 0.3, w: 3.3 }
    ]
  },
  {
    name: "skiff",
    len: 5.5,
    width: 2.2,
    vmin: 7,
    vmax: 9,
    turn: 0.7,
    accel: 1.5,
    cls: 0,
    laneMin: 0.2,
    laneMax: 0.9,
    parts: [
      hull(5.5, 2.2, 0.6),
      { mesh: "box", color: "cabin", x: -0.4, y: 0.6, l: 0.9, h: 0.9, w: 0.9 }
    ]
  },
  {
    name: "sailboat",
    len: 10,
    width: 3.2,
    vmin: 3.5,
    vmax: 5,
    turn: 0.4,
    accel: 0.6,
    cls: 0,
    laneMin: 0.1,
    laneMax: 0.8,
    parts: [
      hull(10, 3.2, 0.9),
      { mesh: "box", color: "hull", x: -0.9, y: 0.9, l: 3.4, h: 0.55, w: 2.2 },
      { mesh: "box", color: "hull", x: 0.9, y: 0.9, l: 0.22, h: 12, w: 0.22 },
      {
        mesh: "sail",
        color: "sail",
        x: 0.75,
        y: 1.7,
        l: 4.4,
        h: 10.6,
        w: 0.12,
        yaw: "boom"
      },
      {
        mesh: "sail",
        color: "sail",
        x: 1.05,
        y: 1.2,
        l: 3.6,
        h: 10.2,
        w: 0.12,
        yaw: "jib"
      }
    ]
  },
  {
    // a white archipelago ferry: dark window bands, two decks, a chimney
    name: "ferry",
    len: 32,
    width: 7.5,
    vmin: 4.5,
    vmax: 5.5,
    turn: 0.2,
    accel: 0.35,
    cls: 1,
    laneMin: 0,
    laneMax: 0.4,
    parts: [
      { mesh: "hull", color: "stripe", x: 0, y: 0, l: 32, h: 0.7, w: 7.5 },
      { mesh: "hull", color: "hull", x: 0, y: 0.7, l: 32, h: 1.3, w: 7.5 },
      { mesh: "box", color: "windows", x: -3.5, y: 2, l: 20, h: 1.9, w: 6.6 },
      { mesh: "box", color: "hull", x: -3.5, y: 3.9, l: 21.4, h: 0.35, w: 7 },
      {
        mesh: "box",
        color: "windows",
        x: -1.5,
        y: 4.25,
        l: 11,
        h: 1.2,
        w: 5.4
      },
      { mesh: "box", color: "hull", x: -1.5, y: 5.45, l: 11.6, h: 0.3, w: 5.8 },
      { mesh: "box", color: "hull", x: 3, y: 5.75, l: 2.8, h: 1.3, w: 4 },
      { mesh: "cyl", color: "chimney", x: -4, y: 5.75, l: 1.7, h: 2.3, w: 1.7 }
    ]
  }
];

export const FERRY = 4;
export const SAILBOAT = 3;

// Stable pseudo-random 0..1 per boat.
export const boatHash = (i: number, salt: number) => {
  let x = (Math.imul(i + 1, 374761393) + Math.imul(salt, 668265263)) | 0;
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
};

// Boat type per slot. Stable per slot, so more boats just adds boats.
export const assignTypes = (
  cap: number,
  ferryShare: number,
  sailShare: number
): Uint8Array => {
  const t = new Uint8Array(cap);
  for (let i = 0; i < cap; i++) {
    const r = boatHash(i, 91);
    if (r < ferryShare) t[i] = FERRY;
    else if (r < ferryShare + sailShare) t[i] = SAILBOAT;
    else {
      // the rest: motorboats, cruisers and skiffs
      const q = boatHash(i, 92);
      t[i] = q < 0.5 ? 0 : q < 0.78 ? 1 : 2;
    }
  }
  return t;
};
