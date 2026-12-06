import React from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { folder, useControls } from "leva";
import wordmarkSvg from "./assets/handelsbanken-wordmark.svg?raw";
import { CityBuilding, Hero, normalizePolygon } from "./cityGeometry";
import { Look } from "./CameraRig";
import { anims, spring } from "./heroShared";
import { inRing, ringArea, XZ } from "./construction";
import { svgLetters, svgPathData } from "./heroLetters";
import { BankCard, CARD_ASPECT, CardColors } from "./bankCard";
import { Crowd, CrowdRig, Person } from "./people";
import { Party, PartyRig, XYZ } from "./party";

/*
 * Handelsbanken, exaggerated (from Kevin's sketch): the block still rises and turns brand blue
 * (the shared hero build), and on top of that the wordmark pops out in white along the top floor
 * of the long facade on the camera's left, a giant Bankkort swings up on the roof leaning toward
 * the camera, and the rest of the roof becomes a terrace: coffee tables under parasols, a green
 * ping pong table with a rally going, people, and a few balloons. Owns the "Handelsbanken" Tweak
 * folder (its build time also drives the shared build).
 */

const HB_BLUE = "#005FA5";

// Steps along the build progress p (the shared build: floors to 0.3, blue fills 0.3 to 0.7).
const WORD_FROM = 0.66;
const WORD_TO = 0.82;
const CARD_AT = 0.74;
const TERRACE_AT = 0.8;
const CROWD_FROM = 0.84;
const CROWD_TO = 0.98;
const BALLOONS_AT = 0.9;
// spring slots
const CARD = 0;
const TERRACE = 1;
const BALLOONS = 2;
const LETTERS = 3;

const PONG_LEN = 4.4; // table, exaggerated about 1.6 times like the people
const PONG_W = 2.45;
const PONG_Y = 1.2;

export const useHandelsbankenControls = () =>
  useControls("Handelsbanken", {
    buildTime: {
      value: 3,
      min: 0.5,
      max: 15,
      step: 0.1,
      label: "build (s)"
    },
    Wordmark: folder(
      {
        wordmark: true,
        wordColor: { value: "#FFFFFF", label: "color" },
        wordHeight: {
          value: 7,
          min: 2,
          max: 20,
          step: 0.5,
          label: "height (m)"
        },
        wordDepth: {
          value: 1.2,
          min: 0.2,
          max: 4,
          step: 0.1,
          label: "raised (m)"
        },
        wordGlow: { value: 0.2, min: 0, max: 1, step: 0.01, label: "glow" },
        wordTop: {
          value: 1,
          min: 0,
          max: 15,
          step: 0.5,
          label: "below roof (m)"
        }
      },
      { collapsed: true }
    ),
    Card: folder(
      {
        card: true,
        cardWidth: {
          value: 24,
          min: 6,
          max: 50,
          step: 0.5,
          label: "width (m)"
        },
        cardTilt: {
          value: 35,
          min: 0,
          max: 80,
          step: 1,
          label: "leans back (°)"
        },
        cardTop: { value: "#22B7EA", label: "top" },
        cardBottom: { value: "#0A8AD2", label: "bottom" },
        cardEdge: { value: "#0B6FB4", label: "edge" }
      },
      { collapsed: true }
    ),
    Roof: folder(
      {
        tables: { value: 8, min: 0, max: 16, step: 1, label: "coffee tables" },
        pingpong: { value: true, label: "ping pong" },
        pongColor: { value: "#1E8C4E", label: "ping pong table" },
        people: { value: 60, min: 0, max: 120, step: 1 },
        deckWood: { value: "#B98A5E", label: "decking" },
        parasol: { value: HB_BLUE, label: "parasols" },
        balloons: true
      },
      { collapsed: true }
    )
  });
export type HandelsbankenConfig = ReturnType<typeof useHandelsbankenControls>;

const WORDMARK = svgLetters(wordmarkSvg);
const WORDMARK_PATH = svgPathData(wordmarkSvg);

