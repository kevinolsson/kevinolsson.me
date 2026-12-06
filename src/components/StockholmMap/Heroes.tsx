import React from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { useControls } from "leva";
import {
  CityBuilding,
  CityData,
  Hero,
  hash,
  normalizePolygon,
  pointInPolygon,
  signedArea,
  PARAPET
} from "./cityGeometry";
import { useBuildingMaterial } from "./buildingMaterial";
import { Look } from "./CameraRig";
import { Nav } from "./nav";
import {
  anims,
  HeroAnim,
  HeroPin,
  spring,
  targetAt,
  chase,
  windowLook
} from "./heroShared";

export { windowLook };
import { ComeOnHero } from "./ComeOnHero";
import { UbiquitiHero } from "./UbiquitiHero";
import { PamindHero } from "./PamindHero";
import {
  HandelsbankenExtras,
  handelsbankenRemap,
  useHandelsbankenControls
} from "./HandelsbankenHero";

/*
 * The workplace buildings (heroes), their pins and their HTML labels.
 * Stop i on the timeline is hero i - 1 (stop 0 is the overview).
 *
 * Each hero has a build progress p (0 plain, 1 built). Its target comes from the timeline
 * (1 parked at the hero's stop, 0 away from it) and p chases it at a limited speed, so a fast
 * scrub still plays the animation. Along p: extra floors stack on, the brand color fills the
 * facade bottom to top, the pin drops away and the rooftop sign pops up, then the roof details
 * pop in. Leaving plays the same steps backwards.
 */

const MAX_FLOORS = 8;
// Where each step happens along the build progress p.
const FLOORS_END = 0.3;
const GLAZE_FROM = 0.3;
const GLAZE_TO = 0.7;
const SIGN_AT = 0.72;
const DETAILS_FROM = 0.78;
const DETAILS_TO = 0.96;
// spring slots: one per extra floor, then the sign, then the pin
const SIGN = MAX_FLOORS;
const PIN = MAX_FLOORS + 1;
const SLOTS = MAX_FLOORS + 2;
const SIGN_DEPTH = 0.6;
const INK = "#1d1d1b";
const SIGN_FONT =
  'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

const useHeroControls = () =>
  useControls("Heroes", {
    extraFloors: {
      value: 2,
      min: 0,
      max: MAX_FLOORS,
      step: 1,
      label: "extra floors"
    },
    buildTime: { value: 1.2, min: 0.2, max: 5, step: 0.1, label: "build (s)" },
    downTime: {
      value: 0.9,
      min: 0.2,
      max: 5,
      step: 0.1,
      label: "take down (s)"
    },
    hold: {
      value: 0.05,
      min: 0,
      max: 0.4,
      step: 0.01,
      label: "built from trip"
    },
    leave: {
      value: 0.3,
      min: 0.02,
      max: 1,
      step: 0.01,
      label: "comes down over"
    },
    arrive: {
      value: 0.35,
      min: 0.02,
      max: 1,
      step: 0.01,
      label: "builds up over"
    },
    bounce: { value: 0.6, min: 0, max: 1, step: 0.05, label: "pop bounce" },
    popSpeed: {
      value: 2.5,
      min: 0.5,
      max: 8,
      step: 0.1,
      label: "pop speed (Hz)"
    },
    fillByFloor: { value: true, label: "fill by floor" },
    sign: { value: true, label: "sign" },
    signSize: {
      value: 10,
      min: 3,
      max: 24,
      step: 0.5,
      label: "sign size (m)"
    },
    signStyle: {
      value: "brand",
      options: ["brand", "white"],
      label: "sign style"
    },
    signFaces: {
      value: "facade",
      options: ["facade", "camera"],
      label: "sign faces"
    },
    details: { value: true, label: "roof details" },
    hidePin: { value: true, label: "hide pin when built" }
  });
type HeroConfig = ReturnType<typeof useHeroControls>;

// Shared unit boxes: centered (sign) and standing on y = 0 (roof details).
interface Shapes {
  box: THREE.BoxGeometry;
  unitBox: THREE.BoxGeometry;
}

