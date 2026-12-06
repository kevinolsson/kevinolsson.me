import * as THREE from "three";
import { CityScene, Hero, Placements } from "./cityGeometry";
import type { StreetBake } from "./streetGeometry";

/*
 * The built city as plain typed arrays, so it can cross from the build worker (cityWorker.ts) to
 * the page without copying: every array's buffer is transferred. Geometry keeps all its
 * attributes, the index and the bounding sphere; nothing about its look is decided here.
 */

type Attr = { name: string; array: Float32Array; itemSize: number };
export interface PackedGeometry {
  attrs: Attr[];
  index: Uint32Array | Uint16Array | null;
  // x, y, z, radius
  sphere: [number, number, number, number] | null;
}
type PackedHero = Omit<Hero, "geometry" | "annexes"> & {
  geometry: PackedGeometry;
  annexes: { building: number; geometry: PackedGeometry }[];
};
export type PackedStreets = {
  [K in keyof StreetBake]: StreetBake[K] extends THREE.BufferGeometry
    ? PackedGeometry
    : StreetBake[K];
};
export type PackedScene = {
  [K in keyof CityScene]: CityScene[K] extends THREE.BufferGeometry
    ? PackedGeometry
    : K extends "heroes"
      ? PackedHero[]
      : K extends "streets"
        ? PackedStreets | undefined
        : CityScene[K];
};

const packGeometry = (
  g: THREE.BufferGeometry,
  transfer: Set<ArrayBuffer>
): PackedGeometry => {
  const attrs = Object.entries(g.attributes).map(([name, a]) => {
    const array = (a as THREE.BufferAttribute).array as Float32Array;
    transfer.add(array.buffer as ArrayBuffer);
    return { name, array, itemSize: a.itemSize };
  });
  const index = (g.index?.array as Uint32Array | Uint16Array) ?? null;
  if (index) transfer.add(index.buffer as ArrayBuffer);
  const s = g.boundingSphere;
  return {
    attrs,
    index,
    sphere: s ? [s.center.x, s.center.y, s.center.z, s.radius] : null
  };
};

const unpackGeometry = (p: PackedGeometry) => {
  const g = new THREE.BufferGeometry();
  p.attrs.forEach(a =>
    g.setAttribute(a.name, new THREE.BufferAttribute(a.array, a.itemSize))
  );
  if (p.index) g.setIndex(new THREE.BufferAttribute(p.index, 1));
  if (p.sphere) {
    const [x, y, z, r] = p.sphere;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, y, z), r);
  } else g.computeBoundingSphere();
  return g;
};

const isGeometry = (v: unknown): v is THREE.BufferGeometry =>
  v instanceof THREE.BufferGeometry;
const isPacked = (v: unknown): v is PackedGeometry =>
  !!v && typeof v === "object" && "attrs" in v && "sphere" in v;

// Geometry and placements in a flat object of them (the scene's top level, the streets).
const packFlat = (obj: object, transfer: Set<ArrayBuffer>) => {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (isGeometry(v)) out[k] = packGeometry(v, transfer);
    else {
      if (v && typeof v === "object" && "data" in v)
        transfer.add((v as Placements).data.buffer as ArrayBuffer);
      out[k] = v;
    }
  }
  return out;
};
const unpackFlat = (obj: object) => {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj))
    out[k] = isPacked(v) ? unpackGeometry(v) : v;
  return out;
};

export const packStreets = (streets: StreetBake) => {
  const transfer = new Set<ArrayBuffer>();
  const packed = packFlat(streets, transfer) as PackedStreets;
  return { packed, transfer: [...transfer] };
};
export const unpackStreets = (p: PackedStreets) =>
  unpackFlat(p) as unknown as StreetBake;

export const packScene = (scene: CityScene) => {
  const transfer = new Set<ArrayBuffer>();
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(scene)) {
    if (isGeometry(v)) out[k] = packGeometry(v, transfer);
    else if (k === "streets" && v) out[k] = packFlat(v, transfer);
    else if (k === "heroes")
      out[k] = (v as Hero[]).map(h => ({
        ...h,
        geometry: packGeometry(h.geometry, transfer),
        annexes: h.annexes.map(a => ({
          building: a.building,
          geometry: packGeometry(a.geometry, transfer)
        }))
      }));
    else {
      if (v && typeof v === "object" && "data" in v)
        transfer.add((v as Placements).data.buffer as ArrayBuffer);
      out[k] = v;
    }
  }
  return { packed: out as PackedScene, transfer: [...transfer] };
};

export const unpackScene = (p: PackedScene): CityScene => {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(p)) {
    if (isPacked(v)) out[k] = unpackGeometry(v);
    else if (k === "streets" && v) out[k] = unpackFlat(v);
    else if (k === "heroes")
      out[k] = (v as PackedHero[]).map(h => ({
        ...h,
        geometry: unpackGeometry(h.geometry),
        annexes: h.annexes.map(a => ({
          building: a.building,
          geometry: unpackGeometry(a.geometry)
        }))
      }));
    else out[k] = v;
  }
  return out as unknown as CityScene;
};

// Every typed array's buffer in a plain object tree, for postMessage's transfer list.
export const buffersIn = (v: unknown, out = new Set<ArrayBuffer>()) => {
  if (ArrayBuffer.isView(v)) out.add(v.buffer as ArrayBuffer);
  else if (Array.isArray(v)) v.forEach(x => buffersIn(x, out));
  else if (v && typeof v === "object")
    Object.values(v).forEach(x => buffersIn(x, out));
  return out;
};
