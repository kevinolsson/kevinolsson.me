import React from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useControls, folder, Leva } from "leva";
import {
  buildCity,
  CityScene,
  Hero,
  Trees,
  WALL_SLOTS,
  ROOF_SLOTS
} from "./cityGeometry";
import { CHAPTERS } from "./chapters";
import "./StockholmMap.css";

type Look = Record<string, any>;
interface Keyframe {
  x: number;
  z: number;
  h: number;
}

const smooth = (u: number) => u * u * (3 - 2 * u);

// Camera position along the timeline: overview first, then each stop in career order.
const sampleCamera = (keys: Keyframe[], t: number, arc: number): Keyframe => {
  if (!keys.length) return { x: 0, z: 0, h: 1000 };
  const i = Math.min(Math.floor(t), keys.length - 2);
  const u = smooth(Math.min(Math.max(t - i, 0), 1));
  const a = keys[i];
  const b = keys[i + 1] ?? keys[i];
  const dist = Math.hypot(b.x - a.x, b.z - a.z);
  return {
    x: a.x + (b.x - a.x) * u,
    z: a.z + (b.z - a.z) * u,
    // pull back while traveling, more for longer trips
    h: a.h + (b.h - a.h) * u + Math.sin(Math.PI * u) * dist * arc
  };
};

const CameraRig = ({
  keys,
  tRef,
  look
}: {
  keys: Keyframe[];
  tRef: React.RefObject<number>;
  look: Look;
}) => {
  const { camera, size } = useThree();
  const cur = React.useRef<Keyframe | null>(null);
  const sun = React.useRef<THREE.DirectionalLight>(null);
  useFrame((_, dt) => {
    const target = sampleCamera(keys, tRef.current ?? 0, look.flightArc);
    if (!cur.current) cur.current = { ...target };
    // gentle follow so scrubbing never feels jumpy
    const k = 1 - Math.exp(-dt * 10);
    cur.current.x += (target.x - cur.current.x) * k;
    cur.current.z += (target.z - cur.current.z) * k;
    cur.current.h += (target.h - cur.current.h) * k;
    const { x, z, h } = cur.current;
    const az = THREE.MathUtils.degToRad(look.azimuth);
    const el = THREE.MathUtils.degToRad(look.elevation);
    const cam = camera as THREE.OrthographicCamera;
    cam.position.set(
      x + Math.sin(az) * Math.cos(el) * 4000,
      Math.sin(el) * 4000,
      z + Math.cos(az) * Math.cos(el) * 4000
    );
    cam.lookAt(x, 0, z);
    const aspect = size.width / size.height;
    cam.top = h / 2;
    cam.bottom = -h / 2;
    cam.left = (-h * aspect) / 2;
    cam.right = (h * aspect) / 2;
    cam.near = 10;
    cam.far = 12000;
    cam.zoom = 1;
    cam.updateProjectionMatrix();

    // The sun follows the view so shadows stay sharp at every zoom.
    const light = sun.current;
    if (light) {
      const saz = THREE.MathUtils.degToRad(look.sunAzimuth);
      const sel = THREE.MathUtils.degToRad(look.sunElevation);
      light.position.set(
        x + Math.sin(saz) * Math.cos(sel) * 3000,
        Math.sin(sel) * 3000,
        z + Math.cos(saz) * Math.cos(sel) * 3000
      );
      light.target.position.set(x, 0, z);
      light.target.updateMatrixWorld();
      const reach = h * Math.max(aspect, 1) * 0.85 + 150;
      const sc = light.shadow.camera;
      sc.left = -reach;
      sc.right = reach;
      sc.top = reach;
      sc.bottom = -reach;
      sc.near = 10;
      sc.far = 7000;
      sc.updateProjectionMatrix();
      light.castShadow = look.shadows;
    }
  });
  return (
    <directionalLight
      ref={sun}
      intensity={look.sun}
      shadow-mapSize={[4096, 4096]}
      shadow-bias={-0.0004}
      shadow-normalBias={0.6}
    />
  );
};

