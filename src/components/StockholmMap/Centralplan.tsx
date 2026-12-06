import React from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { useControls } from "leva";
import { hash } from "./cityGeometry";
import { useLifeClock } from "./lifeClock";
import { Crowd, CrowdRig, Person } from "./people";
import { CENTRALPLAN as CP } from "./centralplan";
import {
  BIKES,
  GEO,
  Item,
  Many,
  MARK_Y,
  pavingMaterial,
  rad,
  SHIRTS,
  SKINS,
  sx,
  XY,
  Y
} from "./squareKit";

/*
 * Centralplan dialed in (data in centralplan.ts): the plaza in front of Stockholm Central paved in
 * light stone instead of grass, a round centerpiece with a bronze ring, bike racks full of bikes
 * along the station front, trees in planters and benches along Vasagatan, a taxi rank, a zebra
 * crossing over Vasagatan at the main entrance, and a steady stream of people walking between the
 * station doors, the crossing, the viaduct and the ramps (they step with the timelapse), with
 * more sitting and waiting. Owns the "Centralplan" Tweak folder.
 */

const WALK = 3; // m/s

// along Vasagatan's curb (north to south) and in from it, into the plaza
const [[CAX, CAY], [CBX, CBY]] = CP.curb;
const CLEN = Math.hypot(CBX - CAX, CBY - CAY);
const ALONG: XY = [(CBX - CAX) / CLEN, (CBY - CAY) / CLEN];
const INWARD: XY = [ALONG[1], -ALONG[0]];
const curbYaw = Math.atan2(ALONG[1], ALONG[0]);
const onCurb = (s: number, d: number): XY => [
  CAX + ALONG[0] * s + INWARD[0] * d,
  CAY + ALONG[1] * s + INWARD[1] * d
];

