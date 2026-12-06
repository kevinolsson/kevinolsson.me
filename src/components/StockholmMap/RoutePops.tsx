import React from "react";
import { useFrame } from "@react-three/fiber";
import { CityData, Hero, hash } from "./cityGeometry";
import { Nav } from "./nav";
import { flightCtx, hopLength, isLongHop } from "./flight";
import { popTexture, setPop } from "./routePops";
import { motion } from "./lifeClock";

/*
 * On a long hop, buildings near the route pop as the camera comes by, like the Silicon Valley
 * intro: a quick stretch up and a smaller hop after. When a trip starts it picks a share of the
 * buildings within `popWidth` of the route (never a workplace), and pops each one as the camera
 * comes within `popLead` of it along the way. The building material does the stretching
 * (routePops.ts); the settings are in the Tweak panel's Flight folder.
 */
interface Pop {
  i: number;
  along: number;
  base: number;
  // when it started popping (s), -1 before, Infinity once settled
  t: number;
}

export const RoutePops = ({
  data,
  heroes,
  navRef
}: {
  data: CityData;
  heroes: Hero[];
  navRef: React.RefObject<Nav>;
}) => {
  // every building's center on the ground (scene x, z)
  const centers = React.useMemo(() => {
    const out = new Float32Array(data.buildings.length * 2);
    data.buildings.forEach((b, i) => {
      const r = b.r[0];
      let x = 0;
      let y = 0;
      for (let k = 0; k < r.length; k += 2) {
        x += r[k];
        y += r[k + 1];
      }
      const n = Math.max(r.length / 2, 1);
      out[i * 2] = x / n / 10;
      out[i * 2 + 1] = -y / n / 10;
    });
    return out;
  }, [data]);
  const skip = React.useMemo(
    () =>
      new Set(
        heroes.flatMap(h => [h.building, ...h.annexes.map(a => a.building)])
      ),
    [heroes]
  );
  const st = React.useMemo(() => ({ key: "", pops: [] as Pop[], time: 0 }), []);

  useFrame((_, delta) => {
    st.time += Math.min(delta, 0.1);
    const nav = navRef.current;
    const { keys, settings: s, cam } = flightCtx;
    const a = keys[nav.from];
    const b = keys[nav.to];
    const on =
      s.pops &&
      !motion.reduced &&
      nav.from > 0 &&
      nav.to > 0 &&
      nav.from !== nav.to &&
      !!a &&
      !!b &&
      isLongHop(a, b, s);
    const key = on ? `${nav.from}-${nav.to}` : "";
    let dirty = false;
    if (key !== st.key) {
      // a new trip, or none: settle what's still popping and pick the next route's buildings
      for (const p of st.pops)
        if (p.t >= 0 && p.t !== Infinity) {
          setPop(p.i, 1, p.base);
          dirty = true;
        }
      st.pops = [];
      st.key = key;
      if (on) {
        const d = hopLength(a, b);
        const ux = (b.x - a.x) / d;
        const uz = (b.z - a.z) / d;
        data.buildings.forEach((bl, i) => {
          if (skip.has(i) || bl.h < 6 || hash(i, 17) >= s.popShare) return;
          const rx = centers[i * 2] - a.x;
          const rz = centers[i * 2 + 1] - a.z;
          const along = rx * ux + rz * uz;
          const side = Math.abs(rx * uz - rz * ux);
          if (along < 0 || along > d || side > s.popWidth) return;
          st.pops.push({ i, along, base: bl.mh, t: -1 });
        });
      }
    }
    if (on) {
      const along =
        (cam.x - a.x) * ((b.x - a.x) / hopLength(a, b)) +
        (cam.z - a.z) * ((b.z - a.z) / hopLength(a, b));
      for (const p of st.pops) {
        if (p.t === Infinity) continue;
        if (p.t < 0) {
          if (along < p.along - s.popLead) continue;
          p.t = st.time;
        }
        const t = st.time - p.t;
        if (t > 1.2) {
          setPop(p.i, 1, p.base);
          p.t = Infinity;
        } else
          // up and back, then a smaller hop: never below its height, so its roof props stay put
          setPop(
            p.i,
            1 + s.popAmp * Math.exp(-4 * t) * Math.abs(Math.sin(10 * t)),
            p.base
          );
        dirty = true;
      }
    }
    if (dirty) popTexture.needsUpdate = true;
  });
  return null;
};
