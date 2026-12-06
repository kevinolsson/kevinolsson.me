import React from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { cameraAt, Nav } from "./nav";
import { useFlightControls } from "./flightControls";
import { flightCtx, isLongHop } from "./flight";
import { motion, useLifeClock } from "./lifeClock";
import { dusk, duskLook } from "./dusk";

export type Look = Record<string, any>;
export interface Keyframe {
  x: number;
  z: number;
  h: number;
  // the camera's turn and tilt there (°)
  az: number;
  el: number;
}

const smooth = (u: number) => u * u * (3 - 2 * u);

/*
 * The sun during a trip (z = 1 at the start, 0 at the end): a timelapse of a few days. The sun
 * always stays behind the camera, so the buildings stay lit: each day it rises low on the right,
 * passes behind us high at noon and sets low on the left, so the shadows stretch and sweep
 * around the buildings, warming toward the sunset color when low.
 * At the overview and at every stop it is exactly the dialed-in sun.
 */
const sunAt = (z: number, look: Look, camAz: number) => {
  const u = 1 - Math.min(Math.max(z, 0), 1);
  const days = look.sunTurns * smooth(u);
  // into the days just after leaving, back to the dialed sun just before arriving
  const on =
    smooth(Math.min(u / 0.12, 1)) * smooth(Math.min((1 - u) / 0.12, 1));
  const f = days - Math.floor(days);
  const day = Math.sin(Math.PI * f);
  const el = look.sunLow + (look.sunHigh - look.sunLow) * day;
  // behind the camera (its turn), from the right at sunrise to the left at sunset
  const az = camAz + look.sunSpread * (1 - 2 * f);
  // the shortest way round from the dialed sun
  const d = ((((az - look.sunAzimuth) % 360) + 540) % 360) - 180;
  return {
    az: look.sunAzimuth + d * on,
    el: Math.max(look.sunElevation + (el - look.sunElevation) * on, 2),
    warm: look.sunTurns > 0 ? look.sunsetWarmth * on * (1 - day) : 0,
    on
  };
};

/*
 * Orthographic camera following the trip between places (keys[0] is the overview, keys[i]
 * workplace i), easing into each place's turn and tilt on the way.
 * The sun moves with the view so shadows stay sharp at every zoom.
 */
