import React from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { useControls } from "leva";
import { CityData } from "./cityGeometry";
import { useLifeClock } from "./lifeClock";
import {
  platformGeometry,
  railbedGeometry,
  setTrackLook,
  trackGeometry,
  trackMaterial,
  TRACK_Y
} from "./railGeometry";
import { CAR_GAP, Train, TrainSpec } from "./trains";

// Tracks, platforms and trains. Owns the "Railway" and "Trains" folders in the Tweak panel.

// Per route: how many cars and how long. The Arlanda Express is a four-car set.
const SPECS: Record<string, TrainSpec> = {
  arlanda: { cars: 4, carLength: 26 },
  regional: { cars: 3, carLength: 26 },
  intercity: { cars: 6, carLength: 25 }
};
const DEFAULT_SPEC: TrainSpec = { cars: 4, carLength: 25 };

// A unit box sitting on y = 0, scaled per instance.
const unitBox = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);

// Car parts: [length trim (m), bottom, top, width] at size 1; heights above the rail top.
const UNDER = [2, 0, 0.55, 2.5];
const BODY = [0, 0.55, 3.9, 3.05];
const STRIPE = [0.4, 0.95, 1.35, 3.09];
const WINDOWS = [1.6, 2.0, 2.85, 3.09];
const ROOF = [0.8, 3.9, 4.15, 2.6];
const PARTS = [UNDER, BODY, STRIPE, WINDOWS, ROOF];
// windshield on the two outer ends of each train
const CAB = [0.12, 2.0, 3.1, 2.4];
const RAIL_TOP = TRACK_Y + 0.15;

// Writes a box transform: center (x, y bottom, z) in scene space, yaw from the map direction
// (c, s) = (cos, sin), and its size. Column-major, straight into an instance matrix array.
const put = (
  m: Float32Array,
  i: number,
  x: number,
  y: number,
  z: number,
  c: number,
  s: number,
  sx: number,
  sy: number,
  sz: number
) => {
  const o = i * 16;
  m[o] = c * sx;
  m[o + 1] = 0;
  m[o + 2] = -s * sx;
  m[o + 3] = 0;
  m[o + 4] = 0;
  m[o + 5] = sy;
  m[o + 6] = 0;
  m[o + 7] = 0;
  m[o + 8] = s * sz;
  m[o + 9] = 0;
  m[o + 10] = c * sz;
  m[o + 11] = 0;
  m[o + 12] = x;
  m[o + 13] = y;
  m[o + 14] = z;
  m[o + 15] = 1;
};

const hideAt = (m: Float32Array, i: number) => m.fill(0, i * 16, i * 16 + 16);

const Tracks = ({ data }: { data: CityData }) => {
  const c = useControls("Railway", {
    tracks: { value: true },
    // gravel under the whole yard; off, the ground between the tracks is grass
    bed: { value: false, label: "gravel between tracks" },
    gravel: "#A39788",
    sleepers: "#7A6F63",
    rails: "#E1E3E6",
    sleeperGap: {
      value: 0.65,
      min: 0.3,
      max: 2,
      step: 0.05,
      label: "sleeper gap (m)"
    },
    platforms: { value: true },
    platformColor: { value: "#DCD8D0", label: "platform" },
    platformHeight: {
      value: 1.7,
      min: 1,
      max: 3,
      step: 0.05,
      label: "platform top (m)"
    }
  });
  const bed = React.useMemo(() => railbedGeometry(data), [data]);
  const tracks = React.useMemo(() => trackGeometry(data), [data]);
  const platforms = React.useMemo(
    () => platformGeometry(data, c.platformHeight),
    [data, c.platformHeight]
  );
  const mat = React.useMemo(trackMaterial, []);
  React.useEffect(
    () =>
      setTrackLook(mat, {
        bed: c.gravel,
        sleeper: c.sleepers,
        rail: c.rails,
        sleeperGap: c.sleeperGap
      }),
    [mat, c.gravel, c.sleepers, c.rails, c.sleeperGap]
  );
  React.useEffect(() => () => bed.dispose(), [bed]);
  React.useEffect(() => () => tracks.dispose(), [tracks]);
  React.useEffect(() => () => platforms.dispose(), [platforms]);
  React.useEffect(() => () => mat.dispose(), [mat]);
  if (!c.tracks) return null;
  return (
    <group>
      {c.bed && (
        <mesh geometry={bed} receiveShadow>
          <meshLambertMaterial color={c.gravel} />
        </mesh>
      )}
      <mesh geometry={tracks} material={mat} receiveShadow />
      {c.platforms && (
        <mesh geometry={platforms} castShadow receiveShadow>
          <meshLambertMaterial color={c.platformColor} />
        </mesh>
      )}
    </group>
  );
};

