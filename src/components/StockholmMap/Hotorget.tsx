import React from "react";
import * as THREE from "three";
import { useControls } from "leva";
import { hash } from "./cityGeometry";
import { Crowd, CrowdRig, Person } from "./people";
import { HOTORGET as HT } from "./hotorget";
import {
  GEO,
  Item,
  Many,
  pavingMaterial,
  SHIRTS,
  SKINS,
  sx,
  XY,
  Y
} from "./squareKit";

/*
 * Hötorget dialed in (data in hotorget.ts): light concrete paving instead of bare grass, the
 * market in three double rows of stalls, each a counter with crates of produce under a tilted
 * canopy in market colors (a few striped), trees along PUB's front, Konserthuset's broad steps
 * and colonnade, and people browsing the stalls (people walking across come from the street
 * crowds). Owns the "Hötorget" Tweak folder.
 */

const PRODUCE = [
  "#E04B3F",
  "#5FB040",
  "#F28C28",
  "#F2C230",
  "#8E44AD",
  "#3FA34D"
];

export const Hotorget = () => {
  const c = useControls(
    "Hötorget",
    {
      market: { value: true, label: "dialed in" },
      concrete: { value: "#D6D4CF", label: "paving" },
      seams: { value: "#C4C1BB", label: "paving bands" },
      canopy1: { value: "#E04B3F", label: "canopy red" },
      canopy2: { value: "#2F6FD6", label: "canopy blue" },
      canopy3: { value: "#F4F4F2", label: "canopy white" },
      canopy4: { value: "#2BA89A", label: "canopy teal" },
      stone: { value: "#AFC0D2", label: "Konserthuset steps" },
      columns: { value: "#C9D5E2", label: "Konserthuset columns" },
      people: { value: 70, min: 0, max: 140, step: 1 }
    },
    { collapsed: true }
  );

  // ---- the paving
  const paving = React.useMemo(
    () =>
      [HT.square, HT.passage].map(ring =>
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
    u.uLight.value.set(c.concrete);
    u.uDark.value.set(c.seams);
    u.uBand.value = 6;
    u.uBandW.value = 0.5;
    u.uTile.value = 2;
    u.uJoint.value = 0.06;
    u.uTurn.value = Math.atan2(HT.across[1], HT.across[0]);
  }, [pmat, c.concrete, c.seams]);

  const mats = React.useMemo(
    () => ({
      wood: new THREE.MeshLambertMaterial({ color: "#B98A5E" }),
      counter: new THREE.MeshLambertMaterial({ color: "#EDE7DA" }),
      produce: new THREE.MeshLambertMaterial({ flatShading: true }),
      canopy: new THREE.MeshLambertMaterial({ flatShading: true }),
      pole: new THREE.MeshLambertMaterial({ color: "#5A5F66" }),
      trunk: new THREE.MeshLambertMaterial({ color: "#7A5A43" }),
      leaf: new THREE.MeshLambertMaterial({ flatShading: true }),
      stone: new THREE.MeshLambertMaterial(),
      column: new THREE.MeshLambertMaterial()
    }),
    []
  );
  React.useEffect(() => {
    mats.stone.color.set(c.stone);
    mats.column.color.set(c.columns);
  }, [mats, c.stone, c.columns]);
  React.useEffect(
    () => () => Object.values(mats).forEach(m => m.dispose()),
    [mats]
  );

  // ---- the stalls: a counter with crates of produce, four poles, a canopy tilted down to the front
  const [ax, ay] = HT.along;
  const [cx, cy] = HT.across;
  // boxes turned so their x runs along the rows and their z across them
  const yaw = Math.atan2(ay, ax);
  const stalls = React.useMemo(() => {
    const canopyColors = [c.canopy1, c.canopy2, c.canopy3, c.canopy4];
    const counters: Item[] = [];
    const crates: Item[] = [];
    const produce: Item[] = [];
    const poles: Item[] = [];
    const canopies: Item[] = [];
    const browsers: Person[] = [];
    let n = 0;
    HT.stalls.forEach(([x, y, face], i) => {
      const at = (a: number, cc: number): XY => [
        x + ax * a + cx * cc * face,
        y + ay * a + cy * cc * face
      ];
      counters.push({ p: sx(at(0, 0.2)), s: [3, 0.95, 1.2], r: yaw });
      // three crates on the counter, each heaped with one kind of produce
      for (const a of [-1, 0, 1]) {
        crates.push({
          p: sx(at(a * 0.95, 0.35), Y + 0.95),
          s: [0.8, 0.22, 0.75],
          r: yaw
        });
        produce.push({
          p: sx(at(a * 0.95, 0.35), Y + 1.17),
          s: [0.72, 0.14, 0.66],
          r: yaw,
          c: PRODUCE[Math.floor(hash(n++, 83) * PRODUCE.length)]
        });
      }
      for (const a of [-1.55, 1.55])
        for (const d of [-0.6, 1.3])
          poles.push({
            p: sx(at(a, d)),
            // the canopy slopes down to the front
            s: [0.05, d < 0 ? 2.35 : 2.8, 0.05]
          });
      // the canopy: one color, or striped in red and white now and then
      const striped = hash(i, 89) < 0.2;
      const color = canopyColors[Math.floor(hash(i, 97) * canopyColors.length)];
      const tilt = -0.2 * face;
      const [mx, my] = at(0, 0.35);
      if (striped)
        for (let k = 0; k < 4; k++) {
          const [px, py] = [
            mx + ax * (k - 1.5) * 0.9,
            my + ay * (k - 1.5) * 0.9
          ];
          canopies.push({
            p: sx([px, py], Y + 2.55),
            s: [0.9, 0.12, 2.5],
            r: yaw,
            t: tilt,
            c: k % 2 ? c.canopy3 : c.canopy1
          });
        }
      else
        canopies.push({
          p: sx([mx, my], Y + 2.55),
          s: [3.6, 0.12, 2.5],
          r: yaw,
          t: tilt,
          c: color
        });
      // a shopper or two in front, looking at the produce
      const shoppers = 1 + Math.floor(hash(i, 101) * 2);
      for (let k = 0; k < shoppers; k++) {
        const [px, py] = at((k - (shoppers - 1) / 2) * 1.2, -1.3);
        browsers.push({
          x: px,
          z: -py,
          yaw: Math.atan2(y - py, x - px),
          pose: "stand",
          phase: (i * 2.399 + k) % (Math.PI * 2)
        });
      }
    });
    return { counters, crates, produce, poles, canopies, browsers };
  }, [ax, ay, cx, cy, yaw, c.canopy1, c.canopy2, c.canopy3, c.canopy4]);

  // ---- the trees along PUB's front
  const trees = React.useMemo(() => {
    const trunks: Item[] = [];
    const tops: Item[] = [];
    HT.trees.forEach((p, i) => {
      trunks.push({ p: sx(p), s: [0.28, 3, 0.28] });
      tops.push({
        p: sx(p, Y + 5.2),
        s: [2.6, 2.4, 2.6],
        c: hash(i, 31) > 0.5 ? "#5FB040" : "#4FA83A"
      });
    });
    return { trunks, tops };
  }, []);

  // ---- Konserthuset: broad steps down to the square and the colonnade on them
  const konserthus = React.useMemo(() => {
    const [[x0, y0], [x1, y1]] = HT.front;
    const len = Math.hypot(x1 - x0, y1 - y0);
    // out of the front, toward the square
    const out: XY = [-cx, -cy];
    const mid: XY = [(x0 + x1) / 2, (y0 + y1) / 2];
    const off = (d: number, a = 0): XY => [
      mid[0] + out[0] * d + ax * a,
      mid[1] + out[1] * d + ay * a
    ];
    const steps: Item[] = [
      [6, 0.4],
      [4.2, 0.8],
      [2.6, 1.2]
    ].map(([depth, h]) => ({
      p: sx(off(depth / 2)),
      s: [len + 2, h, depth],
      r: yaw
    }));
    const columns: Item[] = [];
    for (let k = 0; k < 10; k++)
      columns.push({
        p: sx(off(1.4, (k / 9 - 0.5) * (len - 4)), Y + 1.2),
        s: [0.62, 13, 0.62]
      });
    const beam: Item[] = [
      { p: sx(off(1.3), Y + 14.2), s: [len, 1.6, 2.8], r: yaw }
    ];
    return { steps, columns, beam };
  }, [ax, ay, cx, cy, yaw]);

  const people = React.useMemo(() => {
    const out = [...stalls.browsers];
    // and people in the aisles and in front of the steps
    const spots: XY[] = [
      [126, 230],
      [133, 212],
      [140, 197],
      [108, 232],
      [97, 222],
      [148, 185],
      [176, 160],
      [188, 128]
    ];
    spots.forEach(([x, y], i) => {
      const n = 2 + Math.floor(hash(i, 103) * 2);
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + i;
        const px = x + Math.cos(a) * 0.7;
        const py = y + Math.sin(a) * 0.7;
        out.push({
          x: px,
          z: -py,
          yaw: Math.atan2(y - py, x - px),
          pose: "stand",
          phase: (i + k * 1.7) % (Math.PI * 2)
        });
      }
    });
    return out;
  }, [stalls]);
  const shown = React.useMemo(
    () => people.slice(0, c.people),
    [people, c.people]
  );
  const rig = React.useMemo<CrowdRig>(() => ({ shown: 1 }), []);

  if (!c.market) return null;
  return (
    <group>
      {paving.map((g, i) => (
        <mesh key={i} geometry={g} material={pmat} receiveShadow />
      ))}

      {/* the market */}
      <Many
        items={stalls.counters}
        geometry={GEO.box}
        material={mats.counter}
      />
      <Many items={stalls.crates} geometry={GEO.box} material={mats.wood} />
      <Many
        items={stalls.produce}
        geometry={GEO.box}
        material={mats.produce}
        shadow={false}
      />
      <Many items={stalls.poles} geometry={GEO.post} material={mats.pole} />
      <Many items={stalls.canopies} geometry={GEO.box} material={mats.canopy} />

      {/* the trees */}
      <Many items={trees.trunks} geometry={GEO.post} material={mats.trunk} />
      <Many items={trees.tops} geometry={GEO.canopy} material={mats.leaf} />

      {/* Konserthuset's steps and colonnade */}
      <Many items={konserthus.steps} geometry={GEO.box} material={mats.stone} />
      <Many
        items={konserthus.columns}
        geometry={GEO.disc}
        material={mats.column}
      />
      <Many items={konserthus.beam} geometry={GEO.box} material={mats.stone} />

      <Crowd
        people={shown}
        colors={{ shirts: SHIRTS, skins: SKINS, pants: "#2F3540" }}
        bpm={80}
        rig={rig}
        y={Y}
      />
    </group>
  );
};