export const CameraRig = React.memo(function CameraRig({
  keys,
  navRef,
  look,
  castShadows = true,
  drift = null
}: {
  keys: Keyframe[];
  navRef: React.RefObject<Nav>;
  look: Look;
  // off for the very first frame, so the map shows sooner (shadows follow a frame later)
  castShadows?: boolean;
  // the overview's slow drift: a closed loop through these points (scene x, z), once per loop s,
  // the first point the overview itself. hold: a tour is on, the drift waits where it is.
  drift?: {
    pts: [number, number][];
    loop: number;
    on: boolean;
    hold: boolean;
  } | null;
}) {
  const { camera, size } = useThree();
  const cur = React.useRef<Keyframe | null>(null);
  const sun = React.useRef<THREE.DirectionalLight>(null);
  const clock = useLifeClock();
  const sunNow = React.useRef(sunAt(1, look, look.azimuth));
  const day = React.useMemo(() => new THREE.Color(), []);
  const sunset = React.useMemo(() => new THREE.Color(), []);
  const fc = useFlightControls();
  // the heroes read the trip from these (flight.ts tripNow)
  React.useLayoutEffect(() => {
    flightCtx.keys = keys;
    flightCtx.settings = fc;
    flightCtx.flyTime = look.flyTime;
  }, [keys, fc, look.flyTime]);
  /*
   * The overview drifts: resting there, its keyframe moves along a smooth closed curve at a steady
   * pace, easing in over a few seconds. A trip freezes it where it is, so a flight starts from
   * wherever the drift had got to and the way back lands there; resting again, it carries on from
   * that spot. With reduced motion asked for, it stays put.
   */
  const curve = React.useMemo(
    () =>
      drift && drift.pts.length > 2
        ? new THREE.CatmullRomCurve3(
            drift.pts.map(([x, z]) => new THREE.Vector3(x, 0, z)),
            true,
            "centripetal"
          )
        : null,
    // the points, not the object (it's new every render)
    [drift?.pts]
  );
  const ds = React.useMemo(
    () => ({ t: 0, ease: 0, p: new THREE.Vector3() }),
    []
  );
  useFrame((_, dt) => {
    const nav = navRef.current;
    const o = keys[0];
    if (o && curve && drift && (!drift.on || motion.reduced)) {
      // off: the overview is the middle again
      ds.t = 0;
      o.x = drift.pts[0][0];
      o.z = drift.pts[0][1];
    } else if (o && curve && drift) {
      const resting = nav.from === 0 && nav.to === 0 && !drift.hold;
      ds.ease = resting ? Math.min(ds.ease + dt / 4, 1) : 0;
      const e = ds.ease * ds.ease * (3 - 2 * ds.ease);
      if (resting) ds.t = (ds.t + (Math.min(dt, 0.1) / drift.loop) * e) % 1;
      curve.getPointAt(ds.t, ds.p);
      o.x = ds.p.x;
      o.z = ds.p.z;
    }
    const target = cameraAt(nav, keys, look.flightArc, fc);
    // a long hop under way (workplace to workplace)
    const a = keys[nav.from];
    const b = keys[nav.to];
    const long =
      nav.from > 0 &&
      nav.to > 0 &&
      nav.from !== nav.to &&
      !!a &&
      !!b &&
      isLongHop(a, b, fc);
    // a long hop under way: the life clock and the sun stay smooth (read next frame)
    flightCtx.smoothNow = fc.smoothLong && long;
    if (!cur.current) cur.current = { ...target };
    // gentle follow so scrubbing never feels jumpy
    // on a glide, whip, glide hop it follows tighter, so it's still on the path after the whip
    // reduced motion: no easing after it, the camera is just there
    const k = motion.reduced
      ? 1
      : 1 - Math.exp(-dt * (long && fc.whip ? fc.follow : 10));
    const px = cur.current.x;
    const pz = cur.current.z;
    cur.current.x += (target.x - cur.current.x) * k;
    cur.current.z += (target.z - cur.current.z) * k;
    cur.current.h += (target.h - cur.current.h) * k;
    cur.current.az += (target.az - cur.current.az) * k;
    cur.current.el += (target.el - cur.current.el) * k;
    const { x, z, h } = cur.current;
    flightCtx.cam.x = x;
    flightCtx.cam.z = z;
    // how far the ground moved on screen this frame: the whip's blur (WhipBlur) when it's fast
    {
      const A = THREE.MathUtils.degToRad(cur.current.az);
      const E = THREE.MathUtils.degToRad(cur.current.el);
      const dx = x - px;
      const dz = z - pz;
      const mx = (dx * Math.cos(A) - dz * Math.sin(A)) / h;
      const my = ((-dx * Math.sin(A) - dz * Math.cos(A)) * Math.sin(E)) / h;
      const m = Math.hypot(mx, my);
      const blur = flightCtx.blur;
      blur.strength =
        fc.whip && m > 0 && !motion.reduced
          ? THREE.MathUtils.smoothstep(m, fc.blurFrom, fc.blurFull)
          : 0;
      const len = Math.min(m, fc.blurMax);
      const aspect = size.width / size.height;
      blur.x = m > 0 ? ((mx / m) * len) / aspect : 0;
      blur.y = m > 0 ? (my / m) * len : 0;
    }
    const az = THREE.MathUtils.degToRad(cur.current.az);
    const el = THREE.MathUtils.degToRad(cur.current.el);
    const cam = camera as THREE.OrthographicCamera;
    cam.position.set(
      x + Math.sin(az) * Math.cos(el) * 4000,
      Math.sin(el) * 4000,
      z + Math.cos(az) * Math.cos(el) * 4000
    );
    cam.lookAt(x, 0, z);
    // refresh now, so labels projected this frame use this frame's camera
    cam.updateMatrixWorld();
    const aspect = size.width / size.height;
    cam.top = h / 2;
    cam.bottom = -h / 2;
    cam.left = (-h * aspect) / 2;
    cam.right = (h * aspect) / 2;
    cam.near = 10;
    cam.far = 12000;
    cam.zoom = 1;
    cam.updateProjectionMatrix();

    const light = sun.current;
    if (light) {
      // on a trip the sun moves in steps, with the rest of the timelapse
      if (clock.tick || !nav.auto)
        sunNow.current = sunAt(
          nav.from === nav.to ? 1 : 1 - nav.u,
          look,
          cur.current.az
        );
      const s = sunNow.current;
      // at dusk the sun sinks low behind us and turns orange-peach: warm walls, long shadows
      const de = dusk.e;
      const saz = THREE.MathUtils.degToRad(s.az);
      const sel = THREE.MathUtils.degToRad(
        s.el + (duskLook.elevation - s.el) * de
      );
      day.set(look.sunColor);
      sunset.set(look.sunsetColor);
      light.color.copy(day).lerp(sunset, s.warm);
      light.intensity = look.sun * (1 + look.sunPunch * s.on);
      if (de > 0) {
        light.color.lerp(duskLook.sunColor, de);
        light.intensity += (duskLook.sun - light.intensity) * de;
      }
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
      light.castShadow = look.shadows && castShadows;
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
});