export const Centralplan = () => {
  const clock = useLifeClock();
  const c = useControls(
    "Centralplan",
    {
      plaza: { value: true, label: "dialed in" },
      stone: { value: "#D8D4CC", label: "paving" },
      bands: { value: "#C3BEB5", label: "paving bands" },
      bronze: { value: "#8C6A3F", label: "sculpture" },
      taxi: { value: "#F2C230", label: "taxis" },
      walkers: { value: 28, min: 0, max: 60, step: 1 },
      people: { value: 24, min: 0, max: 60, step: 1, label: "sitting, waiting" }
    },
    { collapsed: true }
  );

  // ---- the paving
  const paving = React.useMemo(
    () =>
      [CP.plaza].map(ring =>
        new THREE.ShapeGeometry(
          new THREE.Shape(ring.map(([x, y]) => new THREE.Vector2(x, y)))
        )
          .rotateX(-Math.PI / 2)
          .translate(0, Y, 0)
      ),
    []
  );
  React.useEffect(() => () => paving.forEach(g => g.dispose()), [paving]);
  const pmat = React.useMemo(pavingMaterial, []);
  React.useEffect(() => () => pmat.dispose(), [pmat]);
  React.useEffect(() => {
    const u = pmat.userData.uniforms;
    u.uLight.value.set(c.stone);
    u.uDark.value.set(c.bands);
    u.uBand.value = 7.5;
    u.uBandW.value = 0.7;
    u.uTile.value = 1.5;
    u.uJoint.value = 0.07;
    u.uTurn.value = curbYaw + Math.PI / 2;
  }, [pmat, c.stone, c.bands]);

  const mats = React.useMemo(
    () => ({
      stone: new THREE.MeshLambertMaterial({ color: "#C9C4BA" }),
      bronze: new THREE.MeshLambertMaterial({ flatShading: true }),
      soil: new THREE.MeshLambertMaterial({ color: "#6B4A2F" }),
      trunk: new THREE.MeshLambertMaterial({ color: "#7A5A43" }),
      leaf: new THREE.MeshLambertMaterial({ flatShading: true }),
      wood: new THREE.MeshLambertMaterial({ color: "#B98A5E" }),
      dark: new THREE.MeshLambertMaterial({ color: "#2F3237" }),
      steel: new THREE.MeshLambertMaterial({ color: "#9AA0A7" }),
      paint: new THREE.MeshLambertMaterial(),
      taxi: new THREE.MeshLambertMaterial(),
      glass: new THREE.MeshLambertMaterial({ color: "#3A4A5C" }),
      sign: new THREE.MeshLambertMaterial({
        color: "#FFFFFF",
        emissive: "#FFF4C0",
        emissiveIntensity: 0.3
      }),
      zebra: new THREE.MeshLambertMaterial({ color: "#FFFFFF" })
    }),
    []
  );
  React.useEffect(() => {
    mats.bronze.color.set(c.bronze);
    mats.taxi.color.set(c.taxi);
  }, [mats, c.bronze, c.taxi]);
  React.useEffect(
    () => () => Object.values(mats).forEach(m => m.dispose()),
    [mats]
  );

  // ---- the centerpiece: a low stone ring with a bronze ring standing on a pedestal
  const [px, py, pr] = CP.centerpiece;

  // ---- trees in planters along the curb, a bench beside each
  const green = React.useMemo(() => {
    const pots: Item[] = [];
    const soil: Item[] = [];
    const trunks: Item[] = [];
    const tops: Item[] = [];
    const benches: Item[] = [];
    const sitters: Person[] = [];
    CP.trees.forEach((s, i) => {
      const p = onCurb(s, 3.4);
      pots.push({ p: sx(p), s: [1.7, 0.6, 1.7] });
      soil.push({ p: sx(p, Y + 0.6), s: [1.45, 0.06, 1.45] });
      trunks.push({ p: sx(p, Y + 0.6), s: [0.26, 2.8, 0.26] });
      tops.push({
        p: sx(p, Y + 5),
        s: [2.5, 2.3, 2.5],
        c: hash(i, 31) > 0.5 ? "#5FB040" : "#4FA83A"
      });
      // the bench, facing the plaza
      const b = onCurb(s + 5.5, 3.4);
      benches.push({ p: sx(b, Y + 0.42), s: [2.2, 0.12, 0.7], r: curbYaw });
      benches.push({
        p: sx(onCurb(s + 5.5, 3.1), Y + 0.55),
        s: [2.2, 0.55, 0.1],
        r: curbYaw
      });
      for (const o of [-0.8, 0.8])
        benches.push({
          p: sx(onCurb(s + 5.5 + o, 3.4)),
          s: [0.12, 0.42, 0.6],
          r: curbYaw
        });
      if (hash(i, 37) > 0.3) {
        const [sxx, syy] = onCurb(s + 5.5 + (hash(i, 41) - 0.5), 3.55);
        sitters.push({
          x: sxx,
          z: -syy,
          yaw: curbYaw + Math.PI / 2,
          pose: "sit",
          phase: i
        });
      }
    });
    return { pots, soil, trunks, tops, benches, sitters };
  }, []);

  // ---- the taxi rank at the curb: cars nose to tail, a sign at the head
  const taxis = React.useMemo(() => {
    const bodies: Item[] = [];
    const cabins: Item[] = [];
    const signs: Item[] = [];
    const wheels: Item[] = [];
    for (let k = 0; k < CP.taxis.n; k++) {
      const s = CP.taxis.from + k * 5.6;
      const p = onCurb(s, 2.2);
      bodies.push({ p: sx(p, Y + 0.35), s: [4.3, 0.8, 1.85], r: curbYaw });
      cabins.push({
        p: sx(onCurb(s + 0.2, 2.2), Y + 1.15),
        s: [2.3, 0.62, 1.65],
        r: curbYaw
      });
      signs.push({
        p: sx(onCurb(s + 0.2, 2.2), Y + 1.77),
        s: [0.6, 0.22, 0.3],
        r: curbYaw
      });
      for (const f of [-1.4, 1.4])
        for (const w of [-0.95, 0.95])
          wheels.push({
            p: sx(onCurb(s + f, 2.2 + w), Y + 0.35),
            s: [0.35, 0.25, 0.35],
            r: curbYaw,
            t: Math.PI / 2
          });
    }
    // the rank's sign on a post
    const sp = onCurb(CP.taxis.from - 3.5, 1.2);
    const post: Item[] = [{ p: sx(sp), s: [0.06, 2.6, 0.06] }];
    signs.push({ p: sx(sp, Y + 2.6), s: [1.2, 0.5, 0.12], r: curbYaw });
    const waiting: Person[] = [];
    for (let k = 0; k < 3; k++) {
      const [wx, wy] = onCurb(CP.taxis.from - 2 - k * 0.9, 4.6);
      waiting.push({
        x: wx,
        z: -wy,
        yaw: curbYaw + Math.PI,
        pose: "stand",
        phase: k * 1.3
      });
    }
    return { bodies, cabins, signs, wheels, post, waiting };
  }, []);

  // ---- bike racks along the station front (people size, like the crowds)
  const bikes = React.useMemo(() => {
    const bars: Item[] = [];
    const wheels: Item[] = [];
    const frames: Item[] = [];
    let n = 0;
    for (const rack of CP.bikes) {
      const a = rad(rack.dir);
      const d: XY = [Math.cos(a), Math.sin(a)];
      bars.push({ p: sx(rack.at), s: [rack.n * 1.1 + 0.4, 0.7, 0.12], r: a });
      for (let k = 0; k < rack.n; k++) {
        if (hash(k + rack.n, 53) < 0.15) continue;
        const o = (k - (rack.n - 1) / 2) * 1.1;
        const [x, y] = [rack.at[0] + d[0] * o, rack.at[1] + d[1] * o];
        const nx = -d[1];
        const ny = d[0];
        for (const w of [-0.75, 0.75])
          wheels.push({
            p: sx([x + nx * w, y + ny * w], Y + 0.5),
            s: [0.48, 0.48, 0.48],
            r: a
          });
        frames.push({
          p: sx([x, y], Y + 0.58),
          s: [0.1, 0.48, 1.5],
          r: a,
          c: BIKES[Math.floor(hash(n++, 59) * BIKES.length)]
        });
      }
    }
    return { bars, wheels, frames };
  }, []);

  // ---- the zebra over Vasagatan
  const zebra = React.useMemo(() => {
    const cr = CP.crossing;
    const a = rad(cr.dir);
    const nrm: XY = [-Math.sin(a), Math.cos(a)];
    const out: Item[] = [];
    for (let o = -cr.w / 2 + 0.45; o < cr.w / 2 - 0.2; o += 1)
      out.push({
        p: sx([cr.at[0] + nrm[0] * o, cr.at[1] + nrm[1] * o], MARK_Y),
        s: [3.2, 0.02, 0.5],
        r: a
      });
    return out;
  }, []);

  // ---- people: walkers going back and forth along the walks, and people sitting and waiting
  const walks = React.useMemo(
    () =>
      CP.walks.map(pts => {
        const cum = [0];
        for (let i = 1; i < pts.length; i++)
          cum.push(
            cum[i - 1] +
              Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
          );
        return { pts, cum, len: cum[cum.length - 1] };
      }),
    []
  );
  const walkers = React.useMemo(() => {
    const out: (Person & { walk: number; off: number })[] = [];
    for (let i = 0; i < c.walkers; i++) {
      const walk = i % walks.length;
      out.push({
        x: 0,
        z: 0,
        yaw: 0,
        pose: "stand",
        phase: (i * 2.399) % (Math.PI * 2),
        walk,
        off: hash(i, 71) * walks[walk].len * 2
      });
    }
    return out;
  }, [c.walkers, walks]);
  const place = React.useCallback(
    (t: number) => {
      for (const w of walkers) {
        const { pts, cum, len } = walks[w.walk];
        // there and back again
        let s = (w.off + t * WALK) % (len * 2);
        const back = s > len;
        if (back) s = len * 2 - s;
        let k = 1;
        while (k < cum.length - 1 && cum[k] < s) k++;
        const f = (s - cum[k - 1]) / Math.max(cum[k] - cum[k - 1], 1e-6);
        const [x0, y0] = pts[k - 1];
        const [x1, y1] = pts[k];
        w.x = x0 + (x1 - x0) * f;
        w.z = -(y0 + (y1 - y0) * f);
        w.yaw = Math.atan2(y1 - y0, x1 - x0) + (back ? Math.PI : 0);
      }
    },
    [walkers, walks]
  );
  React.useLayoutEffect(() => place(clock.time), [place, clock]);
  useFrame(() => {
    if (clock.tick) place(clock.time);
  });
  const others = React.useMemo(() => {
    const out: Person[] = [...taxis.waiting, ...green.sitters];
    // round the centerpiece, sitting on its rim facing out
    for (let k = 0; k < 9; k++) {
      if (hash(k, 73) < 0.3) continue;
      const a = (k / 9) * Math.PI * 2;
      out.push({
        x: px + Math.cos(a) * (pr + 0.3),
        z: -(py + Math.sin(a) * (pr + 0.3)),
        yaw: a,
        pose: "sit",
        phase: k
      });
    }
    // small groups on the open plaza
    const spots: XY[] = [
      [-92, -240],
      [-62, -240],
      [-70, -290],
      [-48, -318],
      [-36, -368],
      [-100, -231]
    ];
    spots.forEach(([x, y], i) => {
      const n = 2 + Math.floor(hash(i, 79) * 2);
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + i;
        const qx = x + Math.cos(a) * 0.7;
        const qy = y + Math.sin(a) * 0.7;
        out.push({
          x: qx,
          z: -qy,
          yaw: Math.atan2(y - qy, x - qx),
          pose: "stand",
          phase: i + k
        });
      }
    });
    return out.slice(0, c.people);
  }, [taxis, green, px, py, pr, c.people]);
  const rig = React.useMemo<CrowdRig>(() => ({ shown: 1 }), []);
  const colors = { shirts: SHIRTS, skins: SKINS, pants: "#2F3540" };

  if (!c.plaza) return null;
  return (
    <group>
      {paving.map((g, i) => (
        <mesh key={i} geometry={g} material={pmat} receiveShadow />
      ))}

      {/* the centerpiece */}
      <group position={[px, Y, -py]}>
        <mesh position={[0, 0.25, 0]} material={mats.stone} receiveShadow>
          <cylinderGeometry args={[pr, pr, 0.5, 40]} />
        </mesh>
        <mesh position={[0, 0.52, 0]} material={mats.soil}>
          <cylinderGeometry args={[pr - 0.4, pr - 0.4, 0.06, 40]} />
        </mesh>
        <mesh position={[0, 1.1, 0]} material={mats.stone} castShadow>
          <cylinderGeometry args={[0.9, 1.1, 1.2, 12]} />
        </mesh>
        <mesh
          position={[0, 4.3, 0]}
          rotation-y={curbYaw}
          material={mats.bronze}
          castShadow
        >
          <torusGeometry args={[2.4, 0.45, 10, 32]} />
        </mesh>
      </group>

      {/* trees, planters and benches */}
      <Many items={green.pots} geometry={GEO.disc} material={mats.stone} />
      <Many
        items={green.soil}
        geometry={GEO.disc}
        material={mats.soil}
        shadow={false}
      />
      <Many items={green.trunks} geometry={GEO.post} material={mats.trunk} />
      <Many items={green.tops} geometry={GEO.canopy} material={mats.leaf} />
      <Many items={green.benches} geometry={GEO.box} material={mats.wood} />

      {/* the taxi rank */}
      <Many items={taxis.bodies} geometry={GEO.box} material={mats.taxi} />
      <Many items={taxis.cabins} geometry={GEO.box} material={mats.glass} />
      <Many items={taxis.signs} geometry={GEO.box} material={mats.sign} />
      <Many items={taxis.wheels} geometry={GEO.disc} material={mats.dark} />
      <Many items={taxis.post} geometry={GEO.post} material={mats.steel} />

      {/* the bikes */}
      <Many items={bikes.bars} geometry={GEO.box} material={mats.steel} />
      <Many items={bikes.wheels} geometry={GEO.ring} material={mats.dark} />
      <Many items={bikes.frames} geometry={GEO.box} material={mats.paint} />

      {/* the zebra over Vasagatan */}
      <Many
        items={zebra}
        geometry={GEO.box}
        material={mats.zebra}
        shadow={false}
      />

      <Crowd people={walkers} colors={colors} bpm={90} rig={rig} y={Y} />
      <Crowd people={others} colors={colors} bpm={80} rig={rig} y={Y} />
    </group>
  );
};
