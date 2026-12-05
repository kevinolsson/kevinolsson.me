import React from "react";
import * as THREE from "three";
import { Canvas } from "@react-three/fiber";
import { EffectComposer, N8AO } from "@react-three/postprocessing";
import { useControls, folder, Leva } from "leva";
import {
  buildCity,
  CityScene,
  Hero,
  WALL_SLOTS,
  ROOF_SLOTS
} from "./cityGeometry";
import { useBuildingMaterial, WindowLook } from "./buildingMaterial";
import { Instances } from "./Instances";
import { CameraRig, LabelProjector, Look, Keyframe } from "./CameraRig";
import { CHAPTERS } from "./chapters";
import "./StockholmMap.css";

const paletteOf = (look: Look): string[] => [
  ...Array.from({ length: WALL_SLOTS }, (_, i) => look[`wall${i + 1}`]),
  ...Array.from({ length: ROOF_SLOTS }, (_, i) => look[`roof${i + 1}`])
];

const windowLook = (look: Look): WindowLook => ({
  windows: look.windows,
  glass: look.glass,
  floorHeight: look.floorHeight,
  bayWidth: look.bayWidth
});

// Unit-sized shapes sitting on y = 0, scaled per instance.
const unitBox = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
const treeTrunk = new THREE.CylinderGeometry(0.35, 0.45, 3.2, 5).translate(
  0,
  1.6,
  0
);
const treeCanopy = new THREE.IcosahedronGeometry(3.4, 1).translate(0, 5.8, 0);

const HeroBuilding = ({
  hero,
  palette,
  look
}: {
  hero: Hero;
  palette: string[];
  look: Look;
}) => {
  const mat = useBuildingMaterial(
    palette,
    windowLook(look),
    look.glaze ? hero.color : undefined
  );
  return (
    <group>
      <mesh geometry={hero.geometry} material={mat} castShadow receiveShadow />
      {look.pins && (
        <group position={[hero.center[0], hero.height + 4, hero.center[1]]}>
          <mesh position={[0, 30, 0]}>
            <cylinderGeometry args={[0.8, 0.8, 60, 6]} />
            <meshBasicMaterial color={hero.color} />
          </mesh>
          <mesh position={[0, 64, 0]}>
            <octahedronGeometry args={[7, 0]} />
            <meshBasicMaterial color={hero.color} />
          </mesh>
        </group>
      )}
    </group>
  );
};

const City = ({ city, look }: { city: CityScene; look: Look }) => {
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
        <meshLambertMaterial color={look.roads} />
      </mesh>
      {look.markings && (
        <mesh geometry={city.markings} receiveShadow>
          <meshLambertMaterial color={look.marking} />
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
      {city.heroes.map(h => (
        <HeroBuilding key={h.id} hero={h} palette={palette} look={look} />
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
      }
    }),
    Ground: folder({
      background: "#E9E7E2",
      land: "#E6E3DD",
      water: "#5FB4E8",
      green: "#7CC24A",
      roads: "#8E9297",
      marking: "#FFFFFF",
      markings: { value: true, label: "lane markings" },
      paths: "#F1EEE8"
    }),
    Buildings: folder({
      wall1: "#F5F4F0",
      wall2: "#ECEAE5",
      wall3: "#E2E0DB",
      wall4: "#F3EEE4",
      wall5: "#DCDFE2",
      wall6: "#EFE7D8",
      wall7: "#E9E9E9",
      wall8: "#D8D3C9",
      roof1: "#F7F6F3",
      roof2: "#D5D8DB",
      roof3: "#C8CCD0",
      roof4: "#E4DED2",
      windows: true,
      glass: "#8FC3E6",
      floorHeight: {
        value: 3.4,
        min: 2.5,
        max: 5,
        step: 0.1,
        label: "floor (m)"
      },
      bayWidth: {
        value: 2.8,
        min: 1.5,
        max: 6,
        step: 0.1,
        label: "window (m)"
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
      sun: { value: 2.4, min: 0, max: 5, step: 0.05 },
      ambient: { value: 1.15, min: 0, max: 4, step: 0.05 },
      sunAzimuth: {
        value: 330,
        min: 0,
        max: 360,
        step: 1,
        label: "sun turn (°)"
      },
      sunElevation: {
        value: 48,
        min: 5,
        max: 89,
        step: 1,
        label: "sun height (°)"
      },
      skyLight: "#ffffff",
      groundLight: "#b5b8ad"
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
            {look.ao && (
              <EffectComposer multisampling={4} enableNormalPass={false}>
                <N8AO
                  aoRadius={6}
                  distanceFalloff={1.5}
                  intensity={look.aoStrength}
                  quality="medium"
                  halfRes
                />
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
