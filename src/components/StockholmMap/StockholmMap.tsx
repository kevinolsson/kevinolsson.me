import React from "react";
import * as THREE from "three";
import { Canvas } from "@react-three/fiber";
import { EffectComposer, N8AO, TiltShift2 } from "@react-three/postprocessing";
import { useControls, folder, Leva } from "leva";
import {
  buildCity,
  CityData,
  CityScene,
  WALL_SLOTS,
  ROOF_SLOTS
} from "./cityGeometry";
import { useBuildingMaterial } from "./buildingMaterial";
import { Instances } from "./Instances";
import { CameraRig, Look, Keyframe } from "./CameraRig";
import { Heroes, LabelProjector, windowLook } from "./Heroes";
import { Life } from "./Life";
import { Boats } from "./Boats";
import { Railway } from "./Railway";
import { Landmarks } from "./Landmarks";
import { Bridges } from "./Bridges";
import { liftShader } from "./bridgeLift";
import { Streets } from "./Streets";
import {
  createLifeClock,
  LifeClockContext,
  LifeClockDriver
} from "./lifeClock";
import { CHAPTERS } from "./chapters";
import "./StockholmMap.css";

const paletteOf = (look: Look): string[] => [
  ...Array.from({ length: WALL_SLOTS }, (_, i) => look[`wall${i + 1}`]),
  ...Array.from({ length: ROOF_SLOTS }, (_, i) => look[`roof${i + 1}`])
];

// Unit-sized shapes sitting on y = 0, scaled per instance.
const unitBox = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
const treeTrunk = new THREE.CylinderGeometry(0.35, 0.45, 3.2, 5).translate(
  0,
  1.6,
  0
);
const treeCanopy = new THREE.IcosahedronGeometry(3.4, 1).translate(0, 5.8, 0);

// Memoized: the timeline re-renders the page every frame, the city only needs new props.
const City = React.memo(function City({
  city,
  data,
  look,
  tRef
}: {
  city: CityScene;
  data: CityData;
  look: Look;
  tRef: React.RefObject<number>;
}) {
  const b = city.bounds;
  const palette = paletteOf(look);
  const buildingMat = useBuildingMaterial(palette, windowLook(look));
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
        <meshLambertMaterial color={look.paving} />
      </mesh>
      {/* asphalt and dashes rise onto lifted bridges in the shader */}
      <mesh geometry={city.asphalt} receiveShadow>
        <meshLambertMaterial
          color={look.roads}
          side={THREE.DoubleSide}
          onBeforeCompile={liftShader}
        />
      </mesh>
      {look.markings && (
        <mesh geometry={city.markings} receiveShadow>
          <meshLambertMaterial
            color={look.marking}
            onBeforeCompile={liftShader}
          />
        </mesh>
      )}
      <mesh
        geometry={city.buildings}
        material={buildingMat}
        castShadow
        receiveShadow
      />
      {look.roofDetails && (
        <React.Fragment>
          <Instances
            geometry={unitBox}
            placements={city.roofUnits}
            color={look.roofUnit}
            receiveShadow
          />
          <Instances
            geometry={unitBox}
            placements={city.solar}
            color={look.solar}
            receiveShadow
          />
        </React.Fragment>
      )}
      <Instances
        geometry={treeTrunk}
        placements={city.trees}
        color={look.trunk}
        scale={look.treeSize}
        amount={look.treeAmount}
      />
      <Instances
        geometry={treeCanopy}
        placements={city.trees}
        colors={[look.tree1, look.tree2, look.tree3]}
        scale={look.treeSize}
        amount={look.treeAmount}
        flatShading={look.flatTrees}
      />
      <Streets data={data} />
      <Life data={data} />
      <Boats data={data} />
      <Railway data={data} />
      <Landmarks data={data} />
      <Bridges data={data} />
      <Heroes
        data={data}
        heroes={city.heroes}
        palette={palette}
        look={look}
        tRef={tRef}
      />
    </group>
  );
});