// Moves plain HTML labels to the top of each pin.
const LabelProjector = ({
  heroes,
  labelRefs,
  enabled
}: {
  heroes: Hero[];
  labelRefs: React.RefObject<(HTMLDivElement | null)[]>;
  enabled: boolean;
}) => {
  const { camera, size } = useThree();
  const v = React.useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    heroes.forEach((h, i) => {
      const el = labelRefs.current?.[i];
      if (!el) return;
      if (!enabled) {
        el.style.display = "none";
        return;
      }
      v.set(h.center[0], h.height + 82, h.center[1]).project(camera);
      const x = (v.x * 0.5 + 0.5) * size.width;
      const y = (-v.y * 0.5 + 0.5) * size.height;
      const inside =
        x > -100 && x < size.width + 100 && y > -40 && y < size.height + 40;
      el.style.display = inside ? "block" : "none";
      el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
    });
  });
  return null;
};

const PALETTE_SIZE = WALL_SLOTS + ROOF_SLOTS;
const paletteOf = (look: Look): string[] => [
  ...Array.from({ length: WALL_SLOTS }, (_, i) => look[`wall${i + 1}`]),
  ...Array.from({ length: ROOF_SLOTS }, (_, i) => look[`roof${i + 1}`])
];

// Lambert material that colors each face from a live palette, picked by the "pal" attribute.
const usePaletteMaterial = (palette: string[]) => {
  const mat = React.useMemo(() => {
    const uPalette = {
      value: Array.from({ length: PALETTE_SIZE }, () => new THREE.Color())
    };
    const m = new THREE.MeshLambertMaterial({ color: "#ffffff" });
    m.onBeforeCompile = shader => {
      shader.uniforms.uPalette = uPalette;
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          `#include <common>
attribute float pal;
uniform vec3 uPalette[${PALETTE_SIZE}];
varying vec3 vPal;`
        )
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
vPal = uPalette[int(pal + 0.5)];`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vPal;")
        .replace(
          "vec4 diffuseColor = vec4( diffuse, opacity );",
          "vec4 diffuseColor = vec4( diffuse * vPal, opacity );"
        );
    };
    m.userData.uPalette = uPalette;
    return m;
  }, []);
  const key = palette.join();
  React.useEffect(() => {
    palette.forEach((c, i) => mat.userData.uPalette.value[i].set(c));
  }, [key, mat]);
  return mat;
};

const treeTrunk = new THREE.CylinderGeometry(0.35, 0.45, 3.2, 5).translate(
  0,
  1.6,
  0
);
const treeCanopy = new THREE.IcosahedronGeometry(3.2, 0).translate(0, 5.6, 0);

const Forest = ({ trees, look }: { trees: Trees; look: Look }) => {
  const trunks = React.useRef<THREE.InstancedMesh>(null);
  const canopies = React.useRef<THREE.InstancedMesh>(null);
  const count = Math.floor(trees.count * look.treeAmount);
  React.useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < count; i++) {
      const sc = trees.data[i * 3 + 2] * look.treeSize;
      q.setFromAxisAngle(up, i * 2.399);
      m.compose(
        new THREE.Vector3(trees.data[i * 3], 0, trees.data[i * 3 + 1]),
        q,
        new THREE.Vector3(sc, sc, sc)
      );
      trunks.current?.setMatrixAt(i, m);
      canopies.current?.setMatrixAt(i, m);
    }
    if (trunks.current) trunks.current.instanceMatrix.needsUpdate = true;
    if (canopies.current) canopies.current.instanceMatrix.needsUpdate = true;
  }, [trees, count, look.treeSize]);
  React.useLayoutEffect(() => {
    const cols = [look.tree1, look.tree2, look.tree3].map(
      c => new THREE.Color(c)
    );
    for (let i = 0; i < count; i++) {
      canopies.current?.setColorAt(i, cols[i % 3]);
    }
    if (canopies.current?.instanceColor)
      canopies.current.instanceColor.needsUpdate = true;
  }, [count, look.tree1, look.tree2, look.tree3]);
  if (!count) return null;
  return (
    <group>
      <instancedMesh
        key={`t${count}`}
        ref={trunks}
        args={[treeTrunk, undefined, count]}
        castShadow
      >
        <meshLambertMaterial color={look.trunk} />
      </instancedMesh>
      <instancedMesh
        key={`c${count}`}
        ref={canopies}
        args={[treeCanopy, undefined, count]}
        castShadow
      >
        <meshLambertMaterial color="#ffffff" flatShading />
      </instancedMesh>
    </group>
  );
};

const City = ({ city, look }: { city: CityScene; look: Look }) => {
  const b = city.bounds;
  const paletteMat = usePaletteMaterial(paletteOf(look));
  return (
    <group>
      <hemisphereLight args={[look.skyLight, look.groundLight, look.ambient]} />
      <mesh position={[b.cx, 0, b.cz]} rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[b.w, b.d]} />
        <meshLambertMaterial color={look.land} />
      </mesh>
      <mesh geometry={city.water} receiveShadow>
        <meshLambertMaterial color={look.water} />
      </mesh>
      <mesh geometry={city.green} receiveShadow>
        <meshLambertMaterial color={look.green} />
      </mesh>
      <mesh geometry={city.paths} receiveShadow>
        <meshLambertMaterial color={look.paths} />
      </mesh>
      <mesh geometry={city.roads} receiveShadow>
        <meshLambertMaterial color={look.roads} />
      </mesh>
      <mesh
        geometry={city.buildings}
        material={paletteMat}
        castShadow
        receiveShadow
      />
      <Forest trees={city.trees} look={look} />
      {city.heroes.map(h => (
        <group key={h.id}>
          {look.glaze ? (
            <mesh geometry={h.geometry} castShadow receiveShadow>
              <meshLambertMaterial color={h.color} />
            </mesh>
          ) : (
            <mesh
              geometry={h.geometry}
              material={paletteMat}
              castShadow
              receiveShadow
            />
          )}
          {look.pins && (
            <group position={[h.center[0], h.height + 4, h.center[1]]}>
              <mesh position={[0, 30, 0]}>
                <cylinderGeometry args={[0.8, 0.8, 60, 6]} />
                <meshBasicMaterial color={h.color} />
              </mesh>
              <mesh position={[0, 64, 0]}>
                <octahedronGeometry args={[7, 0]} />
                <meshBasicMaterial color={h.color} />
              </mesh>
            </group>
          )}
        </group>
      ))}
    </group>
  );
};

export const StockholmMap = (): React.JSX.Element => {
  const [city, setCity] = React.useState<CityScene | null>(null);
  const [loadMsg, setLoadMsg] = React.useState("Loading map data…");
  const tRef = React.useRef(0);
  const labelRefs = React.useRef<(HTMLDivElement | null)[]>([]);
  const [t, setT] = React.useState(0);
  const [playing, setPlaying] = React.useState(false);

  React.useEffect(() => {
    fetch(import.meta.env.BASE_URL + "stockholm/city.json")
      .then(r => r.json())
      .then(data => {
        setLoadMsg("Building the city…");
        setTimeout(() => setCity(buildCity(data)), 30);
      })
      .catch(e => setLoadMsg("Could not load the map: " + e.message));
  }, []);

  const look: Look = useControls({
    Camera: folder({
      azimuth: { value: 20, min: -180, max: 180, step: 1, label: "turn (°)" },
      elevation: {
        value: 35.26,
        min: 15,
        max: 75,
        step: 0.01,
        label: "tilt (°)"
      },
      overviewHeight: {
        value: 3300,
        min: 800,
        max: 9000,
        step: 50,
        label: "overview zoom (m)"
      },
      overviewX: {
        value: -230,
        min: -3000,
        max: 3000,
        step: 10,
        label: "overview x"
      },
      overviewZ: {
        value: -650,
        min: -3000,
        max: 3000,
        step: 10,
        label: "overview z"
      },
      stopHeight: {
        value: 420,
        min: 120,
        max: 2000,
        step: 10,
        label: "stop zoom (m)"
      },
      flightArc: {
        value: 0.55,
        min: 0,
        max: 2,
        step: 0.01,
        label: "pull back on travel"
      }
    }),
    Ground: folder({
      background: "#EDE6D8",
      land: "#EFE8DA",
      water: "#86BFE3",
      green: "#C9DFA4",
      roads: "#FBF8F2",
      paths: "#F4EEE2"
    }),
    Buildings: folder({
      wall1: "#F3DCA8",
      wall2: "#EEB894",
      wall3: "#DE9374",
      wall4: "#F6EBDA",
      wall5: "#EDC6BE",
      wall6: "#CFDCC6",
      wall7: "#C3D7E4",
      wall8: "#F1CF78",
      roof1: "#FAF7F1",
      roof2: "#BFC7CD",
      roof3: "#93BBA9",
      roof4: "#CC8A72"
    }),
    Trees: folder({
      treeAmount: { value: 1, min: 0, max: 1, step: 0.05, label: "amount" },
      treeSize: { value: 1, min: 0.5, max: 2, step: 0.05, label: "size" },
      tree1: "#7DB466",
      tree2: "#5E9F5B",
      tree3: "#A2C977",
      trunk: "#8C6B4F"
    }),
    Light: folder({
      shadows: true,
      sun: { value: 2.6, min: 0, max: 5, step: 0.05 },
      ambient: { value: 1.0, min: 0, max: 4, step: 0.05 },
      sunAzimuth: {
        value: 330,
        min: 0,
        max: 360,
        step: 1,
        label: "sun turn (°)"
      },
      sunElevation: {
        value: 42,
        min: 5,
        max: 89,
        step: 1,
        label: "sun height (°)"
      },
      skyLight: "#ffffff",
      groundLight: "#b8ad9a"
    }),
    Markers: folder({
      pins: true,
      labels: true,
      glaze: { value: false, label: "brand color preview" }
    })
  });

  const keys: Keyframe[] = React.useMemo(() => {
    if (!city) return [];
    const overview = {
      x: look.overviewX,
      z: look.overviewZ,
      h: look.overviewHeight
    };
    const stops = city.heroes.map(h => ({
      x: h.center[0],
      z: h.center[1],
      h: look.stopHeight
    }));
    return [overview, ...stops];
  }, [
    city,
    look.overviewX,
    look.overviewZ,
    look.overviewHeight,
    look.stopHeight
  ]);
  const maxT = Math.max(keys.length - 1, 1);

  const setTime = React.useCallback(
    (v: number) => {
      const c = Math.min(Math.max(v, 0), maxT);
      tRef.current = c;
      setT(c);
    },
    [maxT]
  );

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === "ArrowDown")
        setTime(Math.floor(tRef.current + 1.0001));
      if (e.key === "ArrowLeft" || e.key === "ArrowUp")
        setTime(Math.ceil(tRef.current - 1.0001));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setTime]);

  React.useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      const next = tRef.current + dt * 0.25;
      if (next >= maxT) {
        setTime(maxT);
        setPlaying(false);
        return;
      }
      setTime(next);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing, maxT, setTime]);

  const chapterIdx = Math.round(t);

  return (
    <div className="sm-layout" style={{ background: look.background }}>
      <Leva collapsed={false} titleBar={{ title: "Tweak" }} />
      <section
        className="sm-stage"
        onWheel={e => {
          setPlaying(false);
          setTime(tRef.current + e.deltaY * 0.0012);
        }}
      >
        {!city && <div className="sm-loading">{loadMsg}</div>}
        {city && (
          <Canvas
            orthographic
            shadows="percentage"
            dpr={[1, 2]}
            gl={{ antialias: true }}
          >
            <color attach="background" args={[look.background]} />
            <CameraRig keys={keys} tRef={tRef} look={look} />
            <City city={city} look={look} />
            <LabelProjector
              heroes={city.heroes}
              labelRefs={labelRefs}
              enabled={look.pins && look.labels}
            />
          </Canvas>
        )}
        {city && (
          <div className="sm-labels">
            {city.heroes.map((h, i) => (
              <div
                key={h.id}
                ref={el => {
                  labelRefs.current[i] = el;
                }}
                className="sm-pin-label"
              >
                {h.name}
              </div>
            ))}
          </div>
        )}
        <div className="sm-timeline">
          <button
            className="sm-play"
            onClick={() => {
              if (t >= maxT) setTime(0);
              setPlaying(p => !p);
            }}
          >
            {playing ? "Pause" : "Play"}
          </button>
          <input
            type="range"
            min={0}
            max={maxT}
            step={0.001}
            value={t}
            onChange={e => {
              setPlaying(false);
              setTime(parseFloat(e.target.value));
            }}
          />
          <div className="sm-chips">
            {CHAPTERS.map((c, i) => (
              <button
                key={c.id}
                className={i === chapterIdx ? "sm-chip sm-on" : "sm-chip"}
                onClick={() => {
                  setPlaying(false);
                  setTime(i);
                }}
              >
                {c.short}
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};

export default StockholmMap;