// local (camera-aligned) to scene, around a point
const place = (
  ox: number,
  oz: number,
  yaw: number,
  lx: number,
  lz: number
): XZ => [
  ox + lx * Math.cos(yaw) + lz * Math.sin(yaw),
  oz - lx * Math.sin(yaw) + lz * Math.cos(yaw)
];

interface Layout {
  facade: { x: number; z: number; yaw: number; len: number } | null;
  card: { x: number; z: number } | null;
  pong: { x: number; z: number } | null;
  tables: { x: number; z: number; parasol: boolean }[];
  // little standing groups chatting
  groups: { x: number; z: number }[];
  // one wood deck under it all (camera-aligned), when it fits on the roof
  deck: { x: number; z: number; w: number; d: number } | null;
}

/*
 * Where everything goes. The wordmark: the longest wall facing the camera and to its left. The
 * card: as far right (and a little back) on the roof as its footprint fits. The ping pong table:
 * left on the roof, clear of the card. The coffee tables: round the ping pong, spread out.
 */
const layout = (
  b: CityBuilding,
  az: number,
  cardW: number,
  cardD: number,
  tables: number
): Layout => {
  const cam: XZ = [Math.sin(az), Math.cos(az)];
  const right: XZ = [Math.cos(az), -Math.sin(az)];
  const dot = (a: XZ, v: XZ) => a[0] * v[0] + a[1] * v[1];

  const ring = normalizePolygon(b.r).outer.map(p => [p.x, -p.y] as XZ);
  const sign = Math.sign(ringArea(ring)) || 1;
  let facade: Layout["facade"] = null;
  let best = 0;
  for (let i = 0; i < ring.length; i++) {
    const [ax, az0] = ring[i];
    const [bx, bz] = ring[(i + 1) % ring.length];
    const len = Math.hypot(bx - ax, bz - az0);
    if (len < 1) continue;
    const n: XZ = [(sign * (bz - az0)) / len, (-sign * (bx - ax)) / len];
    if (dot(n, cam) < 0.2 || dot(n, right) > -0.1 || len <= best) continue;
    best = len;
    facade = {
      x: (ax + bx) / 2 + n[0] * 0.05,
      z: (az0 + bz) / 2 + n[1] * 0.05,
      yaw: Math.atan2(n[0], n[1]),
      len
    };
  }

  const roof = normalizePolygon(b.ri?.length ? b.ri[0] : b.r);
  const outer = roof.outer.map(p => [p.x, -p.y] as XZ);
  const holes = roof.holes.map(h => h.map(p => [p.x, -p.y] as XZ));
  const onRoof = (x: number, z: number) =>
    inRing(x, z, outer) && !holes.some(h => inRing(x, z, h));
  // a camera-aligned rectangle (half sizes) fully on the roof
  const fits = (x: number, z: number, hx: number, z0: number, z1: number) => {
    for (const u of [-hx, 0, hx])
      for (const v of [z0, (z0 + z1) / 2, z1]) {
        const [px, pz] = place(x, z, az, u, v);
        if (!onRoof(px, pz)) return false;
      }
    return true;
  };
  let x0 = Infinity;
  let x1 = -Infinity;
  let z0 = Infinity;
  let z1 = -Infinity;
  for (const [x, z] of outer) {
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    z0 = Math.min(z0, z);
    z1 = Math.max(z1, z);
  }
  const mid: XZ = [(x0 + x1) / 2, (z0 + z1) / 2];
  const grid: XZ[] = [];
  for (let x = x0; x <= x1; x += 1.5)
    for (let z = z0; z <= z1; z += 1.5) grid.push([x, z]);
  const rel = (p: XZ): XZ => [p[0] - mid[0], p[1] - mid[1]];

  // the card stands on its bottom edge and leans back (away from the camera)
  let card: Layout["card"] = null;
  let cardScore = -Infinity;
  for (const p of grid) {
    if (!fits(p[0], p[1], cardW / 2 + 1, -cardD - 1, 1)) continue;
    const s = dot(rel(p), right) - 0.35 * dot(rel(p), cam);
    if (s > cardScore) {
      cardScore = s;
      card = { x: p[0], z: p[1] };
    }
  }
  // clear of the card, in the card's camera-aligned frame
  const nearCard = (p: XZ, m: number) => {
    if (!card) return false;
    const dx = p[0] - card.x;
    const dz = p[1] - card.z;
    const lx = dx * Math.cos(az) - dz * Math.sin(az);
    const lz = dx * Math.sin(az) + dz * Math.cos(az);
    return Math.abs(lx) < cardW / 2 + m && lz > -cardD - m && lz < m;
  };

  // the terrace gathers a little left of the roof's middle, toward the front
  let u0 = Infinity;
  let u1 = -Infinity;
  let v0 = Infinity;
  let v1 = -Infinity;
  for (const q of outer) {
    u0 = Math.min(u0, dot(rel(q), right));
    u1 = Math.max(u1, dot(rel(q), right));
    v0 = Math.min(v0, dot(rel(q), cam));
    v1 = Math.max(v1, dot(rel(q), cam));
  }
  const tu = u0 + (u1 - u0) * 0.35;
  const tv = v0 + (v1 - v0) * 0.55;
  const target: XZ = [
    mid[0] + right[0] * tu + cam[0] * tv,
    mid[1] + right[1] * tu + cam[1] * tv
  ];
  const near = (a: XZ, b: XZ) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  let pong: Layout["pong"] = null;
  let pongBest = Infinity;
  for (const p of grid) {
    if (nearCard(p, 9) || !fits(p[0], p[1], 6, -4.5, 4.5)) continue;
    const d = near(p, target);
    if (d < pongBest) {
      pongBest = d;
      pong = { x: p[0], z: p[1] };
    }
  }
  const hub: XZ = pong ? [pong.x, pong.z] : target;
  const free = grid
    .filter(p => !nearCard(p, 6) && fits(p[0], p[1], 3.2, -3.2, 3.2))
    .filter(p => !pong || near(p, [pong.x, pong.z]) > 9.5)
    .sort((a, b) => near(a, hub) - near(b, hub));
  const out: Layout["tables"] = [];
  for (const p of free) {
    if (out.length >= tables) break;
    if (out.some(t => near([t.x, t.z], p) < 7.5)) continue;
    out.push({ x: p[0], z: p[1], parasol: out.length % 2 === 0 });
  }
  const groups: Layout["groups"] = [];
  for (const p of free) {
    if (groups.length >= Math.ceil(tables / 2)) break;
    if (out.some(t => near([t.x, t.z], p) < 5.5)) continue;
    if (groups.some(g => near([g.x, g.z], p) < 6)) continue;
    groups.push({ x: p[0], z: p[1] });
  }
  // one deck under the lot, if its rectangle sits on the roof clear of the card
  let deck: Layout["deck"] = null;
  const items: XZ[] = [
    ...(pong ? [[pong.x, pong.z] as XZ] : []),
    ...out.map(t => [t.x, t.z] as XZ),
    ...groups.map(g => [g.x, g.z] as XZ)
  ];
  if (items.length) {
    let a0 = Infinity;
    let a1 = -Infinity;
    let b0 = Infinity;
    let b1 = -Infinity;
    for (const q of items) {
      const lx = dot([q[0] - hub[0], q[1] - hub[1]], right);
      const lz = dot([q[0] - hub[0], q[1] - hub[1]], cam);
      a0 = Math.min(
        a0,
        lx - (pong && q[0] === pong.x && q[1] === pong.z ? 6 : 3.5)
      );
      a1 = Math.max(
        a1,
        lx + (pong && q[0] === pong.x && q[1] === pong.z ? 6 : 3.5)
      );
      b0 = Math.min(b0, lz - 4.5);
      b1 = Math.max(b1, lz + 4.5);
    }
    const [dx, dz] = place(hub[0], hub[1], az, (a0 + a1) / 2, (b0 + b1) / 2);
    let ok = true;
    for (let u = a0; ok && u <= a1 + 1e-6; u += 2.5)
      for (let v = b0; ok && v <= b1 + 1e-6; v += 2.5) {
        const q = place(hub[0], hub[1], az, u, v);
        if (!onRoof(q[0], q[1]) || nearCard(q, 1)) ok = false;
      }
    if (ok) deck = { x: dx, z: dz, w: a1 - a0, d: b1 - b0 };
  }
  return { facade, card, pong, tables: out, groups, deck };
};

