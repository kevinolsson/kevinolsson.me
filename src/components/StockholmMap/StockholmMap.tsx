import React from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { EffectComposer, N8AO, TiltShift2 } from "@react-three/postprocessing";
import { WhipBlur } from "./WhipBlur";
import { RoutePops } from "./RoutePops";
import { flightCtx, tripSeconds } from "./flight";
import { useControls, folder, button, Leva } from "leva";
import {
  CityData,
  CityScene,
  Hero,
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
  LifeClockDriver,
  motion,
  useReducedMotion
} from "./lifeClock";
import { CHAPTERS } from "./chapters";
import { createNav, Leg, Nav, placeOf, tourLegs } from "./nav";
import { resetControls } from "./levaDefaults";
import { loadCityText, MapPoster, posterReady } from "./MapPoster";
import { loadCity } from "./cityLoader";
import { DuskDriver, DuskSky } from "./Dusk";
import { duskLook, duskUniforms } from "./dusk";
import "./StockholmMap.css";

const paletteOf = (look: Look): string[] => [
  ...Array.from({ length: WALL_SLOTS }, (_, i) => look[`wall${i + 1}`]),
  ...Array.from({ length: ROOF_SLOTS }, (_, i) => look[`roof${i + 1}`])
];

// Unit-sized shapes sitting on y = 0, scaled per instance.
const unitBox = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
// open ended: the top sits inside the canopy, the bottom on the ground
const treeTrunk = new THREE.CylinderGeometry(
  0.35,
  0.45,
  3.2,
  5,
  1,
  true
).translate(0, 1.6, 0);
const treeCanopy = new THREE.IcosahedronGeometry(3.4, 1).translate(0, 5.8, 0);

// How close the camera is to a workplace on a trip: 0 at the overview, 1 at a workplace.
const zoomOf = (v: { from: number; to: number; u: number }) =>
  v.from === v.to
    ? v.from
      ? 1
      : 0
    : v.from && v.to
      ? 1
      : v.from
        ? 1 - v.u
        : v.u;

// Calls onDrawn once the map's first frame is on screen (the second frame starts after it).
const FirstFrame = ({ onDrawn }: { onDrawn: () => void }) => {
  const n = React.useRef(0);
  useFrame(() => {
    n.current++;
    if (n.current === 2) {
      performance.mark("sm:first-frame");
      onDrawn();
    }
  });
  return null;
};

// Compiles the scene's shaders off the main thread (where the browser can) before the first frame,
// then calls onWarm. Mounted last, so the whole scene is in place.
const Warmup = ({ onWarm }: { onWarm: () => void }) => {
  const { gl, scene, camera } = useThree();
  React.useEffect(() => {
    let live = true;
    gl.compileAsync(scene, camera)
      .catch(() => {})
      .finally(() => {
        if (live) onWarm();
      });
    return () => {
      live = false;
    };
  }, [gl, scene, camera]);
  return null;
};

// Memoized: zooming re-renders the page every frame, the city only needs new props.
const City = React.memo(function City({
  city,
  data,
  look,
  navRef
}: {
  city: CityScene;
  data: CityData;
  look: Look;
  navRef: React.RefObject<Nav>;
}) {
  const b = city.bounds;
  const palette = paletteOf(look);
  const buildingMat = useBuildingMaterial(palette, windowLook(look));
  return (
    <group>
      {/* the sky light: the Light folder's by day, lavender over warm ground at dusk (Dusk.tsx) */}
      <DuskSky
        sky={look.skyLight}
        ground={look.groundLight}
        ambient={look.ambient}
        background={look.background}
      />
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
      <Streets data={data} heroes={city.heroes} baked={city.streets} />
      <Life data={data} />
      <Boats data={data} />
      <Railway data={data} />
      <Landmarks data={data} />
      <Bridges data={data} outline={city.bridgeOutline} />
      <Heroes
        data={data}
        heroes={city.heroes}
        palette={palette}
        look={look}
        navRef={navRef}
      />
    </group>
  );
});