export const StockholmMap = (): React.JSX.Element => {
  const [city, setCity] = React.useState<CityScene | null>(null);
  const [data, setData] = React.useState<CityData | null>(null);
  const clock = React.useMemo(createLifeClock, []);
  const [loadMsg, setLoadMsg] = React.useState("Loading map data…");
  const tRef = React.useRef(0);
  const labelRefs = React.useRef<(HTMLDivElement | null)[]>([]);
  const [t, setT] = React.useState(0);
  const [playing, setPlaying] = React.useState(false);

  React.useEffect(() => {
    fetch(import.meta.env.BASE_URL + "stockholm/city.json")
      .then(r => r.json())
      .then((d: CityData) => {
        setLoadMsg("Building the city…");
        setTimeout(() => {
          setData(d);
          setCity(buildCity(d));
        }, 30);
      })
      .catch(e => setLoadMsg("Could not load the map: " + e.message));
  }, []);

  const look: Look = useControls({
    Camera: folder({
      azimuth: { value: 7, min: -180, max: 180, step: 1, label: "turn (°)" },
      elevation: { value: 40, min: 15, max: 75, step: 0.5, label: "tilt (°)" },
      overviewHeight: {
        value: 3000,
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
        value: 300,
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
      },
      playSpeed: {
        value: 0.25,
        min: 0.05,
        max: 1,
        step: 0.01,
        label: "play speed (stops/s)"
      },
      playPause: {
        value: 2.5,
        min: 0,
        max: 8,
        step: 0.1,
        label: "play pause at stop (s)"
      },
      glide: {
        value: 2.5,
        min: 0.3,
        max: 8,
        step: 0.1,
        label: "stop to stop (s)"
      }
    }),
    Ground: folder({
      background: "#E9E7E2",
      land: "#E4DFD5",
      water: "#4FB0E6",
      green: "#6CC13A",
      roads: "#4A4D52",
      paving: { value: "#CCCFD1", label: "plazas" },
      marking: "#FFFFFF",
      markings: { value: true, label: "lane markings" },
      paths: "#EDE8DE"
    }),
    Buildings: folder({
      wall1: "#F7F5F0",
      wall2: "#F1ECE2",
      wall3: "#E9E4DA",
      wall4: "#F4EEE2",
      wall5: "#E8E8E6",
      wall6: "#EEE5D3",
      wall7: "#F3F2EE",
      wall8: "#E0D9CC",
      roof1: { value: "#4B4F55", label: "roof grey" },
      roof2: { value: "#5E6268", label: "roof grey 2" },
      roof3: { value: "#B4533C", label: "red roof" },
      roof4: { value: "#6FA58E", label: "green roof" },
      roofRed: {
        value: 0.14,
        min: 0,
        max: 1,
        step: 0.01,
        label: "red roofs"
      },
      roofGreen: {
        value: 0.05,
        min: 0,
        max: 1,
        step: 0.01,
        label: "green roofs"
      },
      windows: true,
      glass: "#6F9FCC",
      floorHeight: {
        value: 3.4,
        min: 2.5,
        max: 5,
        step: 0.1,
        label: "floor (m)"
      },
      bayWidth: {
        value: 3.2,
        min: 1.5,
        max: 6,
        step: 0.1,
        label: "window (m)"
      },
      windowHeight: {
        value: 0.52,
        min: 0.1,
        max: 0.9,
        step: 0.01,
        label: "glass height"
      },
      mullion: {
        value: 0.1,
        min: 0,
        max: 0.8,
        step: 0.01,
        label: "window frame"
      },
      roofDetails: { value: true, label: "roof details" },
      roofUnit: "#D9DCDF",
      solar: "#2E5D9A"
    }),
    Trees: folder({
      treeAmount: { value: 1, min: 0, max: 1, step: 0.05, label: "amount" },
      treeSize: { value: 1.1, min: 0.5, max: 2, step: 0.05, label: "size" },
      flatTrees: { value: true, label: "faceted" },
      tree1: "#3F9A3C",
      tree2: "#2F8037",
      tree3: "#5DB244",
      trunk: "#7A5A43"
    }),
    Light: folder({
      shadows: true,
      ao: { value: true, label: "soft contact shading" },
      aoStrength: {
        value: 2.5,
        min: 0,
        max: 6,
        step: 0.1,
        label: "shading strength"
      },
      sun: { value: 3, min: 0, max: 6, step: 0.05 },
      sunColor: { value: "#FFF0DC", label: "sun color" },
      ambient: { value: 1, min: 0, max: 4, step: 0.05 },
      sunAzimuth: {
        value: 330,
        min: 0,
        max: 360,
        step: 1,
        label: "sun turn (°)"
      },
      sunElevation: {
        value: 38,
        min: 5,
        max: 89,
        step: 1,
        label: "sun height (°)"
      },
      skyLight: { value: "#E8F0FA", label: "sky light" },
      groundLight: { value: "#C9BFAE", label: "ground light" }
    }),
    "Sun sweep": folder({
      sunTurns: {
        value: 1,
        min: 0,
        max: 3,
        step: 1,
        label: "turns per flight"
      },
      sunDip: {
        value: 20,
        min: 0,
        max: 40,
        step: 1,
        label: "dip mid-flight (°)"
      },
      sunsetColor: { value: "#FFB27A", label: "sunset color" },
      sunsetWarmth: {
        value: 0.45,
        min: 0,
        max: 1,
        step: 0.05,
        label: "sunset warmth"
      }
    }),
    Lens: folder({
      tiltShift: { value: true, label: "tilt-shift blur" },
      tiltBlur: { value: 0.12, min: 0, max: 0.6, step: 0.01, label: "blur" },
      tiltTaper: {
        value: 0.45,
        min: 0.05,
        max: 1,
        step: 0.01,
        label: "sharp band"
      }
    }),
    Markers: folder({
      pins: true,
      labels: true,
      glaze: { value: true, label: "brand color" }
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

  // Glides the timeline to a stop instead of jumping, so the flight plays its timelapse
  // (traffic speed-up, sun sweep, buildings coming down and up).
  const glideRaf = React.useRef(0);
  const glideTarget = React.useRef<number | null>(null);
  const stopGlide = React.useCallback(() => {
    cancelAnimationFrame(glideRaf.current);
    glideTarget.current = null;
  }, []);
  React.useEffect(() => stopGlide, [stopGlide]);
  const glideTo = React.useCallback(
    (target: number) => {
      stopGlide();
      setPlaying(false);
      const from = tRef.current;
      const to = Math.min(Math.max(target, 0), maxT);
      const dist = Math.abs(to - from);
      if (dist < 1e-4) return;
      glideTarget.current = to;
      const ms = look.glide * Math.pow(dist, 0.6) * 1000;
      const start = performance.now();
      const step = (now: number) => {
        const u = Math.min((now - start) / ms, 1);
        setTime(from + (to - from) * u);
        if (u < 1) glideRaf.current = requestAnimationFrame(step);
        else glideTarget.current = null;
      };
      glideRaf.current = requestAnimationFrame(step);
    },
    [maxT, setTime, stopGlide, look.glide]
  );

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // leave arrows alone in Tweak panel fields and other text inputs
      const el = e.target as HTMLElement;
      if (
        el.isContentEditable ||
        el.tagName === "TEXTAREA" ||
        (el.tagName === "INPUT" && (el as HTMLInputElement).type !== "range")
      )
        return;
      // the timeline slider would otherwise nudge itself and cancel the glide
      if (e.key.startsWith("Arrow")) e.preventDefault();
      const at = glideTarget.current ?? tRef.current;
      if (e.key === "ArrowRight" || e.key === "ArrowDown")
        glideTo(Math.floor(at + 1.0001));
      if (e.key === "ArrowLeft" || e.key === "ArrowUp")
        glideTo(Math.ceil(at - 1.0001));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [glideTo]);

  React.useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    // seconds left to wait on the stop we just reached
    let hold = 0;
    const step = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      if (hold > 0) {
        hold -= dt;
        raf = requestAnimationFrame(step);
        return;
      }
      let next = tRef.current + dt * look.playSpeed;
      if (next >= maxT) {
        setTime(maxT);
        setPlaying(false);
        return;
      }
      // pause on each stop so its building can finish building up
      if (Math.floor(next) > Math.floor(tRef.current)) {
        next = Math.floor(next);
        hold = look.playPause;
      }
      setTime(next);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing, maxT, setTime, look.playSpeed, look.playPause]);

  const chapterIdx = Math.round(t);

  return (
    <div className="sm-layout" style={{ background: look.background }}>
      <Leva collapsed={false} titleBar={{ title: "Tweak" }} />
      <section
        className="sm-stage"
        onWheel={e => {
          stopGlide();
          setPlaying(false);
          setTime(tRef.current + e.deltaY * 0.0012);
        }}
      >
        {!city && <div className="sm-loading">{loadMsg}</div>}
        {city && data && (
          <Canvas
            orthographic
            shadows="percentage"
            dpr={[1, 2]}
            gl={{ antialias: true }}
          >
            <color attach="background" args={[look.background]} />
            <LifeClockDriver clock={clock} tRef={tRef} />
            <LifeClockContext.Provider value={clock}>
              <CameraRig keys={keys} tRef={tRef} look={look} />
              <City city={city} data={data} look={look} tRef={tRef} />
            </LifeClockContext.Provider>
            <LabelProjector
              heroes={city.heroes}
              labelRefs={labelRefs}
              enabled={look.pins && look.labels}
            />
            {(look.ao || look.tiltShift) && (
              <EffectComposer multisampling={4} enableNormalPass={false}>
                {look.ao && (
                  <N8AO
                    aoRadius={6}
                    distanceFalloff={1.5}
                    intensity={look.aoStrength}
                    quality="medium"
                    halfRes
                  />
                )}
                {look.tiltShift && (
                  <TiltShift2
                    blur={look.tiltBlur}
                    taper={look.tiltTaper}
                    start={[0, 0.5]}
                    end={[1, 0.5]}
                    samples={10}
                  />
                )}
              </EffectComposer>
            )}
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
              stopGlide();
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
              stopGlide();
              setPlaying(false);
              setTime(parseFloat(e.target.value));
            }}
          />
          <div className="sm-chips">
            {CHAPTERS.map((c, i) => (
              <button
                key={c.id}
                className={i === chapterIdx ? "sm-chip sm-on" : "sm-chip"}
                onClick={() => glideTo(i)}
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
