import React from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { useControls } from "leva";
import { CityData } from "./cityGeometry";
import { useLifeClock } from "./lifeClock";
import {
  buildWaterNav,
  createFleet,
  Fleet,
  stepFleet,
  WaterNav
} from "./boatNav";
import {
  assignTypes,
  BOAT_SPECS,
  boatHash,
  PartColor,
  PartMesh
} from "./boatTypes";
import {
  BOX_GEOMETRY,
  CYL_GEOMETRY,
  HULL_GEOMETRY,
  SAIL_GEOMETRY,
  WAKE_GEOMETRY,
  WAKE_SHAPES,
  WakeShape
} from "./boatShapes";
import { createWakeMaterial } from "./wakeMaterial";

/*
 * Boats on the water: toy motorboats, cruisers, skiffs, sailboats and archipelago ferries
 * with flat white wakes. They follow routes through the water (boatNav), move on the shared
 * life clock, and their wakes stretch into streaks while the camera travels.
 */

const MAX_BOATS = 500;
// hull bottom, a little under the water surface (0.3)
const BASE_Y = 0.15;
// wakes lie just above the water
const WAKE_Y = 0.33;
// speed (m/s) at which the wake is `wake length` boat lengths long
const WAKE_REF_SPEED = 7;
const MESHES: PartMesh[] = ["hull", "box", "sail", "cyl"];
// mesh index of every part of every boat type, for the frame loop
const PART_MESH = BOAT_SPECS.map(sp =>
  sp.parts.map(p => MESHES.indexOf(p.mesh))
);

// one water graph per city data, kept across remounts (hot reloads of the page)
const navCache = new WeakMap<CityData, WaterNav>();
const navFor = (data: CityData) => {
  let nav = navCache.get(data);
  if (!nav) {
    nav = buildWaterNav(data);
    navCache.set(data, nav);
  }
  return nav;
};

// Instance slots per mesh: boat b owns [prefix[b], prefix[b + 1]) in boat order.
type Layout = Record<PartMesh, Int32Array>;

const buildLayout = (types: Uint8Array): Layout => {
  const layout = {} as Layout;
  MESHES.forEach(m => {
    const prefix = new Int32Array(types.length + 1);
    for (let b = 0; b < types.length; b++)
      prefix[b + 1] =
        prefix[b] + BOAT_SPECS[types[b]].parts.filter(p => p.mesh === m).length;
    layout[m] = prefix;
  });
  return layout;
};

// One instance matrix: turn `yaw` around +y, scale, then move.
const writeMatrix = (
  e: Float32Array,
  i: number,
  c: number,
  s: number,
  sx: number,
  sy: number,
  sz: number,
  tx: number,
  ty: number,
  tz: number
) => {
  const o = i * 16;
  e[o] = c * sx;
  e[o + 1] = 0;
  e[o + 2] = -s * sx;
  e[o + 3] = 0;
  e[o + 4] = 0;
  e[o + 5] = sy;
  e[o + 6] = 0;
  e[o + 7] = 0;
  e[o + 8] = s * sz;
  e[o + 9] = 0;
  e[o + 10] = c * sz;
  e[o + 11] = 0;
  e[o + 12] = tx;
  e[o + 13] = ty;
  e[o + 14] = tz;
  e[o + 15] = 1;
};

const upload = (mesh: THREE.InstancedMesh | null, count: number) => {
  if (!mesh) return;
  mesh.count = count;
  const m = mesh.instanceMatrix;
  m.clearUpdateRanges();
  m.addUpdateRange(0, count * 16);
  m.needsUpdate = true;
};

const PartMeshes = ({
  layout,
  refs,
  color,
  shadows
}: {
  layout: Layout;
  refs: Record<PartMesh, React.RefObject<THREE.InstancedMesh | null>>;
  color: Record<PartMesh, string>;
  shadows: boolean;
}) => {
  const geometry: Record<PartMesh, THREE.BufferGeometry> = {
    hull: HULL_GEOMETRY,
    box: BOX_GEOMETRY,
    sail: SAIL_GEOMETRY,
    cyl: CYL_GEOMETRY
  };
  return (
    <React.Fragment>
      {MESHES.map(m => {
        const cap = layout[m][layout[m].length - 1];
        if (!cap) return null;
        return (
          <instancedMesh
            key={`${m}-${cap}`}
            ref={refs[m]}
            args={[geometry[m], undefined, cap]}
            frustumCulled={false}
            castShadow={shadows}
            receiveShadow
          >
            <meshLambertMaterial color={color[m]} />
          </instancedMesh>
        );
      })}
    </React.Fragment>
  );
};