// Scratch objects for per-frame matrix work.
const UP = new THREE.Vector3(0, 1, 0);
const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpP = new THREE.Vector3();
const tmpS = new THREE.Vector3();

// White text on dark brand colors, ink on light ones.
const textOn = (bg: string) => {
  const c = new THREE.Color(bg);
  const lum = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  return 1.05 / (lum + 0.05) >= 3 ? "#ffffff" : INK;
};

// The company name on a framed panel. Returns the texture and the panel's width / height.
const makeSignTexture = (name: string, color: string, style: string) => {
  const H = 256;
  const font = `800 ${Math.round(H * 0.58)}px ${SIGN_FONT}`;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  ctx.font = font;
  const W = Math.ceil(ctx.measureText(name).width + H * 0.7);
  canvas.width = W;
  canvas.height = H;
  const white = style === "white";
  const border = Math.round(H * 0.07);
  ctx.fillStyle = white ? color : "#ffffff";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = white ? "#ffffff" : color;
  ctx.fillRect(border, border, W - border * 2, H - border * 2);
  // resizing the canvas reset the font
  ctx.font = font;
  ctx.textAlign = "center";
  ctx.fillStyle = white ? color : textOn(color);
  const cap = ctx.measureText("H").actualBoundingBoxAscent;
  ctx.fillText(name, W / 2, (H + cap) / 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return { texture, aspect: W / H };
};

interface SignSpot {
  x: number;
  z: number;
  rot: number;
  w: number;
  h: number;
}

// Sign spot: on the roof just behind the facade that faces the camera most, centered along it.
const signSpot = (
  b: CityBuilding,
  azimuth: number,
  faceCamera: boolean,
  size: number,
  aspect: number
): SignSpot => {
  const { outer, holes } = normalizePolygon(b.r);
  const cx = Math.sin(azimuth);
  const cz = Math.cos(azimuth);
  // a wall this long fits the sign at full size
  const fits = (size * aspect) / 0.9;
  let best = -Infinity;
  let k = 0;
  for (let i = 0; i < outer.length; i++) {
    const p = outer[i];
    const q = outer[(i + 1) % outer.length];
    const len = p.distanceTo(q);
    if (len < 0.05) continue;
    // the outward wall normal in scene space is (dy, dx) / len (see addWalls); prefer walls that fit
    const score =
      (((q.y - p.y) * cx + (q.x - p.x) * cz) / len) * Math.min(1, len / fits);
    if (score > best) {
      best = score;
      k = i;
    }
  }
  const p = outer[k];
  const q = outer[(k + 1) % outer.length];
  const len = Math.max(p.distanceTo(q), 0.05);
  const nx = (q.y - p.y) / len;
  const nz = (q.x - p.x) / len;
  // step in from the middle of that wall until we are on the roof (map y is scene -z)
  let x = (p.x + q.x) / 2;
  let y = (p.y + q.y) / 2;
  const back = [3, 1.5, 6, 10].find(s =>
    pointInPolygon(x - nx * s, y + nz * s, outer, holes)
  );
  if (back !== undefined) {
    x -= nx * back;
    y += nz * back;
  } else {
    x = outer.reduce((acc, o) => acc + o.x, 0) / outer.length;
    y = outer.reduce((acc, o) => acc + o.y, 0) / outer.length;
  }
  const w = Math.min(size * aspect, len * 0.9);
  return {
    x,
    z: -y,
    rot: faceCamera ? azimuth : Math.atan2(nx, nz),
    w,
    h: w / aspect
  };
};

/*
 * The roof units and solar rows the city puts on this roof (same picks as roofProps in
 * cityGeometry), so they can pop back in on top of the built-up hero. Skips the sign's spot.
 * 7 floats each: x, z, sizeX, sizeY, sizeZ, rotation, solar (0 or 1).
 */
const heroRoofProps = (
  b: CityBuilding,
  i: number,
  sign: SignSpot | null
): Float32Array => {
  const out: number[] = [];
  if (!b.ri?.length) return new Float32Array(0);
  const { outer, holes } = normalizePolygon(b.ri[0]);
  const area = Math.abs(signedArea(outer));
  if (area < 120) return new Float32Array(0);
  const free = (x: number, y: number) => {
    if (!sign) return true;
    const rx = x - sign.x;
    const rz = -y - sign.z;
    const c = Math.cos(sign.rot);
    const s = Math.sin(sign.rot);
    return (
      Math.abs(rx * c - rz * s) > sign.w / 2 + 2 ||
      Math.abs(rx * s + rz * c) > 3
    );
  };
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  outer.forEach(p => {
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  });
  let angle = 0;
  let longest = 0;
  for (let k = 0; k < outer.length; k++) {
    const p = outer[k];
    const q = outer[(k + 1) % outer.length];
    const len = Math.hypot(q.x - p.x, q.y - p.y);
    if (len > longest) {
      longest = len;
      angle = Math.atan2(q.y - p.y, q.x - p.x);
    }
  }
  const n = Math.min(5, Math.floor(area / 260) + 1);
  let salt = 30;
  for (let k = 0; k < n; k++) {
    for (let tries = 0; tries < 8; tries++) {
      const x = x0 + (x1 - x0) * hash(i, salt++);
      const y = y0 + (y1 - y0) * hash(i, salt++);
      if (!pointInPolygon(x, y, outer, holes)) continue;
      const sx = 1.6 + hash(i, salt++) * 2.6;
      const sy = 1.2 + hash(i, salt++) * 1.2;
      const sz = 1.4 + hash(i, salt++) * 1.8;
      if (free(x, y)) out.push(x, -y, sx, sy, sz, angle, 0);
      break;
    }
  }
  if (area > 500 && hash(i, 5) < 0.35) {
    const cx = x0 + (x1 - x0) * (0.3 + hash(i, 6) * 0.4);
    const cy = y0 + (y1 - y0) * (0.3 + hash(i, 7) * 0.4);
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    const cols = 4 + Math.floor(hash(i, 8) * 6);
    const rows = 2 + Math.floor(hash(i, 9) * 4);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const u = (c - (cols - 1) / 2) * 2.2;
        const v = (r - (rows - 1) / 2) * 1.6;
        const x = cx + u * ca - v * sa;
        const y = cy + u * sa + v * ca;
        if (!pointInPolygon(x, y, outer, holes) || !free(x, y)) continue;
        out.push(x, -y, 1.9, 0.35, 1.2, angle, 1);
      }
    }
  }
  return new Float32Array(out);
};

