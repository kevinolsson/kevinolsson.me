import React from "react";
import * as THREE from "three";

/*
 * A detailed roulette wheel, sized by its radius R and standing on y = 0 (a roof):
 * a raised rim with a neon ring, the sloped ball track, eight chrome diamonds, and the turning
 * rotor: the number ring in wheel order, 37 pockets with chrome frets, the cone with spokes and
 * the brand name, and a chrome turret with four arms. Plus the ball. All sizes are shares of R.
 */

// European wheel order, clockwise seen from above, starting at zero.
const ORDER = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24,
  16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26
];
export const POCKETS = ORDER.length;
// rotor radius, number ring and pocket rings (shares of R)
const ROTOR = 0.72;
const NUMBERS_IN = 0.62;
const POCKETS_IN = 0.5;
// the ball's lanes
export const BALL_TRACK = 0.9;
export const BALL_POCKET = 0.56;
export const BALL_TRACK_Y = 0.042;
export const BALL_POCKET_Y = 0.004;
export const BALL_SIZE = 0.028;

export interface RouletteColors {
  bowl: string;
  track: string;
  rim: string;
  pocketA: string;
  pocketB: string;
  zero: string;
  cone: string;
  chrome: string;
  name: string;
}

// The rotor top painted flat: cone, brand name, pockets, numbers. Seen from above the canvas
// angle is minus the scene angle (scene x = cos t, z = -sin t), so pocket j spans canvas angles
// -(j + 1) * step .. -j * step, like the frets.
const rotorTexture = (c: RouletteColors) => {
  const size = 2048;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const m = size / 2;
  const k = m / ROTOR; // px per R
  const step = (Math.PI * 2) / POCKETS;
  const shade = (hex: string, f: number) =>
    "#" + new THREE.Color(hex).multiplyScalar(f).getHexString();
  const ring = (
    r0: number,
    r1: number,
    a0: number,
    a1: number,
    fill: string
  ) => {
    ctx.beginPath();
    ctx.arc(m, m, r1 * k, a0, a1);
    ctx.arc(m, m, r0 * k, a1, a0, true);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };
  const circle = (r: number, width: number, stroke: string) => {
    ctx.beginPath();
    ctx.arc(m, m, r * k, 0, Math.PI * 2);
    ctx.lineWidth = width * k;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  };

  // cone: lighter toward the middle
  const g = ctx.createRadialGradient(m, m, 0, m, m, POCKETS_IN * k);
  g.addColorStop(0, shade(c.cone, 1.25));
  g.addColorStop(1, shade(c.cone, 0.8));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  // spokes between the turret and the pockets
  ctx.strokeStyle = c.chrome;
  ctx.lineWidth = 0.007 * k;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + step / 2;
    ctx.beginPath();
    ctx.moveTo(m + Math.cos(a) * 0.1 * k, m + Math.sin(a) * 0.1 * k);
    ctx.lineTo(m + Math.cos(a) * 0.47 * k, m + Math.sin(a) * 0.47 * k);
    ctx.stroke();
  }
  circle(0.47, 0.012, c.rim);
  circle(0.2, 0.008, c.chrome);
  // the brand name, twice round the cone between the spokes' ends and the turret
  ctx.fillStyle = c.rim;
  ctx.font = `italic 900 ${Math.round(0.075 * k)}px system-ui, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const base of [-Math.PI / 2, Math.PI / 2]) {
    const r = 0.335 * k;
    const text = c.name;
    const widths = [...text].map(ch => ctx.measureText(ch).width);
    const total = widths.reduce((a, b) => a + b, 0) * 1.04;
    let a = base - total / r / 2;
    for (let i = 0; i < text.length; i++) {
      const w = widths[i] * 1.04;
      const mid = a + w / r / 2;
      ctx.save();
      ctx.translate(m + Math.cos(mid) * r, m + Math.sin(mid) * r);
      ctx.rotate(mid + Math.PI / 2);
      ctx.fillText(text[i], 0, 0);
      ctx.restore();
      a += w / r;
    }
  }

  // pockets and the number ring
  const colorOf = (n: number, j: number) =>
    n === 0 ? c.zero : j % 2 ? c.pocketA : c.pocketB;
  ctx.font = `800 ${Math.round(0.052 * k)}px system-ui, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`;
  for (let j = 0; j < POCKETS; j++) {
    const a0 = -(j + 1) * step;
    const a1 = -j * step;
    const col = colorOf(ORDER[j], j);
    ring(POCKETS_IN, NUMBERS_IN, a0, a1, shade(col, 0.72));
    ring(NUMBERS_IN, ROTOR + 0.01, a0, a1, col);
    const mid = (a0 + a1) / 2;
    const r = (NUMBERS_IN + ROTOR) / 2;
    ctx.save();
    ctx.translate(m + Math.cos(mid) * r * k, m + Math.sin(mid) * r * k);
    ctx.rotate(mid + Math.PI / 2);
    const lum = new THREE.Color(col).getHSL({ h: 0, s: 0, l: 0 }).l;
    ctx.fillStyle = lum > 0.55 ? "#16181B" : "#FFFFFF";
    ctx.fillText(String(ORDER[j]), 0, 0);
    ctx.restore();
  }
  // chrome lines between the numbers and round the rings
  ctx.strokeStyle = c.chrome;
  ctx.lineWidth = 0.004 * k;
  for (let j = 0; j < POCKETS; j++) {
    const a = -j * step;
    ctx.beginPath();
    ctx.moveTo(
      m + Math.cos(a) * NUMBERS_IN * k,
      m + Math.sin(a) * NUMBERS_IN * k
    );
    ctx.lineTo(m + Math.cos(a) * ROTOR * k, m + Math.sin(a) * ROTOR * k);
    ctx.stroke();
  }
  circle(NUMBERS_IN, 0.006, c.chrome);
  circle(POCKETS_IN, 0.008, c.chrome);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
};

const lathe = (pts: number[][], R: number, segments = 96) =>
  new THREE.LatheGeometry(
    pts.map(([r, y]) => new THREE.Vector2(r * R, y * R)),
    segments
  );

// The rotor surface (number ring, pocket floors, cone) with flat top-down texture coordinates.
const rotorGeometry = (R: number) => {
  const g = lathe(
    [
      [0, 0.088],
      [0.1, 0.086],
      [0.22, 0.074],
      [0.36, 0.05],
      [0.46, 0.024],
      [POCKETS_IN, 0.014],
      [POCKETS_IN, 0.002],
      [NUMBERS_IN, 0.002],
      [NUMBERS_IN, 0.008],
      [ROTOR, 0.012]
    ],
    R,
    148
  );
  const pos = g.getAttribute("position");
  const uv = g.getAttribute("uv");
  const span = 2 * ROTOR * R;
  for (let i = 0; i < pos.count; i++)
    uv.setXY(i, 0.5 + pos.getX(i) / span, 0.5 - pos.getZ(i) / span);
  uv.needsUpdate = true;
  return g;
};

// What the build moves: the rotor (turns, drops in), turret and diamonds (pop), ball.
export interface RouletteRig {
  bowl: THREE.Group | null;
  rotor: THREE.Group | null;
  turret: THREE.Group | null;
  diamonds: (THREE.Mesh | null)[];
  ball: THREE.Mesh | null;
}
export const rouletteRig = (): RouletteRig => ({
  bowl: null,
  rotor: null,
  turret: null,
  diamonds: [],
  ball: null
});

export const RouletteTop = ({
  R,
  colors,
  glow,
  rig,
  unitBox
}: {
  R: number;
  colors: RouletteColors;
  glow: number;
  rig: RouletteRig;
  unitBox: THREE.BufferGeometry;
}) => {
  const texture = React.useMemo(() => rotorTexture(colors), [colors]);
  React.useEffect(() => () => texture.dispose(), [texture]);
  const geo = React.useMemo(() => {
    const rim = lathe(
      [
        [1, 0],
        [1, 0.05],
        [0.985, 0.062],
        [0.965, 0.062],
        [0.95, 0.05]
      ],
      R
    );
    const track = lathe(
      [
        [0.95, 0.05],
        [0.9, 0.044],
        [0.86, 0.04]
      ],
      R
    );
    const lower = lathe(
      [
        [0.86, 0.04],
        [0.8, 0.028],
        [0.735, 0.016],
        [0.725, 0.012],
        [0.725, 0]
      ],
      R
    );
    return { rim, track, lower, rotor: rotorGeometry(R) };
  }, [R]);
  React.useEffect(
    () => () => Object.values(geo).forEach(g => g.dispose()),
    [geo]
  );
  const fretsRef = React.useRef<THREE.InstancedMesh>(null);
  React.useLayoutEffect(() => {
    const m = fretsRef.current;
    if (!m) return;
    const o = new THREE.Object3D();
    const r = (POCKETS_IN + NUMBERS_IN) / 2;
    for (let j = 0; j < POCKETS; j++) {
      const t = (j / POCKETS) * Math.PI * 2;
      o.position.set(Math.cos(t) * r * R, 0.01 * R, -Math.sin(t) * r * R);
      o.rotation.set(0, t, 0);
      o.scale.set((NUMBERS_IN - POCKETS_IN) * R, 0.018 * R, 0.006 * R);
      o.updateMatrix();
      m.setMatrixAt(j, o.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  }, [R]);

  const chrome = (
    <meshLambertMaterial
      color={colors.chrome}
      emissive={colors.chrome}
      emissiveIntensity={0.12}
    />
  );
  const neon = (
    <meshLambertMaterial
      color={colors.rim}
      emissive={colors.rim}
      emissiveIntensity={glow}
    />
  );
  return (
    <group>
      <group
        ref={g => {
          rig.bowl = g;
        }}
      >
        <mesh geometry={geo.rim} castShadow receiveShadow>
          <meshLambertMaterial color={colors.bowl} side={THREE.DoubleSide} />
        </mesh>
        <mesh geometry={geo.track} receiveShadow>
          <meshLambertMaterial color={colors.track} side={THREE.DoubleSide} />
        </mesh>
        <mesh geometry={geo.lower} receiveShadow>
          <meshLambertMaterial color={colors.bowl} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[0, 0.062 * R, 0]} rotation-x={Math.PI / 2}>
          <torusGeometry args={[0.975 * R, 0.007 * R, 6, 128]} />
          {neon}
        </mesh>
        <mesh position={[0, 0.04 * R, 0]} rotation-x={Math.PI / 2}>
          <torusGeometry args={[0.86 * R, 0.003 * R, 4, 128]} />
          {neon}
        </mesh>
        {Array.from({ length: 8 }, (_, i) => {
          const t = (i / 8) * Math.PI * 2 + Math.PI / 8;
          const r = 0.8 * R;
          const along = i % 2 === 0;
          return (
            <mesh
              key={i}
              ref={m => {
                rig.diamonds[i] = m;
              }}
              position={[Math.cos(t) * r, 0.034 * R, -Math.sin(t) * r]}
              rotation-y={t}
              scale={
                along
                  ? [0.05 * R, 0.014 * R, 0.018 * R]
                  : [0.018 * R, 0.014 * R, 0.05 * R]
              }
              castShadow
            >
              <octahedronGeometry args={[0.5, 0]} />
              {chrome}
            </mesh>
          );
        })}
      </group>
      <group
        ref={g => {
          rig.rotor = g;
        }}
      >
        <mesh geometry={geo.rotor} receiveShadow castShadow>
          <meshLambertMaterial map={texture} side={THREE.DoubleSide} />
        </mesh>
        <instancedMesh
          ref={fretsRef}
          args={[unitBox, undefined, POCKETS]}
          frustumCulled={false}
          castShadow
        >
          {chrome}
        </instancedMesh>
        <group
          ref={g => {
            rig.turret = g;
          }}
          position={[0, 0.088 * R, 0]}
        >
          <mesh position={[0, 0.008 * R, 0]} castShadow>
            <cylinderGeometry args={[0.06 * R, 0.075 * R, 0.016 * R, 32]} />
            {chrome}
          </mesh>
          <mesh position={[0, 0.05 * R, 0]} castShadow>
            <cylinderGeometry args={[0.016 * R, 0.024 * R, 0.07 * R, 16]} />
            {chrome}
          </mesh>
          {[0, Math.PI / 2].map(t => (
            <mesh
              key={t}
              position={[0, 0.072 * R, 0]}
              rotation-y={t}
              scale={[0.27 * R, 0.012 * R, 0.012 * R]}
              geometry={unitBox}
              castShadow
            >
              {chrome}
            </mesh>
          ))}
          {[0, 1, 2, 3].map(i => {
            const t = (i * Math.PI) / 2;
            return (
              <mesh
                key={i}
                position={[
                  Math.cos(t) * 0.135 * R,
                  0.072 * R,
                  -Math.sin(t) * 0.135 * R
                ]}
                castShadow
              >
                <sphereGeometry args={[0.02 * R, 12, 8]} />
                {chrome}
              </mesh>
            );
          })}
          <mesh position={[0, 0.092 * R, 0]} castShadow>
            <sphereGeometry args={[0.026 * R, 16, 10]} />
            {chrome}
          </mesh>
        </group>
      </group>
      <mesh
        ref={m => {
          rig.ball = m;
        }}
        visible={false}
        castShadow
      >
        <sphereGeometry args={[BALL_SIZE * R, 16, 12]} />
        <meshLambertMaterial
          color="#FFFFFF"
          emissive="#FFFFFF"
          emissiveIntensity={0.35}
        />
      </mesh>
    </group>
  );
};
