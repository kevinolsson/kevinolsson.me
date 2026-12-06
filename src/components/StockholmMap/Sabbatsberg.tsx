import React from "react";
import * as THREE from "three";
import { useControls } from "leva";
import { hash } from "./cityGeometry";
import { Crowd, CrowdRig, Person } from "./people";
import { SABBATSBERG as SB } from "./sabbatsberg";
import { GEO, Item, Many, rad, SHIRTS, SKINS, sx, XY } from "./squareKit";

/*
 * The blocks north of Handelsbanken dialed in (data in sabbatsberg.ts): Adolf Fredriks
 * musikklasser's schoolyard paved grey with a court painted on it and kids playing, the hospital's
 * two parking lots in light grey with white bays and parked cars, and two blue padel courts with
 * glass walls in the yard behind Gasverket, a game on each. The yards lie under the sidewalks
 * (which draw at 0.8) and over the grass (0.6). Owns the "Sabbatsberg" Tweak folder.
 */

const YARD_Y = 0.7;
const LINE_Y = YARD_Y + 0.03;
const CARS = ["#E8E6E1", "#2F3540", "#B8BEC6", "#3A6EA5", "#B3402F", "#5D6B57"];

const shape = (ring: XY[], y: number) =>
  new THREE.ShapeGeometry(
    new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, z)))
  )
    .rotateX(-Math.PI / 2)
    .translate(0, y, 0);

// The lines of a rectangle (center, turn, width across, length along), each a thin box.
const outline = (
  [x, y]: XY,
  turn: number,
  w: number,
  l: number,
  t = 0.12,
  h = LINE_Y
): Item[] => {
  const a = rad(turn);
  const along: XY = [Math.cos(a), Math.sin(a)];
  const across: XY = [-along[1], along[0]];
  const at = (s: number, d: number): XY => [
    x + along[0] * s + across[0] * d,
    y + along[1] * s + across[1] * d
  ];
  return [
    { p: sx(at(l / 2, 0), h), s: [t, 0.02, w], r: a },
    { p: sx(at(-l / 2, 0), h), s: [t, 0.02, w], r: a },
    { p: sx(at(0, w / 2), h), s: [l, 0.02, t], r: a },
    { p: sx(at(0, -w / 2), h), s: [l, 0.02, t], r: a }
  ];
};