const HeroBuilding = ({
  hero,
  stop,
  building,
  palette,
  look,
  cfg,
  shapes,
  navRef,
  plain = false,
  buildTime,
  extraFloors,
  remap,
  pinUntil
}: {
  hero: Hero;
  stop: number;
  building: CityBuilding;
  palette: string[];
  look: Look;
  cfg: HeroConfig;
  shapes: Shapes;
  navRef: React.RefObject<Nav>;
  // no rooftop sign or roof units: the hero brings its own roof
  plain?: boolean;
  // its own build time (s), instead of the shared one
  buildTime?: number;
  // its own number of extra floors
  extraFloors?: number;
  // its own timing: maps the build progress onto the shared steps (floors, color, pin)
  remap?: (p: number) => number;
  // its own moment (build progress) for the pin to drop away
  pinUntil?: number;
}) => {
  const showSign = cfg.sign && !plain;
  // the brand color is always set; how much of it shows is driven per frame below
  const mat = useBuildingMaterial(palette, windowLook(look), hero.color);
  const grow = React.useRef<THREE.Group>(null);
  const signRef = React.useRef<THREE.Group>(null);
  const pinRef = React.useRef<THREE.Group>(null);
  const detailsRef = React.useRef<THREE.InstancedMesh>(null);

  const base = building.mh;
  const roof = Math.max(building.mh + 0.5, building.h);
  const parapet = building.ri?.length ? PARAPET : 0;

  const anim = React.useMemo<HeroAnim>(() => {
    const x = new Float32Array(SLOTS);
    x[PIN] = 1;
    return { p: 0, x, v: new Float32Array(SLOTS), top: roof, pin: 1 };
  }, [roof]);
  React.useEffect(() => {
    anims.set(hero, anim);
    return () => {
      anims.delete(hero);
    };
  }, [hero, anim]);

  const sign = React.useMemo(
    () => makeSignTexture(hero.name, hero.color, cfg.signStyle),
    [hero.name, hero.color, cfg.signStyle]
  );
  React.useEffect(() => () => sign.texture.dispose(), [sign]);
  const signMats = React.useMemo(() => {
    const face = new THREE.MeshBasicMaterial({
      map: sign.texture,
      toneMapped: false
    });
    const frame = new THREE.MeshLambertMaterial({ color: "#ffffff" });
    // box faces: +x, -x, +y, -y, +z (front), -z
    return { face, frame, panel: [frame, frame, frame, frame, face, frame] };
  }, [sign]);
  React.useEffect(
    () => () => {
      signMats.face.dispose();
      signMats.frame.dispose();
    },
    [signMats]
  );

  const az = THREE.MathUtils.degToRad(look.azimuth);
  const spot = React.useMemo(
    () =>
      signSpot(
        building,
        az,
        cfg.signFaces === "camera",
        cfg.signSize,
        sign.aspect
      ),
    [building, az, cfg.signFaces, cfg.signSize, sign.aspect]
  );
  const leg = Math.max(1.6, spot.h * 0.18);

  const props = React.useMemo(
    () => heroRoofProps(building, hero.building, showSign ? spot : null),
    [building, hero.building, showSign, spot]
  );
  const count = props.length / 7;
  const pops = React.useMemo(
    () => ({
      x: new Float32Array(props.length / 7),
      v: new Float32Array(props.length / 7),
      shown: true
    }),
    [props]
  );
  React.useLayoutEffect(() => {
    const dm = detailsRef.current;
    if (!dm) return;
    const unit = new THREE.Color(look.roofUnit);
    const solar = new THREE.Color(look.solar);
    for (let j = 0; j < count; j++)
      dm.setColorAt(j, props[j * 7 + 6] ? solar : unit);
    if (dm.instanceColor) dm.instanceColor.needsUpdate = true;
  }, [props, count, look.roofUnit, look.solar]);

  // before the default priority, so the labels read this frame's heights
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    const target = targetAt(navRef.current, stop, cfg);
    anim.p = chase(
      anim.p,
      target,
      dt,
      buildTime ?? cfg.buildTime,
      cfg.downTime,
      navRef.current,
      stop
    );
    const p = remap ? remap(anim.p) : anim.p;
    const x = anim.x;
    const v = anim.v;
    const w = Math.PI * 2 * cfg.popSpeed;
    const zeta = 1 - cfg.bounce * 0.8;

    // extra floors stack on one at a time; the mesh grows in y from its base
    const n = Math.min(extraFloors ?? cfg.extraFloors, MAX_FLOORS);
    let floors = 0;
    for (let k = 0; k < MAX_FLOORS; k++) {
      const on = k < n && p > (FLOORS_END * k) / n + 0.001;
      spring(x, v, k, on ? 1 : 0, dt, w, zeta);
      floors += x[k];
    }
    const fh = look.floorHeight;
    const top = roof + Math.max(floors, 0) * fh;
    if (grow.current) grow.current.scale.y = (top - base) / (roof - base);

    // brand color fills the facade bottom to top (drains top to bottom on the way back)
    const u = mat.userData.uniforms;
    const fill = THREE.MathUtils.clamp(
      (p - GLAZE_FROM) / (GLAZE_TO - GLAZE_FROM),
      0,
      1
    );
    if (!look.glaze || fill <= 0) {
      u.uUseOverride.value = 0;
    } else {
      u.uUseOverride.value = 1;
      const full = roof + n * fh + parapet;
      if (fill >= 1) {
        u.uGlazeY.value = 1e6;
      } else if (cfg.fillByFloor) {
        // whole floors at a time, on the same floor grid as the windows
        const k0 = Math.floor(base / fh);
        const levels = Math.ceil(full / fh) - k0;
        u.uGlazeY.value =
          (k0 + Math.min(levels, 1 + Math.floor(fill * levels))) * fh;
      } else {
        u.uGlazeY.value = base + fill * (full - base);
      }
    }

    // the sign pops up as the pin drops away
    spring(x, v, SIGN, showSign && p >= SIGN_AT ? 1 : 0, dt, w, zeta);
    const sg = signRef.current;
    if (sg) {
      const s = Math.max(x[SIGN], 0);
      sg.visible = s > 0.001;
      sg.scale.setScalar(Math.max(s, 0.001));
      sg.position.y = top;
    }
    const pinGone = pinUntil !== undefined ? anim.p >= pinUntil : p >= SIGN_AT;
    spring(x, v, PIN, cfg.hidePin && pinGone ? 0 : 1, dt, w, zeta);
    anim.pin = Math.max(x[PIN], 0);
    anim.top = top;
    const pg = pinRef.current;
    if (pg) {
      pg.visible = anim.pin > 0.001;
      pg.scale.setScalar(Math.max(anim.pin, 0.001));
      pg.position.y = top + 4;
    }

    // roof details pop in last, one after another, and ride on the roof
    const dm = detailsRef.current;
    if (dm) {
      const on = look.roofDetails && cfg.details && !plain && n > 0;
      let any = false;
      for (let j = 0; j < count; j++) {
        const at =
          DETAILS_FROM +
          ((DETAILS_TO - DETAILS_FROM) * j) / Math.max(count - 1, 1);
        spring(pops.x, pops.v, j, on && p >= at ? 1 : 0, dt, w, zeta);
        const s = Math.max(pops.x[j], 0);
        if (s > 0.001) any = true;
        const o = j * 7;
        tmpP.set(props[o], top, props[o + 1]);
        tmpQ.setFromAxisAngle(UP, props[o + 5]);
        tmpS.set(props[o + 2] * s, props[o + 3] * s, props[o + 4] * s);
        dm.setMatrixAt(j, tmpM.compose(tmpP, tmpQ, tmpS));
      }
      if (any || pops.shown) dm.instanceMatrix.needsUpdate = true;
      pops.shown = any;
      dm.visible = any;
    }
  }, -1);

  return (
    <group>
      <group ref={grow} position={[0, base, 0]}>
        <mesh
          geometry={hero.geometry}
          material={mat}
          position={[0, -base, 0]}
          castShadow
          receiveShadow
        />
      </group>
      {count > 0 && (
        <instancedMesh
          key={count}
          ref={detailsRef}
          args={[shapes.unitBox, undefined, count]}
          frustumCulled={false}
          visible={false}
          castShadow
          receiveShadow
        >
          <meshLambertMaterial />
        </instancedMesh>
      )}
      <group
        ref={signRef}
        position={[spot.x, roof, spot.z]}
        rotation-y={spot.rot}
        visible={false}
      >
        <mesh
          geometry={shapes.box}
          material={signMats.panel}
          position={[0, leg + spot.h / 2, 0]}
          scale={[spot.w, spot.h, SIGN_DEPTH]}
          castShadow
        />
        <mesh
          geometry={shapes.box}
          material={signMats.frame}
          position={[-spot.w * 0.3, leg / 2, 0]}
          scale={[0.5, leg, 0.4]}
          castShadow
        />
        <mesh
          geometry={shapes.box}
          material={signMats.frame}
          position={[spot.w * 0.3, leg / 2, 0]}
          scale={[0.5, leg, 0.4]}
          castShadow
        />
      </group>
      {look.pins && (
        <HeroPin
          ref={pinRef}
          color={hero.color}
          position={[hero.center[0], roof + 4, hero.center[1]]}
        />
      )}
    </group>
  );
};

