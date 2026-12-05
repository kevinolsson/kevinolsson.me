import React from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useControls, folder, Leva } from "leva";
import { buildCity, CityScene, Hero } from "./cityGeometry";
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
  });
  return null;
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

const City = ({ city, look }: { city: CityScene; look: Look }) => {
  const b = city.bounds;
  const az = THREE.MathUtils.degToRad(look.sunAzimuth);
  const el = THREE.MathUtils.degToRad(look.sunElevation);
  const sun: [number, number, number] = [
    Math.sin(az) * Math.cos(el) * 100,
    Math.sin(el) * 100,
    Math.cos(az) * Math.cos(el) * 100
  ];
  return (
    <group>
      <hemisphereLight args={[look.skyLight, look.groundLight, look.ambient]} />
      <directionalLight position={sun} intensity={look.sun} />
      <mesh position={[b.cx, 0, b.cz]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[b.w, b.d]} />
        <meshBasicMaterial color={look.land} />
      </mesh>
      <mesh geometry={city.water}>
        <meshBasicMaterial color={look.water} />
      </mesh>
      <mesh geometry={city.green}>
        <meshBasicMaterial color={look.green} />
      </mesh>
      <mesh geometry={city.paths}>
        <meshBasicMaterial color={look.paths} />
      </mesh>
      <mesh geometry={city.roads}>
        <meshBasicMaterial color={look.roads} />
      </mesh>
      <mesh geometry={city.buildings}>
        <meshLambertMaterial color={look.buildings} />
      </mesh>
      {city.heroes.map(h => (
        <group key={h.id}>
          <mesh geometry={h.geometry}>
            <meshLambertMaterial color={look.glaze ? h.color : look.heroGrey} />
          </mesh>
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
    fetch("/stockholm/city.json")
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
        value: 520,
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
    Colors: folder({
      background: "#ECEAE4",
      land: "#E4E1D9",
      water: "#A9C7DB",
      green: "#C3D6AE",
      roads: "#F7F6F2",
      paths: "#EFEDE7",
      buildings: "#D9D7D1",
      heroGrey: "#C9C7C0"
    }),
    Light: folder({
      sun: { value: 1.6, min: 0, max: 4, step: 0.05 },
      ambient: { value: 1.4, min: 0, max: 4, step: 0.05 },
      sunAzimuth: {
        value: 330,
        min: 0,
        max: 360,
        step: 1,
        label: "sun turn (°)"
      },
      sunElevation: {
        value: 50,
        min: 5,
        max: 89,
        step: 1,
        label: "sun height (°)"
      },
      skyLight: "#ffffff",
      groundLight: "#9a9890"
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
          <Canvas orthographic dpr={[1, 2]} gl={{ antialias: true }}>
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