/*
 * On its own page (/lab/stockholm) the map has its own controls: Play, the zoom slider, the
 * chips, the arrow keys, the scroll wheel and the Tweak panel. Embedded in the site it's just the
 * picture: the page tells it where to be (`place`: a workplace's id from chapters.ts, or
 * "overview") or to tour all of them slowly on its own (`tour`), and the page scrolls normally
 * over it. Tweak still opens there with ?tweak in the address.
 */
export interface StockholmMapProps {
  embedded?: boolean;
  place?: string;
  tour?: boolean;
  // the dusk look (the site's dark mode); left out, the Dusk folder's mode decides
  dusk?: boolean;
}

// Is the page in dark mode (ThemeProvider's .dark on <html>)? Follows it live.
const useDarkPage = () => {
  const read = () =>
    typeof document !== "undefined" &&
    document.documentElement.classList.contains("dark");
  const [dark, setDark] = React.useState(read);
  React.useEffect(() => {
    const o = new MutationObserver(() => setDark(read()));
    o.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"]
    });
    return () => o.disconnect();
  }, []);
  return dark;
};
// seconds the embedded tour rests at each place
const TOUR_PAUSE = 6;

export const StockholmMap = ({
  embedded = false,
  place = "overview",
  tour = false,
  dusk: duskProp
}: StockholmMapProps = {}): React.JSX.Element => {
  const [city, setCity] = React.useState<CityScene | null>(null);
  const [data, setData] = React.useState<CityData | null>(null);
  const clock = React.useMemo(createLifeClock, []);
  const [loadMsg, setLoadMsg] = React.useState("Loading the map…");
  // the blurred overview poster: on until the map's first frame, then it fades out
  const [drawn, setDrawn] = React.useState(false);
  // the shaders compiled: the map starts drawing
  const [warm, setWarm] = React.useState(false);
  const [posterDone, setPosterDone] = React.useState(false);
  // where the camera is (see nav.ts); tRef is the trip travelled, for the timelapse clock
  const navRef = React.useRef<Nav>(createNav());
  const tRef = React.useRef(0);
  // life and the sun move in steps while a trip plays
  const stepping = React.useCallback(() => navRef.current.auto, []);
  const labelRefs = React.useRef<(HTMLDivElement | null)[]>([]);
  // each workplace's place on screen, for zooming in on the one under the pointer
  const screenRef = React.useRef<number[]>([]);
  // The trip for the timeline: React only hears when the places or the nearest one change; the
  // slider follows every step directly (a re-render per animation frame made trips stutter).
  const [view, setView] = React.useState({ from: 0, to: 0, u: 0 });
  const sliderRef = React.useRef<HTMLInputElement>(null);
  const [playing, setPlaying] = React.useState(false);
  // prefers-reduced-motion, live: trips cut, no tour or drift, life and the heroes hold still
  const reduced = useReducedMotion();

  // The data is fetched once (MapPoster starts it early) and built once, in a worker
  // (cityLoader.ts); mounting the map holds up the page a moment, so only once the poster shows.
  React.useEffect(() => {
    let cancelled = false;
    loadCityText()
      .then(() => {
        if (!cancelled) setLoadMsg("Building the city…");
      })
      .catch(() => {});
    Promise.all([loadCity(), posterReady()])
      .then(([{ data: d, scene }]) => {
        if (cancelled) return;
        setData(d);
        setCity(scene);
      })
      .catch(e => {
        if (!cancelled) setLoadMsg("Could not load the map: " + e.message);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const look: Look = useControls({
    "reset to defaults": button(resetControls),
    Camera: folder({
      azimuth: { value: 7, min: -180, max: 180, step: 1, label: "turn (°)" },
      elevation: { value: 35, min: 15, max: 75, step: 0.5, label: "tilt (°)" },
      overviewHeight: {
        value: 650,
        min: 200,
        max: 9000,
        step: 50,
        label: "overview zoom (m)"
      },
      overviewX: {
        value: 233,
        min: -3000,
        max: 3000,
        step: 10,
        label: "overview x"
      },
      overviewZ: {
        value: 89,
        min: -3000,
        max: 3000,
        step: 10,
        label: "overview z"
      },
      // resting on the overview, the camera drifts slowly round a loop: toward ComeOn, toward
      // Handelsbanken, back to the middle, and again (CameraRig)
      drift: { value: true, label: "overview drift" },
      driftLoop: {
        value: 180,
        min: 30,
        max: 600,
        step: 5,
        label: "drift loop (s)"
      },
      driftReach: {
        value: 0.65,
        min: 0,
        max: 1,
        step: 0.05,
        label: "drift reach (share of the way)"
      },
      stopHeight: {
        value: 300,
        min: 120,
        max: 2000,
        step: 10,
        label: "stop zoom (m)"
      },
      // workplaces dialled in on their own (the rest use the stop zoom)
      comeonHeight: {
        value: 180,
        min: 60,
        max: 2000,
        step: 10,
        label: "ComeOn zoom (m)"
      },
      handelsbankenHeight: {
        value: 250,
        min: 60,
        max: 2000,
        step: 10,
        label: "Handelsbanken zoom (m)"
      },
      pamindHeight: {
        value: 190,
        min: 60,
        max: 2000,
        step: 10,
        label: "Påmind zoom (m)"
      },
      ubiquitiHeight: {
        value: 180,
        min: 60,
        max: 2000,
        step: 10,
        label: "Ubiquiti zoom (m)"
      },
      // a workplace can have its own turn and tilt too (the rest use the camera's)
      ubiquitiTurn: {
        value: -1,
        min: -180,
        max: 180,
        step: 1,
        label: "Ubiquiti turn (°)"
      },
      ubiquitiTilt: {
        value: 31,
        min: 15,
        max: 75,
        step: 0.5,
        label: "Ubiquiti tilt (°)"
      },
      pamindTurn: {
        value: -20,
        min: -180,
        max: 180,
        step: 1,
        label: "Påmind turn (°)"
      },
      // the giant P is tall: aim this far past its foot, so the whole P sits mid-screen
      pamindAim: {
        value: 30,
        min: -100,
        max: 200,
        step: 5,
        label: "Påmind aim past (m)"
      },
      zoomTime: {
        value: 2.2,
        min: 0.3,
        max: 8,
        step: 0.1,
        label: "zoom in or out (s)"
      },
      flyTime: {
        value: 2.6,
        min: 0.5,
        max: 10,
        step: 0.1,
        label: "workplace to workplace (s)"
      },
      travelFps: {
        value: 9,
        min: 2,
        max: 60,
        step: 1,
        label: "timelapse steps per second"
      },
      flightArc: {
        value: 0.35,
        min: 0,
        max: 2,
        step: 0.01,
        label: "pull back on the way"
      },
      playPause: {
        value: 2.5,
        min: 0,
        max: 8,
        step: 0.1,
        label: "play pause at stop (s)"
      }
    }),
    Ground: folder({
      background: "#E9E7E2",
      // open ground is grass: a cartoon city (sidewalks, paths and roads keep their colors)
      land: "#79C744",
      water: "#4FB0E6",
      green: "#6CC13A",
      roads: "#4A4D52",
      paving: { value: "#79C744", label: "plazas" },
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
      tagColors: {
        value: 1,
        min: 0,
        max: 1,
        step: 0.05,
        label: "real colors (Central)"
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
        value: 3,
        min: 0,
        max: 8,
        step: 1,
        label: "days per trip"
      },
      sunSpread: {
        value: 70,
        min: 0,
        max: 90,
        step: 1,
        label: "spread behind us (°)"
      },
      sunLow: {
        value: 8,
        min: 2,
        max: 45,
        step: 1,
        label: "sunrise and sunset (°)"
      },
      sunHigh: {
        value: 55,
        min: 10,
        max: 85,
        step: 1,
        label: "noon (°)"
      },
      sunPunch: {
        value: 0.35,
        min: 0,
        max: 1.5,
        step: 0.05,
        label: "brighter on the way"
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
    // the workplace pins and name labels, off: the buildings speak for themselves
    Markers: folder({
      pins: false,
      labels: false,
      glaze: { value: true, label: "brand color" }
    }),
    // the dusk look (dusk.ts): golden hour for the site's dark mode, or set here; lamps and car
    // lights have theirs in the same folder (Streets, Life)
    Dusk: folder(
      {
        duskMode: {
          value: "theme",
          options: ["theme", "day", "dusk"],
          label: "mode"
        },
        duskFade: {
          value: 1,
          min: 0,
          max: 4,
          step: 0.1,
          label: "day to dusk (s)"
        },
        duskSun: { value: "#FF9A5C", label: "sun color" },
        duskSunStrength: {
          value: 2.7,
          min: 0,
          max: 6,
          step: 0.05,
          label: "sun"
        },
        duskElevation: {
          value: 13,
          min: 3,
          max: 45,
          step: 1,
          label: "sun height (°)"
        },
        duskSky: { value: "#9C9EE0", label: "sky light" },
        duskGround: { value: "#D99A7E", label: "ground light" },
        duskAmbient: {
          value: 0.95,
          min: 0,
          max: 3,
          step: 0.05,
          label: "sky light strength"
        },
        duskBackground: { value: "#D8A7B2", label: "background" },
        duskWash: {
          value: 1,
          min: 0,
          max: 1.5,
          step: 0.05,
          label: "sky wash"
        },
        litShare: {
          value: 0.16,
          min: 0,
          max: 1,
          step: 0.01,
          label: "lit windows"
        },
        litColor: { value: "#FFC56E", label: "window light" },
        windowGlow: {
          value: 0.75,
          min: 0,
          max: 3,
          step: 0.05,
          label: "window glow"
        },
        signGlow: {
          value: 0.45,
          min: 0,
          max: 3,
          step: 0.05,
          label: "sign glow"
        }
      },
      { collapsed: true }
    )
  });

  // dusk: the page's dark mode (the site passes it), or the Dusk folder's mode on its own page
  const darkPage = useDarkPage();
  const isDusk =
    duskProp ??
    (look.duskMode === "dusk" || (look.duskMode === "theme" && darkPage));
  React.useEffect(() => {
    duskLook.fade = look.duskFade;
    duskLook.sunColor.set(look.duskSun);
    duskLook.sun = look.duskSunStrength;
    duskLook.elevation = look.duskElevation;
    duskLook.sky.set(look.duskSky);
    duskLook.ground.set(look.duskGround);
    duskLook.ambient = look.duskAmbient;
    duskLook.background.set(look.duskBackground);
    duskLook.signGlow = look.signGlow;
    duskUniforms.uLitShare.value = look.litShare;
    duskUniforms.uLitColor.value.set(look.litColor);
    duskUniforms.uWinGlow.value = look.windowGlow;
  }, [
    look.duskFade,
    look.duskSun,
    look.duskSunStrength,
    look.duskElevation,
    look.duskSky,
    look.duskGround,
    look.duskAmbient,
    look.duskBackground,
    look.signGlow,
    look.litShare,
    look.litColor,
    look.windowGlow
  ]);

  const keys: Keyframe[] = React.useMemo(() => {
    if (!city) return [];
    const overview = {
      x: look.overviewX,
      z: look.overviewZ,
      h: look.overviewHeight,
      az: look.azimuth,
      el: look.elevation
    };
    const aim = (h: Hero) => {
      if (h.id !== "pamind") return [0, 0];
      const a = THREE.MathUtils.degToRad(look.pamindTurn);
      return [-Math.sin(a) * look.pamindAim, -Math.cos(a) * look.pamindAim];
    };
    const stops = city.heroes.map(h => ({
      x: h.center[0] + aim(h)[0],
      z: h.center[1] + aim(h)[1],
      az:
        h.id === "ubiquiti"
          ? look.ubiquitiTurn
          : h.id === "pamind"
            ? look.pamindTurn
            : look.azimuth,
      el: h.id === "ubiquiti" ? look.ubiquitiTilt : look.elevation,
      h:
        h.id === "comeon"
          ? look.comeonHeight
          : h.id === "handelsbanken"
            ? look.handelsbankenHeight
            : h.id === "ubiquiti"
              ? look.ubiquitiHeight
              : h.id === "pamind"
                ? look.pamindHeight
                : look.stopHeight
    }));
    return [overview, ...stops];
  }, [
    city,
    look.overviewX,
    look.overviewZ,
    look.overviewHeight,
    look.stopHeight,
    look.comeonHeight,
    look.handelsbankenHeight,
    look.ubiquitiHeight,
    look.pamindHeight,
    look.ubiquitiTurn,
    look.ubiquitiTilt,
    look.pamindTurn,
    look.pamindAim,
    look.azimuth,
    look.elevation
  ]);
  const stops = Math.max(keys.length - 1, 0);

  // The overview's slow drift: from the middle toward ComeOn, toward Handelsbanken and back,
  // driftReach of the way to each. Not on a tour (Play, or the site's Projects page): that one
  // moves on its own.
  // (from the Tweak values: the overview keyframe itself moves with the drift)
  const drift = React.useMemo(() => {
    const ox = look.overviewX;
    const oz = look.overviewZ;
    const at = (id: string) => city?.heroes.find(h => h.id === id)?.center;
    const a = at("comeon");
    const b = at("handelsbanken");
    if (!a || !b) return null;
    const r = look.driftReach;
    const toward = (c: [number, number]): [number, number] => [
      ox + (c[0] - ox) * r,
      oz + (c[1] - oz) * r
    ];
    return {
      pts: [[ox, oz], toward(a), toward(b)] as [number, number][],
      loop: look.driftLoop
    };
  }, [city, look.overviewX, look.overviewZ, look.driftReach, look.driftLoop]);

  // Moves the camera along a trip; every change also feeds the timelapse clock.
  const setNav = React.useCallback(
    (from: number, to: number, u: number, dir: number) => {
      const nav = navRef.current;
      let uu = Math.min(Math.max(u, 0), 1);
      if (nav.from === from && nav.to === to) nav.odo += Math.abs(uu - nav.u);
      // arrived: rest at the destination
      if (from !== to && uu >= 1) {
        from = to;
        uu = 0;
      }
      nav.from = from;
      nav.to = to;
      nav.u = uu;
      nav.dir = from === to ? 0 : dir;
      tRef.current = nav.odo;
      const v = { from, to, u: uu };
      if (sliderRef.current) sliderRef.current.value = String(zoomOf(v));
      setView(old =>
        old.from === from && old.to === to && old.u >= 0.5 === uu >= 0.5
          ? old
          : v
      );
    },
    []
  );

  // Runs a list of legs (go somewhere, wait), one after the other.
  const tripRaf = React.useRef(0);
  const stopTrip = React.useCallback(() => {
    cancelAnimationFrame(tripRaf.current);
    navRef.current.dir = 0;
    navRef.current.auto = false;
  }, []);
  React.useEffect(() => stopTrip, [stopTrip]);
  const runLegs = React.useCallback(
    (legs: Leg[], done?: () => void) => {
      stopTrip();
      let i = 0;
      let start = -1;
      // the trip this leg drives: from, to, and where on it the leg begins
      let from = 0;
      let to = 0;
      let u0 = 0;
      const step = (now: number) => {
        const leg = legs[i];
        if (!leg) {
          navRef.current.dir = 0;
          navRef.current.auto = false;
          done?.();
          return;
        }
        // moving on its own: the slide-show frame rate applies (not while waiting at a stop)
        navRef.current.auto = !("wait" in leg);
        if (start < 0) {
          start = now;
          if ("to" in leg) {
            const nav = navRef.current;
            if (nav.from !== nav.to && leg.to === nav.to) {
              // carry on along the trip already under way
              ({ from, to, u: u0 } = nav);
            } else if (nav.from !== nav.to && leg.to === nav.from) {
              // turn back
              from = nav.to;
              to = nav.from;
              u0 = 1 - nav.u;
            } else {
              from = placeOf(nav);
              to = leg.to;
              u0 = 0;
            }
          }
        }
        let done_ = false;
        if ("wait" in leg) {
          done_ = now - start >= leg.wait * 1000;
        } else if (from === to) {
          done_ = true;
        } else if (motion.reduced) {
          // reduced motion: cut straight to the place
          setNav(from, to, 1, 1);
          done_ = true;
        } else {
          const secs =
            from && to
              ? tripSeconds(
                  keys[from],
                  keys[to],
                  look.flyTime,
                  flightCtx.settings
                )
              : look.zoomTime;
          const ms = Math.max((1 - u0) * secs, 0.05) * 1000;
          const k = Math.min((now - start) / ms, 1);
          const e = k * k * (3 - 2 * k);
          setNav(from, to, u0 + (1 - u0) * e, 1);
          done_ = k >= 1;
        }
        if (done_) {
          i++;
          start = -1;
        }
        tripRaf.current = requestAnimationFrame(step);
      };
      tripRaf.current = requestAnimationFrame(step);
    },
    [stopTrip, setNav, look.zoomTime, look.flyTime, keys]
  );
  const goTo = React.useCallback(
    (place: number) => {
      setPlaying(false);
      runLegs([{ to: place }]);
    },
    [runLegs]
  );

  // The workplace nearest a point on screen.
  const nearestStop = React.useCallback(
    (x: number, y: number) => {
      let best = 1;
      let bestD = Infinity;
      for (let i = 0; i < stops; i++) {
        const sx = screenRef.current[2 * i];
        const sy = screenRef.current[2 * i + 1];
        if (sx === undefined) continue;
        const d = (sx - x) ** 2 + (sy - y) ** 2;
        if (d < bestD) {
          bestD = d;
          best = i + 1;
        }
      }
      return best;
    },
    [stops]
  );

  React.useEffect(() => {
    // embedded, the arrow keys belong to the page
    if (embedded) return;
    const onKey = (e: KeyboardEvent) => {
      // leave arrows alone in Tweak panel fields and other text inputs
      const el = e.target as HTMLElement;
      if (
        el.isContentEditable ||
        el.tagName === "TEXTAREA" ||
        (el.tagName === "INPUT" && (el as HTMLInputElement).type !== "range")
      )
        return;
      // the zoom slider would otherwise nudge itself and cancel the trip
      if (e.key.startsWith("Arrow")) e.preventDefault();
      const nav = navRef.current;
      const cur = nav.to || nav.from;
      if (e.key === "ArrowRight") goTo((cur % stops) + 1);
      if (e.key === "ArrowLeft") goTo(cur > 1 ? cur - 1 : stops);
      if (e.key === "ArrowUp" || e.key === "Escape") goTo(0);
      if (e.key === "ArrowDown" || e.key === "Enter") goTo(cur || 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goTo, stops, embedded]);

  // Embedded: fly to the place the page asks for, or tour every place slowly, round and round.
  React.useEffect(() => {
    if (!embedded || !city) return;
    // reduced motion: no tour, the map rests where the page puts it (the overview on Projects)
    if (tour && !reduced) {
      let alive = true;
      const loop = () => {
        if (alive)
          runLegs([...tourLegs(stops, TOUR_PAUSE), { wait: TOUR_PAUSE }], loop);
      };
      loop();
      return () => {
        alive = false;
        stopTrip();
      };
    }
    const i = CHAPTERS.findIndex(c => c.id === place);
    runLegs([{ to: Math.max(i, 0) }]);
  }, [embedded, city, tour, place, stops, runLegs, stopTrip, reduced]);
  const tweak =
    !embedded || new URLSearchParams(window.location.search).has("tweak");

  React.useEffect(() => {
    if (!playing) return;
    runLegs(tourLegs(stops, look.playPause), () => setPlaying(false));
    return stopTrip;
    // the tour is planned once, when Play is pressed
  }, [playing]);

  // how close the camera is now: read live, since the view state only changes at milestones
  const liveZoom = () => zoomOf(navRef.current);
  const here = view.u >= 0.5 ? view.to : view.from;
  // the workplace the zoom slider and the scroll wheel act on
  const focus = view.to || view.from;

  return (
    <div
      className={embedded ? "sm-layout sm-embedded" : "sm-layout"}
      style={{ background: isDusk ? look.duskBackground : look.background }}
    >
      <Leva hidden={!tweak} collapsed={false} titleBar={{ title: "Tweak" }} />
      <section
        className="sm-stage"
        onWheel={e => {
          // embedded, the wheel scrolls the page
          if (embedded) return;
          setPlaying(false);
          stopTrip();
          const nav = navRef.current;
          const dz = -e.deltaY * 0.0012;
          let stop = nav.to || nav.from;
          // from the overview, scrolling in picks the workplace under the pointer
          const zoom = liveZoom();
          if (zoom < 0.02 && dz > 0) {
            const r = e.currentTarget.getBoundingClientRect();
            stop = nearestStop(e.clientX - r.left, e.clientY - r.top);
          }
          if (!stop || (nav.from && nav.to && nav.from !== nav.to)) return;
          // scrolling is a zoom between the overview and that workplace
          const z = Math.min(Math.max(zoom + dz, 0), 1);
          if (z >= 1) setNav(stop, stop, 0, 0);
          else if (z <= 0) setNav(0, 0, 0, 0);
          else setNav(0, stop, z, dz > 0 ? 1 : -1);
        }}
      >
        {city && data && (
          <Canvas
            orthographic
            shadows="percentage"
            dpr={[1, 2]}
            gl={{ antialias: true }}
            frameloop={warm ? "always" : "never"}
          >
            <color attach="background" args={[look.background]} />
            <DuskDriver on={isDusk} />
            <FirstFrame onDrawn={() => setDrawn(true)} />
            <LifeClockDriver
              clock={clock}
              tRef={tRef}
              stepping={stepping}
              fps={look.travelFps}
            />
            <LifeClockContext.Provider value={clock}>
              <CameraRig
                keys={keys}
                navRef={navRef}
                look={look}
                castShadows={drawn}
                drift={
                  drift && {
                    ...drift,
                    on: look.drift,
                    hold: tour || playing
                  }
                }
              />
              <City city={city} data={data} look={look} navRef={navRef} />
              <RoutePops data={data} heroes={city.heroes} navRef={navRef} />
            </LifeClockContext.Provider>
            <LabelProjector
              heroes={city.heroes}
              labelRefs={labelRefs}
              enabled={look.pins && look.labels}
              screen={screenRef}
            />
            {/* the shadows and these join a frame after the first, so the map shows sooner */}
            {drawn && (look.ao || look.tiltShift) && (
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
                <WhipBlur />
              </EffectComposer>
            )}
            <Warmup onWarm={() => setWarm(true)} />
          </Canvas>
        )}
        {/* dusk's sky: a soft peach-to-lavender wash over the picture, easing in with the light */}
        <div
          className="sm-dusk-wash"
          data-on={isDusk || undefined}
          style={{ "--dusk-wash": look.duskWash } as React.CSSProperties}
        />
        {!posterDone && (
          <MapPoster
            message={loadMsg}
            gone={drawn}
            onGone={() => setPosterDone(true)}
          />
        )}
        {city && !embedded && look.pins && look.labels && (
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
        <div className="sm-timeline" hidden={embedded}>
          <button
            className="sm-play"
            onClick={() => {
              stopTrip();
              setPlaying(p => !p);
            }}
          >
            {playing ? "Pause" : "Play"}
          </button>
          <input
            type="range"
            aria-label="Zoom"
            min={0}
            max={1}
            step={0.001}
            ref={sliderRef}
            defaultValue={0}
            disabled={!focus}
            onChange={e => {
              const zoom = liveZoom();
              stopTrip();
              setPlaying(false);
              const z = parseFloat(e.target.value);
              if (z >= 1) setNav(focus, focus, 0, 0);
              else if (z <= 0) setNav(0, 0, 0, 0);
              else setNav(0, focus, z, z > zoom ? 1 : -1);
            }}
          />
          <div className="sm-chips">
            {CHAPTERS.map((c, i) => (
              <button
                key={c.id}
                className={i === here ? "sm-chip sm-on" : "sm-chip"}
                onClick={() => goTo(i)}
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