const CHAIRS: XZ[] = [
  [1.35, 0],
  [-1.35, 0],
  [0, 1.35],
  [0, -1.35]
];

export const HandelsbankenExtras = ({
  hero,
  building,
  look,
  c
}: {
  hero: Hero;
  building: CityBuilding;
  look: Look;
  c: HandelsbankenConfig;
}) => {
  const az = THREE.MathUtils.degToRad(look.azimuth);
  const tilt = THREE.MathUtils.degToRad(c.cardTilt);
  const cardH = c.cardWidth * CARD_ASPECT;
  const cardD = cardH * Math.sin(tilt) + 1;
  const L = React.useMemo(
    () => layout(building, az, c.cardWidth, cardD, c.tables),
    [building, az, c.cardWidth, cardD, c.tables]
  );

  // the wordmark: sized to the top floor, never wider than the wall
  const wordScale = L.facade
    ? Math.min(c.wordHeight, (L.facade.len * 0.9) / WORDMARK.width)
    : 0;
  React.useEffect(
    () => () => WORDMARK.letters.forEach(l => l.geometry.dispose()),
    []
  );

  // the people: players first, then the tables, then a few watching the game
  const people = React.useMemo(() => {
    const out: Person[] = [];
    let k = 0;
    const add = (
      ox: number,
      oz: number,
      lx: number,
      lz: number,
      lookAt: XZ,
      pose: Person["pose"],
      reach?: number
    ) => {
      const [x, z] = place(ox, oz, az, lx, lz);
      const [tx, tz] = place(ox, oz, az, lookAt[0], lookAt[1]);
      out.push({
        x,
        z,
        yaw: Math.atan2(-(tz - z), tx - x),
        pose,
        phase: (k++ * 2.399) % (Math.PI * 2),
        reach
      });
    };
    if (L.pong && c.pingpong) {
      const { x, z } = L.pong;
      add(x, z, -PONG_LEN / 2 - 1.1, 0, [0, 0], "play", 0.8);
      add(x, z, PONG_LEN / 2 + 1.1, 0, [0, 0], "play", 0.8);
    }
    L.tables.forEach((t, i) => {
      const seats = 2 + (i % 3);
      for (let s = 0; s < seats && s < CHAIRS.length; s++)
        add(t.x, t.z, CHAIRS[s][0], CHAIRS[s][1], [0, 0], "sit");
    });
    if (L.pong && c.pingpong) {
      const { x, z } = L.pong;
      for (const [lx, lz] of [
        [-1.2, 3.6],
        [1.4, 3.8],
        [0.2, -3.7],
        [-2.6, -3.4]
      ])
        add(x, z, lx, lz, [0, 0], "stand");
    }
    // a few standing by the tables with a coffee, and little groups chatting
    L.tables.forEach((t, i) => {
      if (i % 2) add(t.x, t.z, 2.4, 1.6, [0, 0], "stand");
    });
    L.groups.forEach((g, i) => {
      const n = 3 + (i % 2);
      for (let j = 0; j < n; j++) {
        const a = (j / n) * Math.PI * 2 + i;
        add(g.x, g.z, Math.cos(a) * 1.1, Math.sin(a) * 1.1, [0, 0], "stand");
      }
    });
    return out.slice(0, c.people);
  }, [L, az, c.pingpong, c.people]);
  const crowdRig = React.useMemo<CrowdRig>(() => ({ shown: 0 }), []);
  const partyRig = React.useMemo<PartyRig>(() => ({ k: 0 }), []);
  const balloons = React.useMemo(() => {
    const anchors: XYZ[] = [];
    if (L.pong) {
      for (const [lx, lz] of [
        [-4.6, 3],
        [4.6, -3]
      ]) {
        const [x, z] = place(L.pong.x, L.pong.z, az, lx, lz);
        anchors.push([x, 0.3, z]);
      }
    }
    L.tables
      .filter(t => !t.parasol)
      .forEach(t => {
        const [x, z] = place(t.x, t.z, az, 0, 0);
        anchors.push([x, 1.1, z]);
      });
    return anchors;
  }, [L, az]);

  const cardColors = React.useMemo<CardColors>(
    () => ({
      top: c.cardTop,
      bottom: c.cardBottom,
      edge: c.cardEdge,
      stripe: ["#00305C", "#0A4C86", HB_BLUE, "#1A86CF", "#0B6FB4"]
    }),
    [c.cardTop, c.cardBottom, c.cardEdge]
  );

  const roofRef = React.useRef<THREE.Group>(null);
  const wordRef = React.useRef<THREE.Group>(null);
  const letterRefs = React.useRef<(THREE.Mesh | null)[]>([]);
  const cardRef = React.useRef<THREE.Group>(null);
  const cardTiltRef = React.useRef<THREE.Group>(null);
  const terraceRef = React.useRef<THREE.Group>(null);
  const ballRef = React.useRef<THREE.Mesh>(null);

  const st = React.useMemo(
    () => ({
      x: new Float32Array(LETTERS + WORDMARK.letters.length),
      v: new Float32Array(LETTERS + WORDMARK.letters.length),
      t: 0
    }),
    []
  );
  useFrame((_, delta) => {
    const a = anims.get(hero);
    if (!a) return;
    const dt = Math.min(delta, 0.1);
    st.t += dt;
    const p = a.p;
    const w = Math.PI * 2 * 2.5;
    const zeta = 0.52;
    const pop = (slot: number, on: boolean) => {
      spring(st.x, st.v, slot, on ? 1 : 0, dt, w, zeta);
      return Math.max(st.x[slot], 0);
    };
    // everything rides on the roof as it rises
    if (roofRef.current) roofRef.current.position.y = a.top;
    if (wordRef.current) wordRef.current.position.y = a.top;

    const n = WORDMARK.letters.length;
    for (let i = 0; i < n; i++) {
      const at = WORD_FROM + ((WORD_TO - WORD_FROM) * i) / Math.max(n - 1, 1);
      const k = pop(LETTERS + i, c.wordmark && p >= at);
      const m = letterRefs.current[i];
      if (!m) continue;
      m.visible = k > 0.001;
      m.scale.set(
        wordScale * k,
        wordScale * k,
        c.wordDepth * Math.max(k, 0.001)
      );
    }

    // the card swings up from lying on the roof to leaning back, with a bounce
    const ck = pop(CARD, c.card && p >= CARD_AT);
    if (cardRef.current) {
      cardRef.current.visible = ck > 0.001;
      cardRef.current.scale.setScalar(Math.max(Math.min(1, ck * 2.5), 0.001));
    }
    if (cardTiltRef.current)
      cardTiltRef.current.rotation.x = -(
        tilt +
        (1 - ck) * (Math.PI / 2 - tilt)
      );

    const tk = pop(TERRACE, p >= TERRACE_AT);
    if (terraceRef.current) {
      terraceRef.current.visible = tk > 0.001;
      terraceRef.current.scale.setScalar(Math.max(tk, 0.001));
    }
    crowdRig.shown = THREE.MathUtils.clamp(
      (p - CROWD_FROM) / (CROWD_TO - CROWD_FROM),
      0,
      1
    );
    partyRig.k = pop(BALLOONS, c.balloons && p >= BALLOONS_AT);

    // the rally: the ball goes end to end, bouncing once on each side
    const ball = ballRef.current;
    if (ball && L.pong) {
      ball.visible = crowdRig.shown > 0;
      const period = 1.1;
      const u = (st.t % (2 * period)) / period; // 0..2
      const dir = u < 1 ? 1 : -1;
      const f = u < 1 ? u : u - 1;
      const half = PONG_LEN / 2 + 0.6;
      const bx = dir * (-half + 2 * half * f);
      // two arcs: over the net, then bounce to the far bat
      const arc =
        f < 0.55
          ? Math.sin((f / 0.55) * Math.PI) * 1.1
          : Math.sin(((f - 0.55) / 0.45) * Math.PI) * 0.7;
      ball.position.set(bx, PONG_Y + 0.15 + arc, (f - 0.5) * 0.6 * dir);
    }
  });

  const tables = L.tables;
  return (
    <group>
      {/* the wordmark along the top floor */}
      {L.facade && (
        <group ref={wordRef}>
          <group
            position={[L.facade.x, -c.wordTop - wordScale / 2, L.facade.z]}
            rotation-y={L.facade.yaw}
          >
            {WORDMARK.letters.map((l, i) => (
              <mesh
                key={i}
                ref={m => {
                  letterRefs.current[i] = m;
                }}
                geometry={l.geometry}
                position={[l.x * wordScale, l.y * wordScale, 0]}
                visible={false}
                castShadow
              >
                <meshLambertMaterial
                  color={c.wordColor}
                  emissive={c.wordColor}
                  emissiveIntensity={c.wordGlow}
                />
              </mesh>
            ))}
          </group>
        </group>
      )}

      <group ref={roofRef}>
        {/* the giant card, in a slot on the roof, leaning back on two legs */}
        {L.card && (
          <group
            ref={cardRef}
            position={[L.card.x, 0, L.card.z]}
            rotation-y={az}
            visible={false}
          >
            <mesh position={[0, 0.7, -0.9]} castShadow>
              <boxGeometry args={[c.cardWidth + 1.6, 1.4, 2.4]} />
              <meshLambertMaterial color="#0B2E52" />
            </mesh>
            {[-0.3, 0.3].map(s => {
              const h = cardH * 0.5 * Math.cos(tilt);
              const back = cardH * 0.5 * Math.sin(tilt) + 0.9;
              return (
                <mesh
                  key={s}
                  position={[s * c.cardWidth, h / 2, -back]}
                  castShadow
                >
                  <boxGeometry args={[0.6, h, 0.6]} />
                  <meshLambertMaterial color="#D8DBDE" />
                </mesh>
              );
            })}
            <group ref={cardTiltRef} position={[0, 0.6, 0]}>
              <BankCard
                width={c.cardWidth}
                thickness={0.8}
                wordmark={WORDMARK_PATH}
                colors={cardColors}
              />
            </group>
          </group>
        )}

        <group ref={terraceRef} visible={false}>
          {L.deck && (
            <mesh
              position={[L.deck.x, 0.1, L.deck.z]}
              rotation-y={az}
              receiveShadow
            >
              <boxGeometry args={[L.deck.w, 0.2, L.deck.d]} />
              <meshLambertMaterial color={c.deckWood} />
            </mesh>
          )}
          {/* coffee tables on deck tiles, some under parasols */}
          {tables.map((t, i) => (
            <group key={i} position={[t.x, 0, t.z]} rotation-y={az}>
              {!L.deck && (
                <mesh position={[0, 0.1, 0]} receiveShadow>
                  <boxGeometry args={[5.4, 0.2, 5.4]} />
                  <meshLambertMaterial color={c.deckWood} />
                </mesh>
              )}
              <mesh position={[0, 1.05, 0]} castShadow>
                <cylinderGeometry args={[0.8, 0.8, 0.1, 16]} />
                <meshLambertMaterial color="#F4F3EF" />
              </mesh>
              <mesh position={[0, 0.6, 0]}>
                <cylinderGeometry args={[0.08, 0.12, 0.9, 6]} />
                <meshLambertMaterial color="#2B2D31" />
              </mesh>
              {CHAIRS.map(([x, z], j) => (
                <group
                  key={j}
                  position={[x, 0, z]}
                  rotation-y={Math.atan2(-z, x) + Math.PI}
                >
                  <mesh position={[0, 0.6, 0]} castShadow>
                    <boxGeometry args={[0.6, 0.12, 0.6]} />
                    <meshLambertMaterial color="#2B2D31" />
                  </mesh>
                  <mesh position={[-0.3, 0.95, 0]}>
                    <boxGeometry args={[0.08, 0.7, 0.6]} />
                    <meshLambertMaterial color="#2B2D31" />
                  </mesh>
                </group>
              ))}
              {t.parasol && (
                <React.Fragment>
                  <mesh position={[0, 1.9, 0]}>
                    <cylinderGeometry args={[0.06, 0.06, 3, 6]} />
                    <meshLambertMaterial color="#D8DBDE" />
                  </mesh>
                  <mesh position={[0, 3.5, 0]} castShadow>
                    <coneGeometry args={[2.3, 0.8, 8]} />
                    <meshLambertMaterial
                      color={i % 4 === 0 ? c.parasol : "#FFFFFF"}
                      flatShading
                    />
                  </mesh>
                </React.Fragment>
              )}
            </group>
          ))}

          {/* the ping pong table on its court */}
          {L.pong && c.pingpong && (
            <group position={[L.pong.x, 0, L.pong.z]} rotation-y={az}>
              <mesh position={[0, 0.08, 0]} receiveShadow>
                <boxGeometry args={[11, 0.16, 8]} />
                <meshLambertMaterial color="#5B7C99" />
              </mesh>
              <mesh position={[0, PONG_Y, 0]} castShadow>
                <boxGeometry args={[PONG_LEN, 0.14, PONG_W]} />
                <meshLambertMaterial color={c.pongColor} />
              </mesh>
              {[
                [0, PONG_W / 2 - 0.04, PONG_LEN, 0.07],
                [0, -PONG_W / 2 + 0.04, PONG_LEN, 0.07],
                [PONG_LEN / 2 - 0.04, 0, 0.07, PONG_W],
                [-PONG_LEN / 2 + 0.04, 0, 0.07, PONG_W],
                [0, 0, PONG_LEN, 0.04]
              ].map(([x, z, lx, lz], j) => (
                <mesh key={j} position={[x, PONG_Y + 0.075, z]}>
                  <boxGeometry args={[lx, 0.02, lz]} />
                  <meshBasicMaterial color="#FFFFFF" />
                </mesh>
              ))}
              <mesh position={[0, PONG_Y + 0.2, 0]}>
                <boxGeometry args={[0.05, 0.3, PONG_W + 0.3]} />
                <meshLambertMaterial color="#F4F3EF" />
              </mesh>
              {[
                [-1.7, -0.9],
                [-1.7, 0.9],
                [1.7, -0.9],
                [1.7, 0.9]
              ].map(([x, z], j) => (
                <mesh key={j} position={[x, PONG_Y / 2, z]}>
                  <boxGeometry args={[0.12, PONG_Y, 0.12]} />
                  <meshLambertMaterial color="#2B2D31" />
                </mesh>
              ))}
              <mesh ref={ballRef} visible={false}>
                <sphereGeometry args={[0.16, 8, 6]} />
                <meshBasicMaterial color="#FFFFFF" />
              </mesh>
            </group>
          )}
        </group>

        <Crowd
          people={people}
          colors={{
            shirts: [
              "#FFFFFF",
              "#BFD7EA",
              "#1D3557",
              HB_BLUE,
              "#9AA3AD",
              "#E9C46A",
              "#E76F51",
              "#2A9D8F"
            ],
            skins: ["#EDC3A0", "#C98E64", "#8D5A3B", "#F3D2B5"],
            pants: "#2F3540"
          }}
          bpm={100}
          rig={crowdRig}
          y={0.2}
        />
        {balloons.length > 0 && (
          <Party
            anchors={balloons}
            release={balloons}
            area={{ x: 0, z: 0, r: 1, top: 1, bottom: 0 }}
            colors={[HB_BLUE, "#FFFFFF", "#22B7EA", "#00305C", "#FFFFFF"]}
            confetti={false}
            floaters={8}
            rig={partyRig}
          />
        )}
      </group>
    </group>
  );
};