export const Sabbatsberg = () => {
  const c = useControls(
    "Sabbatsberg",
    {
      yards: { value: true, label: "dialed in" },
      schoolyard: { value: "#CFCCC6", label: "schoolyard" },
      lots: { value: "#C2C0BB", label: "parking lots" },
      padel: { value: "#2F6FD6", label: "padel courts" },
      people: { value: true, label: "kids and players" }
    },
    { collapsed: true }
  );

  const geo = React.useMemo(
    () => ({
      schoolyard: shape(SB.schoolyard, YARD_Y),
      lots: SB.lots.map(l => shape(l.ring, YARD_Y)),
      pad: shape(SB.padel.pad, YARD_Y)
    }),
    []
  );
  React.useEffect(
    () => () => {
      geo.schoolyard.dispose();
      geo.lots.forEach(g => g.dispose());
      geo.pad.dispose();
    },
    [geo]
  );
  const mats = React.useMemo(
    () => ({
      schoolyard: new THREE.MeshLambertMaterial(),
      lot: new THREE.MeshLambertMaterial(),
      line: new THREE.MeshLambertMaterial({ color: "#FFFFFF" }),
      court: new THREE.MeshLambertMaterial(),
      glass: new THREE.MeshLambertMaterial({
        color: "#CFE6F2",
        transparent: true,
        opacity: 0.45
      }),
      frame: new THREE.MeshLambertMaterial({ color: "#2F3237" }),
      net: new THREE.MeshLambertMaterial({ color: "#1E2125" }),
      car: new THREE.MeshLambertMaterial(),
      cabin: new THREE.MeshLambertMaterial({ color: "#3A4A5C" })
    }),
    []
  );
  React.useEffect(() => {
    mats.schoolyard.color.set(c.schoolyard);
    mats.lot.color.set(c.lots);
    mats.court.color.set(c.padel);
  }, [mats, c.schoolyard, c.lots, c.padel]);
  React.useEffect(
    () => () => Object.values(mats).forEach(m => m.dispose()),
    [mats]
  );

  // ---- the schoolyard's court: its outline, a center line and circle, a goal area at each end
  const court = React.useMemo(() => {
    const { at, turn, w, l } = SB.court;
    const a = rad(turn);
    const along: XY = [Math.cos(a), Math.sin(a)];
    const lines = outline(at, turn, w, l);
    lines.push({ p: sx(at, LINE_Y), s: [0.12, 0.02, w], r: a });
    for (const s of [-1, 1]) {
      const end: XY = [
        at[0] + along[0] * s * (l / 2 - 3),
        at[1] + along[1] * s * (l / 2 - 3)
      ];
      lines.push(...outline(end, turn, 8, 6));
    }
    // kids running about it
    const kids: Person[] = [];
    for (let k = 0; k < 12; k++) {
      const s = (hash(k, 3) - 0.5) * (l - 4);
      const d = (hash(k, 5) - 0.5) * (w - 3);
      const x = at[0] + along[0] * s - along[1] * d;
      const y = at[1] + along[1] * s + along[0] * d;
      kids.push({
        x,
        z: -y,
        yaw: hash(k, 7) * Math.PI * 2,
        pose: k % 3 ? "play" : "stand",
        phase: k * 1.7,
        reach: 1.5
      });
    }
    return { lines, kids };
  }, []);

  // ---- the parking lots: a white line between bays, a car in most of them
  const lots = React.useMemo(() => {
    const lines: Item[] = [];
    const bodies: Item[] = [];
    const cabins: Item[] = [];
    let n = 0;
    for (const lot of SB.lots) {
      const a = rad(lot.dir);
      const along: XY = [Math.cos(a), Math.sin(a)];
      for (const [x, y] of lot.stalls)
        lines.push({
          p: sx([x - along[0] * 1.25, y - along[1] * 1.25], LINE_Y),
          s: [0.1, 0.02, 4.8],
          r: a
        });
      for (const [x, y] of lot.cars) {
        // parked nose in, across the row
        const turn = a + Math.PI / 2;
        bodies.push({
          p: sx([x, y], YARD_Y),
          s: [4.2, 0.75, 1.8],
          r: turn,
          c: CARS[Math.floor(hash(n++, 13) * CARS.length)]
        });
        cabins.push({
          p: sx([x, y], YARD_Y + 0.75),
          s: [2.2, 0.6, 1.6],
          r: turn
        });
      }
    }
    return { lines, bodies, cabins };
  }, []);

  // ---- the padel courts: blue floor, white lines, a net, glass walls at the ends and part way
  // down the sides, dark frames; four players on each
  const padel = React.useMemo(() => {
    const { courts, turn } = SB.padel;
    const a = rad(turn);
    const along: XY = [Math.cos(a), Math.sin(a)];
    const across: XY = [-along[1], along[0]];
    const floors: Item[] = [];
    const lines: Item[] = [];
    const nets: Item[] = [];
    const glass: Item[] = [];
    const posts: Item[] = [];
    const players: Person[] = [];
    courts.forEach(([x, y], ci) => {
      const at = (s: number, d: number): XY => [
        x + along[0] * s + across[0] * d,
        y + along[1] * s + across[1] * d
      ];
      floors.push({ p: sx([x, y], YARD_Y), s: [20, 0.06, 10], r: a });
      lines.push(...outline([x, y], turn, 10, 20, 0.1, LINE_Y + 0.04));
      // the service lines and the center line between them
      for (const s of [-6.95, 6.95])
        lines.push({
          p: sx(at(s, 0), LINE_Y + 0.04),
          s: [0.1, 0.02, 10],
          r: a
        });
      lines.push({ p: sx([x, y], LINE_Y + 0.04), s: [13.9, 0.02, 0.1], r: a });
      nets.push({ p: sx([x, y], YARD_Y), s: [0.06, 0.9, 10], r: a });
      // glass: the back walls and 4 m down each side from them
      for (const s of [-1, 1]) {
        glass.push({ p: sx(at(s * 10, 0), YARD_Y), s: [0.08, 3, 10], r: a });
        for (const d of [-1, 1])
          glass.push({
            p: sx(at(s * 8, d * 5), YARD_Y),
            s: [4, 3, 0.08],
            r: a
          });
        for (const d of [-1, 1])
          posts.push({ p: sx(at(s * 10, d * 5), YARD_Y), s: [0.1, 3.4, 0.1] });
      }
      // two a side, stepping side to side, facing the net
      for (const s of [-1, 1])
        for (const d of [-2.5, 2.5]) {
          const [px, py] = at(s * 6, d);
          players.push({
            x: px,
            z: -py,
            yaw: s > 0 ? a + Math.PI : a,
            pose: "play",
            phase: ci * 2 + s + d,
            reach: 1.2
          });
        }
    });
    return { floors, lines, nets, glass, posts, players };
  }, []);

  const rig = React.useMemo<CrowdRig>(() => ({ shown: 1 }), []);
  const colors = { shirts: SHIRTS, skins: SKINS, pants: "#2F3540" };

  if (!c.yards) return null;
  return (
    <group>
      <mesh
        geometry={geo.schoolyard}
        material={mats.schoolyard}
        receiveShadow
      />
      {geo.lots.map((g, i) => (
        <mesh key={i} geometry={g} material={mats.lot} receiveShadow />
      ))}
      <mesh geometry={geo.pad} material={mats.schoolyard} receiveShadow />

      {/* the schoolyard's court */}
      <Many
        items={court.lines}
        geometry={GEO.box}
        material={mats.line}
        shadow={false}
      />

      {/* the parking lots */}
      <Many
        items={lots.lines}
        geometry={GEO.box}
        material={mats.line}
        shadow={false}
      />
      <Many items={lots.bodies} geometry={GEO.box} material={mats.car} />
      <Many items={lots.cabins} geometry={GEO.box} material={mats.cabin} />

      {/* the padel courts */}
      <Many
        items={padel.floors}
        geometry={GEO.box}
        material={mats.court}
        shadow={false}
      />
      <Many
        items={padel.lines}
        geometry={GEO.box}
        material={mats.line}
        shadow={false}
      />
      <Many items={padel.nets} geometry={GEO.box} material={mats.net} />
      <Many
        items={padel.glass}
        geometry={GEO.box}
        material={mats.glass}
        shadow={false}
      />
      <Many items={padel.posts} geometry={GEO.post} material={mats.frame} />

      {c.people && (
        <group>
          <Crowd
            people={court.kids}
            colors={colors}
            bpm={100}
            rig={rig}
            y={YARD_Y}
          />
          <Crowd
            people={padel.players}
            colors={colors}
            bpm={100}
            rig={rig}
            y={YARD_Y}
          />
        </group>
      )}
    </group>
  );
};