export const Heroes = ({
  data,
  heroes,
  palette,
  look,
  // where the camera is, read in useFrame
  navRef
}: {
  data: CityData;
  heroes: Hero[];
  palette: string[];
  look: Look;
  navRef: React.RefObject<Nav>;
}) => {
  const cfg = useHeroControls();
  const hb = useHandelsbankenControls();
  const shapes = React.useMemo<Shapes>(
    () => ({
      box: new THREE.BoxGeometry(1, 1, 1),
      unitBox: new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
    }),
    []
  );
  React.useEffect(
    () => () => {
      shapes.box.dispose();
      shapes.unitBox.dispose();
    },
    [shapes]
  );
  return (
    <group>
      {heroes.map((h, i) =>
        h.id === "comeon" ? (
          <ComeOnHero
            key={h.id}
            hero={h}
            stop={i + 1}
            building={data.buildings[h.building]}
            buildings={data.buildings}
            palette={palette}
            look={look}
            timeline={cfg}
            navRef={navRef}
          />
        ) : h.id === "pamind" ? (
          <PamindHero
            key={h.id}
            hero={h}
            stop={i + 1}
            building={data.buildings[h.building]}
            buildings={data.buildings}
            palette={palette}
            look={look}
            timeline={cfg}
            navRef={navRef}
          />
        ) : h.id === "ubiquiti" ? (
          <UbiquitiHero
            key={h.id}
            hero={h}
            stop={i + 1}
            building={data.buildings[h.building]}
            palette={palette}
            look={look}
            timeline={cfg}
            navRef={navRef}
          />
        ) : h.id === "handelsbanken" ? (
          <group key={h.id}>
            <HeroBuilding
              hero={h}
              stop={i + 1}
              building={data.buildings[h.building]}
              palette={palette}
              look={look}
              cfg={cfg}
              shapes={shapes}
              navRef={navRef}
              plain
              buildTime={hb.buildTime}
              extraFloors={hb.floors}
              remap={handelsbankenRemap}
              pinUntil={0.02}
            />
            <HandelsbankenExtras
              hero={h}
              building={data.buildings[h.building]}
              look={look}
              c={hb}
            />
          </group>
        ) : (
          <HeroBuilding
            key={h.id}
            hero={h}
            stop={i + 1}
            building={data.buildings[h.building]}
            palette={palette}
            look={look}
            cfg={cfg}
            shapes={shapes}
            navRef={navRef}
          />
        )
      )}
    </group>
  );
};