export const Boats = ({
  data
}: {
  data: CityData;
}): React.JSX.Element | null => {
  const clock = useLifeClock();
  const c = useControls("Boats", {
    amount: { value: 120, min: 0, max: MAX_BOATS, step: 1 },
    size: { value: 1.4, min: 0.5, max: 3, step: 0.05 },
    speed: { value: 1, min: 0, max: 3, step: 0.05 },
    ferries: {
      value: 0.1,
      min: 0,
      max: 0.5,
      step: 0.01,
      label: "ferry share"
    },
    sailboats: {
      value: 0.2,
      min: 0,
      max: 0.6,
      step: 0.01,
      label: "sail share"
    },
    hull: "#FFFFFF",
    cabin1: "#E5493A",
    cabin2: "#F4B731",
    cabin3: "#26303B",
    cabin4: "#2E9C8F",
    windows: "#2A3542",
    stripe: { value: "#1E3550", label: "ferry stripe" },
    chimney: "#2A2E35",
    sail: "#FFFFFF",
    wake: true,
    wakeShape: {
      value: WAKE_SHAPES[0] as string,
      options: WAKE_SHAPES,
      label: "wake shape"
    },
    wakeColor: { value: "#FFFFFF", label: "wake color" },
    wakeLength: {
      value: 1.5,
      min: 0,
      max: 6,
      step: 0.1,
      label: "wake length"
    },
    wakeSpread: {
      value: 1,
      min: 0.3,
      max: 2,
      step: 0.05,
      label: "wake spread"
    },
    streak: {
      value: 6,
      min: 0,
      max: 15,
      step: 0.5,
      label: "travel streak"
    },
    shadows: true
  });

  // the water graph takes ~150 ms, so build it after the city has shown
  const [built, setBuilt] = React.useState(() => ({
    data,
    nav: navCache.get(data) ?? null
  }));
  const nav = built.data === data ? built.nav : null;
  React.useEffect(() => {
    if (nav) return;
    const id = setTimeout(() => setBuilt({ data, nav: navFor(data) }), 60);
    return () => clearTimeout(id);
  }, [data, nav]);

  // all MAX_BOATS boats exist; `amount` decides how many run and show
  const sizeRef = React.useRef(c.size);
  sizeRef.current = c.size;
  const fleet: Fleet | null = React.useMemo(
    () =>
      nav
        ? createFleet(
            nav,
            BOAT_SPECS,
            assignTypes(MAX_BOATS, c.ferries, c.sailboats),
            sizeRef.current
          )
        : null,
    [nav, c.ferries, c.sailboats]
  );
  const layout = React.useMemo(
    () => (fleet ? buildLayout(fleet.type) : null),
    [fleet]
  );
  // smoothed wake length per boat
  const wakeLen = React.useMemo(() => new Float32Array(MAX_BOATS), [fleet]);
  // sails swing out to one side, a little more or less per boat
  const swing = React.useMemo(
    () =>
      Float32Array.from(
        { length: MAX_BOATS },
        (_, b) =>
          (boatHash(b, 21) < 0.5 ? 1 : -1) * (0.2 + 0.25 * boatHash(b, 22))
      ),
    []
  );

  // wakes are clipped to the water; one material (and mask texture) per water graph
  const wake = React.useMemo(
    () => (nav ? createWakeMaterial(nav) : null),
    [nav]
  );
  React.useEffect(
    () => () => {
      wake?.material.dispose();
      wake?.texture.dispose();
    },
    [wake]
  );
  React.useEffect(() => {
    wake?.material.color.set(c.wakeColor);
  }, [wake, c.wakeColor]);

  const hullRef = React.useRef<THREE.InstancedMesh>(null);
  const boxRef = React.useRef<THREE.InstancedMesh>(null);
  const sailRef = React.useRef<THREE.InstancedMesh>(null);
  const cylRef = React.useRef<THREE.InstancedMesh>(null);
  const wakeRef = React.useRef<THREE.InstancedMesh>(null);
  const refs = { hull: hullRef, box: boxRef, sail: sailRef, cyl: cylRef };
  const meshList = [hullRef, boxRef, sailRef, cylRef];
  // frame scratch, so the frame loop allocates nothing
  const scratch = React.useMemo(
    () => ({
      arrays: [null, null, null, null] as (Float32Array | null)[],
      slots: new Int32Array(MESHES.length)
    }),
    []
  );

  // per-instance colors for the hull and box parts (the other parts have one color each)
  const colorKey = [
    c.hull,
    c.cabin1,
    c.cabin2,
    c.cabin3,
    c.cabin4,
    c.windows,
    c.stripe,
    c.chimney,
    c.sail
  ].join();
  React.useLayoutEffect(() => {
    if (!fleet || !layout) return;
    const cabins = [c.cabin1, c.cabin2, c.cabin3, c.cabin4].map(
      v => new THREE.Color(v)
    );
    const role: Record<PartColor, THREE.Color> = {
      hull: new THREE.Color(c.hull),
      cabin: cabins[0],
      windows: new THREE.Color(c.windows),
      stripe: new THREE.Color(c.stripe),
      chimney: new THREE.Color(c.chimney),
      sail: new THREE.Color(c.sail)
    };
    (["hull", "box"] as PartMesh[]).forEach(m => {
      const mesh = refs[m].current;
      if (!mesh) return;
      let slot = 0;
      for (let b = 0; b < fleet.cap; b++) {
        const cabin = cabins[Math.floor(boatHash(b, 7) * cabins.length)];
        for (const p of BOAT_SPECS[fleet.type[b]].parts) {
          if (p.mesh !== m) continue;
          mesh.setColorAt(slot++, p.color === "cabin" ? cabin : role[p.color]);
        }
      }
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    });
  }, [fleet, layout, colorKey]);

  // nothing drawn until the first frame has placed the boats
  React.useLayoutEffect(() => {
    [...MESHES.map(m => refs[m].current), wakeRef.current].forEach(mesh => {
      if (!mesh) return;
      mesh.count = 0;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    });
  }, [layout, c.wake, c.wakeShape]);

  useFrame((_, delta) => {
    if (!nav || !fleet || !layout) return;
    const n = Math.min(c.amount, fleet.cap);
    stepFleet(nav, fleet, BOAT_SPECS, n, clock.dt, c.speed, c.size);

    const { arrays, slots } = scratch;
    for (let i = 0; i < MESHES.length; i++)
      arrays[i] =
        (meshList[i].current?.instanceMatrix.array as Float32Array) ?? null;
    slots.fill(0);
    const wakeMesh = c.wake ? wakeRef.current : null;
    const we = (wakeMesh?.instanceMatrix.array as Float32Array) ?? null;
    const ease = 1 - Math.exp(-Math.min(delta, 0.1) * 6);
    for (let b = 0; b < n; b++) {
      const t = fleet.type[b];
      const sp = BOAT_SPECS[t];
      const k = c.size * (fleet.alive[b] ? fleet.grow[b] : 0);
      const h = fleet.h[b];
      const ch = Math.cos(h);
      const sh = Math.sin(h);
      const x = fleet.x[b];
      const z = -fleet.y[b];
      for (let pi = 0; pi < sp.parts.length; pi++) {
        const p = sp.parts[pi];
        const mi = PART_MESH[t][pi];
        const e = arrays[mi];
        const slot = slots[mi]++;
        if (!e) continue;
        let pc = ch;
        let ps = sh;
        if (p.yaw) {
          const a = h + (p.yaw === "jib" ? Math.PI + swing[b] * 0.6 : swing[b]);
          pc = Math.cos(a);
          ps = Math.sin(a);
        }
        writeMatrix(
          e,
          slot,
          pc,
          ps,
          p.l * k,
          p.h * k,
          p.w * k,
          x + ch * p.x * k,
          BASE_Y + p.y * k,
          z - sh * p.x * k
        );
      }
      if (we) {
        // longer with speed, stretched by how far the boat moved this frame (the timelapse streak)
        const base =
          c.wakeLength *
          sp.len *
          c.size *
          Math.min(fleet.v[b] / WAKE_REF_SPEED, 1.4);
        const target = base + c.streak * fleet.moved[b];
        // life moves in steps on a trip: only follow on frames where it moved
        if (clock.tick) wakeLen[b] += (target - wakeLen[b]) * ease;
        const g = fleet.alive[b] ? fleet.grow[b] : 0;
        const spread = (sp.width * c.size + 0.7 * base) * c.wakeSpread;
        const back = sp.len * c.size * 0.45 * g;
        writeMatrix(
          we,
          b,
          ch,
          sh,
          wakeLen[b] * g,
          1,
          spread * g,
          x - ch * back,
          WAKE_Y,
          z + sh * back
        );
      }
    }
    for (let i = 0; i < MESHES.length; i++)
      upload(meshList[i].current, slots[i]);
    if (wakeMesh) upload(wakeMesh, n);
  });

  if (!layout) return null;
  return (
    <group>
      <PartMeshes
        layout={layout}
        refs={refs}
        color={{
          hull: "#ffffff",
          box: "#ffffff",
          sail: c.sail,
          cyl: c.chimney
        }}
        shadows={c.shadows}
      />
      {c.wake && wake && (
        <instancedMesh
          key={`wake-${c.wakeShape}`}
          ref={wakeRef}
          args={[
            WAKE_GEOMETRY[c.wakeShape as WakeShape] ?? WAKE_GEOMETRY.V,
            wake.material,
            MAX_BOATS
          ]}
          frustumCulled={false}
          receiveShadow
        />
      )}
    </group>
  );
};