const Trains = ({ data }: { data: CityData }) => {
  const clock = useLifeClock();
  const c = useControls("Trains", {
    trains: { value: true },
    trainSpeed: {
      value: 26,
      min: 5,
      max: 60,
      step: 1,
      label: "speed (m/s)"
    },
    dwell: { value: 12, min: 0, max: 60, step: 1, label: "wait at stop (s)" },
    gapBetween: {
      value: 10,
      min: 0,
      max: 120,
      step: 1,
      label: "pause between runs (s)"
    },
    trainSize: { value: 1.15, min: 0.8, max: 2, step: 0.05, label: "size" },
    trainShadows: { value: true, label: "shadows" },
    arlanda: { value: "#F5C518", label: "Arlanda Express" },
    arlandaStripe: { value: "#2A2E35", label: "Arlanda stripe" },
    regional: { value: "#F1F0EC", label: "regional" },
    regionalStripe: { value: "#2F64B0", label: "regional stripe" },
    intercity: { value: "#C9CDD3", label: "intercity" },
    intercityStripe: { value: "#38414D", label: "intercity stripe" },
    trainWindows: { value: "#22272E", label: "windows" },
    trainRoof: { value: "#D3D5D8", label: "roof" },
    trainUnder: { value: "#33363B", label: "underframe" }
  });

  const trains = React.useMemo(() => {
    const list = (data.trains ?? []).map(
      r => new Train(r, SPECS[r.id] ?? DEFAULT_SPEC)
    );
    // Start with something to see: one train rolling past the Handelsbanken stop, one about
    // to leave Central, one far out.
    const hb = data.stops.find(s => s.id === "handelsbanken");
    list.forEach(t => {
      if (t.back && hb) {
        const near = t.nearest(hb.x / 10, hb.y / 10);
        if (t.spec.cars === 4) t.place(near - 350, 26);
        else t.place(Math.max(near - 1800, 0), 26);
      } else t.dwellAt(4);
    });
    return list;
  }, [data]);
  const cars = trains.reduce((n, t) => n + t.spec.cars, 0);

  const meshes = React.useMemo(() => {
    const make = () => {
      const mesh = new THREE.InstancedMesh(
        unitBox,
        new THREE.MeshLambertMaterial({ color: "#ffffff" }),
        cars
      );
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      return mesh;
    };
    const parts = PARTS.map(make);
    const cabs = new THREE.InstancedMesh(
      unitBox,
      new THREE.MeshLambertMaterial({ color: "#ffffff" }),
      trains.length * 2
    );
    cabs.frustumCulled = false;
    cabs.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    return { parts, cabs };
  }, [cars, trains.length]);
  React.useEffect(
    () => () => {
      [...meshes.parts, meshes.cabs].forEach(m => {
        (m.material as THREE.Material).dispose();
        m.dispose();
      });
    },
    [meshes]
  );

  // colors: body and stripe per train, the rest one color each
  React.useEffect(() => {
    const [under, body, stripe, windows, roof] = meshes.parts;
    (under.material as THREE.MeshLambertMaterial).color.set(c.trainUnder);
    (windows.material as THREE.MeshLambertMaterial).color.set(c.trainWindows);
    (roof.material as THREE.MeshLambertMaterial).color.set(c.trainRoof);
    (meshes.cabs.material as THREE.MeshLambertMaterial).color.set(
      c.trainWindows
    );
    const look: Record<string, [string, string]> = {
      arlanda: [c.arlanda, c.arlandaStripe],
      regional: [c.regional, c.regionalStripe],
      intercity: [c.intercity, c.intercityStripe]
    };
    const col = new THREE.Color();
    let k = 0;
    (data.trains ?? []).forEach((r, ti) => {
      const [b, s] = look[r.id] ?? look.intercity;
      for (let i = 0; i < trains[ti].spec.cars; i++, k++) {
        body.setColorAt(k, col.set(b));
        stripe.setColorAt(k, col.set(s));
      }
    });
    if (body.instanceColor) body.instanceColor.needsUpdate = true;
    if (stripe.instanceColor) stripe.instanceColor.needsUpdate = true;
  }, [
    meshes,
    data,
    trains,
    c.arlanda,
    c.arlandaStripe,
    c.regional,
    c.regionalStripe,
    c.intercity,
    c.intercityStripe,
    c.trainWindows,
    c.trainRoof,
    c.trainUnder
  ]);

  const pf = React.useMemo(() => new Float64Array(2), []);
  const pb = React.useMemo(() => new Float64Array(2), []);
  const seed = React.useRef(12345);
  const rand = React.useCallback(() => {
    seed.current = (seed.current * 1103515245 + 12345) & 0x7fffffff;
    return seed.current / 0x7fffffff;
  }, []);

  useFrame(() => {
    if (!c.trains) return;
    const timing = {
      speed: c.trainSpeed,
      dwell: c.dwell,
      wait: c.gapBetween,
      accel: 0.9
    };
    const size = c.trainSize;
    const arrays = meshes.parts.map(
      m => m.instanceMatrix.array as Float32Array
    );
    const cabArr = meshes.cabs.instanceMatrix.array as Float32Array;
    let k = 0;
    trains.forEach((t, ti) => {
      t.update(clock.dt, timing, rand);
      const L = t.spec.carLength;
      for (let i = 0; i < t.spec.cars; i++, k++) {
        const front = t.s - i * (L + CAR_GAP);
        const back = front - L;
        const mid = (front + back) / 2;
        const lead = i === 0;
        const tail = i === t.spec.cars - 1;
        if (t.hidden(mid)) {
          arrays.forEach(a => hideAt(a, k));
          if (lead) hideAt(cabArr, ti * 2);
          if (tail) hideAt(cabArr, ti * 2 + 1);
          continue;
        }
        t.at(front, pf);
        t.at(back, pb);
        let dx = pf[0] - pb[0];
        let dy = pf[1] - pb[1];
        const dl = Math.hypot(dx, dy) || 1;
        dx /= dl;
        dy /= dl;
        const cx = (pf[0] + pb[0]) / 2;
        const cy = (pf[1] + pb[1]) / 2;
        PARTS.forEach((p, j) =>
          put(
            arrays[j],
            k,
            cx,
            RAIL_TOP + p[1] * size,
            -cy,
            dx,
            dy,
            L - p[0],
            (p[2] - p[1]) * size,
            p[3] * size
          )
        );
        // windshields on the outer ends
        const cab = (slot: number, sign: number) => {
          const off = sign * (L / 2 + CAB[0] / 2 - 0.02);
          put(
            cabArr,
            slot,
            cx + dx * off,
            RAIL_TOP + CAB[1] * size,
            -(cy + dy * off),
            dx,
            dy,
            CAB[0],
            (CAB[2] - CAB[1]) * size,
            CAB[3] * size
          );
        };
        if (lead) cab(ti * 2, 1);
        if (tail) cab(ti * 2 + 1, -1);
      }
    });
    meshes.parts.forEach(m => (m.instanceMatrix.needsUpdate = true));
    meshes.cabs.instanceMatrix.needsUpdate = true;
  });

  if (!c.trains || !trains.length) return null;
  return (
    <group>
      {meshes.parts.map((m, j) => (
        <primitive
          key={j}
          object={m}
          castShadow={c.trainShadows && j === 1}
          receiveShadow
        />
      ))}
      <primitive object={meshes.cabs} />
    </group>
  );
};

export const Railway = ({ data }: { data: CityData }): React.JSX.Element => (
  <group>
    <Tracks data={data} />
    <Trains data={data} />
  </group>
);
