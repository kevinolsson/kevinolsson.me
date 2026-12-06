import React from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { useControls } from "leva";
import { CityData } from "./cityGeometry";
import { useLifeClock } from "./lifeClock";
import { laneNetFor, peopleNetFor, Movers, MoveLook, PathNet } from "./life";
import { bridgeHeight } from "./bridgeLift";
import { dusk } from "./dusk";

// Slider tops, three times the defaults. Room for that many is made once, so moving the
// amount sliders only changes how many are drawn and never rebuilds anything.
const MAX_CARS = 9000;
const MAX_PEOPLE = 24000;
// car body length at size 1, m
const CAR_LENGTH = 4.4;

// Face parts, repainted from the Tweak colors.
const BODY = 0;
const GLASS = 1;
const ROOF = 2;
const PANTS = 0;
const SKIN = 1;

// [x0, y0, z0, x1, y1, z1, side part, top part]; x points along the travel direction
type Box = [number, number, number, number, number, number, number, number];

// Flat-shaded boxes in one geometry (no bottoms). Each vertex remembers its part.
const boxes = (list: Box[]) => {
  const pos: number[] = [];
  const nrm: number[] = [];
  const part: number[] = [];
  for (const [x0, y0, z0, x1, y1, z1, side, top] of list) {
    const lo = [x0, y0, z0];
    const hi = [x1, y1, z1];
    for (let a = 0; a < 3; a++) {
      for (const s of [1, -1]) {
        if (a === 1 && s < 0) continue;
        const b = (a + 1) % 3;
        const c = (a + 2) % 3;
        const corner = (u: number, v: number) => {
          const p = [0, 0, 0];
          p[a] = s > 0 ? hi[a] : lo[a];
          p[b] = u ? hi[b] : lo[b];
          p[c] = v ? hi[c] : lo[c];
          return p;
        };
        const q = [corner(0, 0), corner(1, 0), corner(1, 1), corner(0, 1)];
        const n = [0, 0, 0];
        n[a] = s;
        for (const k of s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) {
          pos.push(...q[k]);
          nrm.push(...n);
          part.push(a === 1 ? top : side);
        }
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
  geometry.setAttribute(
    "color",
    new THREE.Float32BufferAttribute(new Float32Array(pos.length).fill(1), 3)
  );
  return { geometry, part };
};

const paint = (
  geometry: THREE.BufferGeometry,
  part: number[],
  colors: THREE.Color[]
) => {
  const attr = geometry.getAttribute("color") as THREE.BufferAttribute;
  part.forEach((p, i) => attr.setXYZ(i, colors[p].r, colors[p].g, colors[p].b));
  attr.needsUpdate = true;
};

// A moving InstancedMesh: matrices written every frame, never culled, empty until the first frame.
const movingMesh = (
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  cap: number,
  colored: boolean
) => {
  const mesh = new THREE.InstancedMesh(geometry, material, cap);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const m = mesh.instanceMatrix.array as Float32Array;
  m.fill(0);
  for (let i = 0; i < cap; i++) m[i * 16 + 15] = 1;
  if (colored)
    mesh.instanceColor = new THREE.InstancedBufferAttribute(
      new Float32Array(cap * 3).fill(1),
      3
    );
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  return mesh;
};

// Uploads only the matrices in use.
const flush = (mesh: THREE.InstancedMesh, count: number) => {
  const m = mesh.instanceMatrix;
  m.clearUpdateRanges();
  m.addUpdateRange(0, count * 16);
  m.needsUpdate = true;
};

const WHITE = new THREE.Color(1, 1, 1);
// perceived darkness to a linear multiplier
const shade = (darkness: number) =>
  new THREE.Color().setScalar(Math.pow(1 - darkness, 2.2));

const Traffic = ({ net }: { net: PathNet }) => {
  const clock = useLifeClock();
  const c = useControls("Traffic", {
    // cars per km of road (busier roads count more, life.ts CAR_WEIGHT): a density, so trimming or
    // growing the map keeps the streets as busy as they were
    carDensity: {
      value: 11,
      min: 0,
      max: 40,
      step: 0.5,
      label: "amount (per km)"
    },
    carSize: { value: 1.25, min: 0.5, max: 3, step: 0.05, label: "size" },
    carJunctions: { value: true, label: "continue at junctions" },
    streak: { value: 1, min: 0, max: 3, step: 0.05, label: "streak" },
    carShadows: { value: true, label: "shadows" },
    cabin: { value: 0.55, min: 0, max: 1, step: 0.05, label: "cabin darkness" },
    roof: { value: true, label: "roof in car color" },
    neutral: {
      value: 0.3,
      min: 0,
      max: 1,
      step: 0.05,
      label: "white/black share"
    },
    car1: "#E8412F",
    car2: "#F68B1F",
    car3: "#F9C623",
    car4: "#22B07D",
    car5: "#2E6FD8",
    car6: "#E85A9B",
    white: "#F7F7F4",
    black: "#26282C"
  });

  const movers = React.useMemo(() => new Movers(net, MAX_CARS, true, 7), [net]);
  // the roads' length, weighted by how busy each class is (km)
  const roadKm = net.n ? net.pick[net.n - 1] / 1000 : 0;
  const car = React.useMemo(() => {
    const { geometry, part } = boxes([
      [-2.2, 0, -0.92, 2.2, 0.95, 0.92, BODY, BODY],
      [-1.3, 0.95, -0.8, 0.9, 1.55, 0.8, GLASS, ROOF]
    ]);
    const material = new THREE.MeshLambertMaterial({ vertexColors: true });
    const mesh = movingMesh(geometry, material, MAX_CARS, true);
    return { geometry, part, material, mesh };
  }, []);
  React.useEffect(
    () => () => {
      car.mesh.dispose();
      car.geometry.dispose();
      car.material.dispose();
    },
    [car]
  );

  // head and tail lights (dusk only): small glowing bars at the car's nose and tail, drawn with
  // the cars' own instance matrices, so they move with them for free
  const { headlights: lightsOn } = useControls("Dusk", {
    headlights: { value: true, label: "car lights" }
  });
  const carLights = React.useMemo(() => {
    const { geometry, part } = boxes([
      [2.2, 0.42, -0.82, 2.34, 0.68, 0.82, 0, 0],
      [-2.34, 0.5, -0.82, -2.2, 0.72, 0.82, 1, 1]
    ]);
    paint(geometry, part, [
      new THREE.Color("#FFF2C8"),
      new THREE.Color("#FF3B2F")
    ]);
    const material = new THREE.MeshBasicMaterial({
      vertexColors: true,
      toneMapped: false
    });
    const mesh = new THREE.InstancedMesh(geometry, material, MAX_CARS);
    mesh.instanceMatrix = car.mesh.instanceMatrix;
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.visible = false;
    return { geometry, material, mesh };
  }, [car]);
  React.useEffect(
    () => () => {
      carLights.geometry.dispose();
      carLights.material.dispose();
    },
    [carLights]
  );

  // darker cabin; the roof keeps the car color or goes dark with the windows
  React.useEffect(() => {
    const glass = shade(c.cabin);
    paint(car.geometry, car.part, [WHITE, glass, c.roof ? WHITE : glass]);
  }, [car, c.cabin, c.roof]);

  // a fixed color pick per car: some white and black, the rest toy colors
  const colorKey = [
    c.car1,
    c.car2,
    c.car3,
    c.car4,
    c.car5,
    c.car6,
    c.white,
    c.black,
    c.neutral
  ].join();
  React.useEffect(() => {
    const cols = [c.car1, c.car2, c.car3, c.car4, c.car5, c.car6].map(
      h => new THREE.Color(h)
    );
    const white = new THREE.Color(c.white);
    const black = new THREE.Color(c.black);
    const attr = car.mesh.instanceColor!;
    const share = c.neutral;
    for (let e = 0; e < MAX_CARS; e++) {
      const u = movers.tint[e];
      const col =
        u < share
          ? u < share * 0.6
            ? white
            : black
          : cols[Math.min(5, Math.floor(((u - share) / (1 - share)) * 6))];
      attr.setXYZ(e, col.r, col.g, col.b);
    }
    attr.needsUpdate = true;
  }, [car, movers, colorKey]);

  // filled in every frame, never reallocated
  const look = React.useMemo<MoveLook>(
    () => ({ size: 1, streak: 0, blur: 0, base: CAR_LENGTH, lift: 0 }),
    []
  );
  useFrame(() => {
    const n = Math.min(Math.round(c.carDensity * roadKm), MAX_CARS);
    movers.junctions = c.carJunctions;
    look.size = c.carSize;
    look.streak = c.streak;
    // the clock's speed-up, as simulated seconds per 60 fps frame
    look.blur = clock.rate / 60;
    look.lift = bridgeHeight.value;
    movers.update(
      clock.dt,
      n,
      car.mesh.instanceMatrix.array as Float32Array,
      look
    );
    car.mesh.count = n;
    flush(car.mesh, n);
    // at dusk: subtle head and tail lights, riding the cars' own matrices
    const e = dusk.e;
    const on = lightsOn && e > 0.01;
    carLights.mesh.visible = on;
    if (on) {
      carLights.mesh.count = n;
      carLights.material.color.setScalar(0.55 * e);
    }
  });

  return (
    <React.Fragment>
      <primitive object={car.mesh} castShadow={c.carShadows} />
      <primitive object={carLights.mesh} />
    </React.Fragment>
  );
};

const People = ({ net }: { net: PathNet }) => {
  const clock = useLifeClock();
  const c = useControls("People", {
    // people per km of walkway (sidewalks count for both sides): a density, like the cars, so
    // trimming or growing the map keeps the city as lively as it is
    peopleDensity: {
      value: 27,
      min: 0,
      max: 60,
      step: 1,
      label: "amount (per km)"
    },
    peopleSize: { value: 1.4, min: 0.5, max: 3, step: 0.05, label: "size" },
    peopleJunctions: { value: true, label: "continue at junctions" },
    peopleShadows: { value: true, label: "shadows" },
    shirt1: "#E8412F",
    shirt2: "#F9C623",
    shirt3: "#2E6FD8",
    shirt4: "#FFFFFF",
    shirt5: "#E85A9B",
    shirt6: "#1FB5A8",
    pants: "#3A4150",
    skin: "#EDC3A0"
  });

  const movers = React.useMemo(
    () => new Movers(net, MAX_PEOPLE, false, 11),
    [net]
  );
  // the walkways' length, sidewalks counted for both sides (km)
  const walkKm = net.n ? net.pick[net.n - 1] / 1000 : 0;
  // shirts take the per-person color; legs and head share the same matrices
  const figure = React.useMemo(() => {
    const top = boxes([[-0.15, 0.82, -0.24, 0.15, 1.45, 0.24, 0, 0]]);
    const rest = boxes([
      [-0.12, 0, -0.17, 0.12, 0.82, 0.17, PANTS, PANTS],
      [-0.13, 1.5, -0.13, 0.13, 1.76, 0.13, SKIN, SKIN]
    ]);
    const shirtMat = new THREE.MeshLambertMaterial();
    const restMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const shirts = movingMesh(top.geometry, shirtMat, MAX_PEOPLE, true);
    const legs = movingMesh(rest.geometry, restMat, 0, false);
    legs.instanceMatrix = shirts.instanceMatrix;
    return {
      top: top.geometry,
      rest: rest.geometry,
      restPart: rest.part,
      shirtMat,
      restMat,
      shirts,
      legs
    };
  }, []);
  React.useEffect(
    () => () => {
      figure.shirts.dispose();
      figure.legs.dispose();
      figure.top.dispose();
      figure.rest.dispose();
      figure.shirtMat.dispose();
      figure.restMat.dispose();
    },
    [figure]
  );

  React.useEffect(() => {
    paint(figure.rest, figure.restPart, [
      new THREE.Color(c.pants),
      new THREE.Color(c.skin)
    ]);
  }, [figure, c.pants, c.skin]);

  const shirtKey = [c.shirt1, c.shirt2, c.shirt3, c.shirt4, c.shirt5, c.shirt6];
  React.useEffect(() => {
    const cols = shirtKey.map(h => new THREE.Color(h));
    const attr = figure.shirts.instanceColor!;
    for (let e = 0; e < MAX_PEOPLE; e++) {
      const col = cols[Math.min(5, Math.floor(movers.tint[e] * 6))];
      attr.setXYZ(e, col.r, col.g, col.b);
    }
    attr.needsUpdate = true;
  }, [figure, movers, shirtKey.join()]);

  // filled in every frame, never reallocated
  const look = React.useMemo<MoveLook>(
    () => ({ size: 1, streak: 0, blur: 0, base: 1, lift: 0 }),
    []
  );
  useFrame(() => {
    const n = Math.min(Math.round(c.peopleDensity * walkKm), MAX_PEOPLE);
    movers.junctions = c.peopleJunctions;
    look.size = c.peopleSize;
    look.lift = bridgeHeight.value;
    movers.update(
      clock.dt,
      n,
      figure.shirts.instanceMatrix.array as Float32Array,
      look
    );
    figure.shirts.count = n;
    figure.legs.count = n;
    flush(figure.shirts, n);
  });

  return (
    <React.Fragment>
      <primitive object={figure.shirts} castShadow={c.peopleShadows} />
      <primitive object={figure.legs} castShadow={c.peopleShadows} />
    </React.Fragment>
  );
};

// Cars on the lanes and people on walks and sidewalks. Owns the "Traffic" and "People" folders in the Tweak panel.
export const Life = ({ data }: { data: CityData }): React.JSX.Element => {
  const lanes = React.useMemo(() => laneNetFor(data), [data]);
  const walks = React.useMemo(() => peopleNetFor(data), [data]);
  return (
    <React.Fragment>
      <Traffic net={lanes} />
      <People net={walks} />
    </React.Fragment>
  );
};
