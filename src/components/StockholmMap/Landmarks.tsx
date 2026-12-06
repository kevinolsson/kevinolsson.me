import React from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { useControls } from "leva";
import { addFlat, Builder, CityData } from "./cityGeometry";
import { useLifeClock } from "./lifeClock";
import { Brunkebergstorg } from "./Brunkebergstorg";
import { Hotorget } from "./Hotorget";
import { Centralplan } from "./Centralplan";
import { Sabbatsberg } from "./Sabbatsberg";
import { Hamngatan } from "./Hamngatan";

/*
 * Hand-picked landmarks (scripts/stockholm/add_landmarks.py). Owns the "Landmarks" Tweak folder.
 * The squares dialed in by hand have their own components and folders (Brunkebergstorg.tsx,
 * Hotorget.tsx, Centralplan.tsx, Sabbatsberg.tsx), and so do Hamngatan's crowds (Hamngatan.tsx).
 * Sergels torg: Plattan's black and white triangles, the glass obelisk (Kristallvertikalaccent)
 * in Sergelfontänen, and the fountain's jets.
 */

// above the road paving (0.95), under the asphalt (1.0)
const PLATTAN_Y = 0.97;
const WATER_Y = 0.3;

// Plattan: up-pointing triangles dark, down-pointing light, drawn from world position.
const plattanMaterial = () => {
  const uniforms = {
    uDark: { value: new THREE.Color() },
    uLight: { value: new THREE.Color() },
    uSide: { value: 2.4 },
    uTurn: { value: 0 }
  };
  const m = new THREE.MeshLambertMaterial({ color: "#ffffff" });
  m.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec2 vMap;`
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
vec4 wp = modelMatrix * vec4(position, 1.0);
vMap = vec2(wp.x, -wp.z);`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
uniform vec3 uDark;
uniform vec3 uLight;
uniform float uSide;
uniform float uTurn;
varying vec2 vMap;`
      )
      .replace(
        "vec4 diffuseColor = vec4( diffuse, opacity );",
        `float c = cos(uTurn);
float s = sin(uTurn);
vec2 p = vec2(dot(vMap, vec2(c, s)), dot(vMap, vec2(-s, c)));
// skewed grid: each cell is two equilateral triangles, split on the diagonal
float a = p.y / (uSide * 0.8660254);
float b = p.x / uSide - 0.5 * a;
float edge = fract(a) + fract(b) - 1.0;
float w = fwidth(a) + fwidth(b);
float down = smoothstep(-w, w, edge);
// far away, where triangles would shimmer, blend into an even grey
vec3 col = mix(mix(uDark, uLight, down), mix(uDark, uLight, 0.5), smoothstep(0.25, 0.6, w));
vec4 diffuseColor = vec4( diffuse * col, opacity );`
      );
  };
  m.userData.uniforms = uniforms;
  return m;
};

// A unit cone and ring, scaled per instance.
const jetGeometry = new THREE.ConeGeometry(0.5, 1, 6, 1, true).translate(
  0,
  0.5,
  0
);

const Sergels = ({ data }: { data: CityData }) => {
  const clock = useLifeClock();
  const c = useControls("Landmarks", {
    plattan: { value: true, label: "Plattan" },
    plattanDark: { value: "#202124", label: "dark triangles" },
    plattanLight: { value: "#F1F0EB", label: "light triangles" },
    triangle: {
      value: 5,
      min: 0.8,
      max: 8,
      step: 0.1,
      label: "triangle (m)"
    },
    patternTurn: {
      value: 26,
      min: -90,
      max: 90,
      step: 1,
      label: "pattern turn (°)"
    },
    obelisk: { value: true, label: "glass obelisk" },
    obeliskHeight: {
      value: 37.5,
      min: 10,
      max: 80,
      step: 0.5,
      label: "obelisk (m)"
    },
    obeliskWidth: {
      value: 2.3,
      min: 1,
      max: 6,
      step: 0.1,
      label: "obelisk radius (m)"
    },
    glass: { value: "#CFE7F4", label: "glass" },
    glow: { value: 0.35, min: 0, max: 1, step: 0.01 },
    frame: { value: "#FFFFFF", label: "glass frame" },
    jets: { value: true, label: "fountain jets" },
    jetColor: { value: "#FFFFFF", label: "jets" },
    jetHeight: {
      value: 3.5,
      min: 0.5,
      max: 12,
      step: 0.1,
      label: "jet height (m)"
    },
    jetPulse: { value: true, label: "jets pulse" }
  });

  const lm = data.landmarks ?? {};
  const plattan = React.useMemo(() => {
    const b = new Builder();
    if (lm.plattan) addFlat(b, lm.plattan, PLATTAN_Y);
    return b.geometry();
  }, [lm.plattan]);
  React.useEffect(() => () => plattan.dispose(), [plattan]);
  const pmat = React.useMemo(plattanMaterial, []);
  React.useEffect(() => () => pmat.dispose(), [pmat]);
  React.useEffect(() => {
    const u = pmat.userData.uniforms;
    u.uDark.value.set(c.plattanDark);
    u.uLight.value.set(c.plattanLight);
    u.uSide.value = c.triangle;
    u.uTurn.value = THREE.MathUtils.degToRad(c.patternTurn);
  }, [pmat, c.plattanDark, c.plattanLight, c.triangle, c.patternTurn]);

  // fountain center (scene x, z) and radius
  const f = lm.fountain;
  const fx = f ? f[0] / 10 : 0;
  const fz = f ? -f[1] / 10 : 0;
  const fr = f ? f[2] / 10 : 0;

  // jets: an outer ring and an inner ring
  const jetSpots = React.useMemo(() => {
    const spots: [number, number, number][] = [];
    const ring = (n: number, rad: number, scale: number) => {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        spots.push([fx + Math.cos(a) * rad, fz + Math.sin(a) * rad, scale]);
      }
    };
    ring(28, fr * 0.72, 1);
    ring(14, fr * 0.42, 1.5);
    return spots;
  }, [fx, fz, fr]);
  const jets = React.useRef<THREE.InstancedMesh>(null);
  const m4 = React.useMemo(() => new THREE.Matrix4(), []);
  const q = React.useMemo(() => new THREE.Quaternion(), []);
  const v = React.useMemo(() => new THREE.Vector3(), []);
  const sc = React.useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    const mesh = jets.current;
    if (!mesh) return;
    const t = clock.time;
    jetSpots.forEach(([x, z, s], i) => {
      const pulse = c.jetPulse ? 0.7 + 0.3 * Math.sin(t * 1.7 + i * 0.9) : 1;
      const h = c.jetHeight * s * pulse;
      v.set(x, WATER_Y, z);
      sc.set(0.9 * s, h, 0.9 * s);
      mesh.setMatrixAt(i, m4.compose(v, q, sc));
    });
    mesh.instanceMatrix.needsUpdate = true;
  });

  const H = c.obeliskHeight;
  const R = c.obeliskWidth;
  const rings = Math.max(2, Math.round(H / 3.75));
  const glassEmissive = React.useMemo(() => new THREE.Color(), []);
  glassEmissive.set(c.glass).multiplyScalar(c.glow);

  return (
    <group>
      {c.plattan && lm.plattan && (
        <mesh geometry={plattan} material={pmat} receiveShadow />
      )}
      {f && c.obelisk && (
        <group position={[fx, WATER_Y, fz]}>
          {/* dark base in the water */}
          <mesh position={[0, 0.6, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[R * 1.5, R * 1.6, 1.2, 8]} />
            <meshLambertMaterial color="#3A3D42" />
          </mesh>
          {/* the glass shaft */}
          <mesh position={[0, 1.2 + H / 2, 0]} castShadow>
            <cylinderGeometry args={[R * 0.92, R, H, 8]} />
            <meshLambertMaterial
              color={c.glass}
              emissive={glassEmissive}
              flatShading
            />
          </mesh>
          {/* white frame rings */}
          {Array.from({ length: rings + 1 }, (_, i) => {
            const y = 1.2 + (i / rings) * H;
            const r = R - (R * 0.08 * i) / rings + 0.12;
            return (
              <mesh key={i} position={[0, y, 0]}>
                <cylinderGeometry args={[r, r, 0.3, 8]} />
                <meshLambertMaterial color={c.frame} />
              </mesh>
            );
          })}
        </group>
      )}
      {f && c.jets && (
        <instancedMesh
          ref={jets}
          args={[jetGeometry, undefined, jetSpots.length]}
          frustumCulled={false}
        >
          <meshLambertMaterial color={c.jetColor} flatShading />
        </instancedMesh>
      )}
    </group>
  );
};

export const Landmarks = ({ data }: { data: CityData }) => (
  <group>
    <Sergels data={data} />
    <Brunkebergstorg />
    <Hotorget />
    <Centralplan />
    <Sabbatsberg />
    <Hamngatan />
  </group>
);