// Moves plain HTML labels to the top of each pin; they shrink away with the pin.
export const LabelProjector = ({
  heroes,
  labelRefs,
  enabled,
  screen
}: {
  heroes: Hero[];
  labelRefs: React.RefObject<(HTMLDivElement | null)[]>;
  enabled: boolean;
  // where each workplace is on screen (x, y per hero, in px), for picking one by pointer
  screen?: React.RefObject<number[]>;
}) => {
  const { camera, size } = useThree();
  const v = React.useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    for (let i = 0; i < heroes.length; i++) {
      const h = heroes[i];
      if (screen?.current) {
        v.set(h.center[0], h.height, h.center[1]).project(camera);
        screen.current[2 * i] = (v.x * 0.5 + 0.5) * size.width;
        screen.current[2 * i + 1] = (-v.y * 0.5 + 0.5) * size.height;
      }
      const el = labelRefs.current?.[i];
      if (!el) continue;
      const a = anims.get(h);
      const pin = a ? a.pin : 1;
      if (!enabled || pin < 0.02) {
        el.style.display = "none";
        continue;
      }
      v.set(h.center[0], (a ? a.top : h.height) + 4 + 78 * pin, h.center[1]);
      v.project(camera);
      const x = (v.x * 0.5 + 0.5) * size.width;
      const y = (-v.y * 0.5 + 0.5) * size.height;
      const inside =
        x > -100 && x < size.width + 100 && y > -40 && y < size.height + 40;
      el.style.display = inside ? "block" : "none";
      el.style.transformOrigin = "50% 100%";
      el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%) scale(${pin})`;
    }
  });
  return null;
};
