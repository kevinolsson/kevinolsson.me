import React from "react";
import * as THREE from "three";
import { useControls } from "leva";
import { CityData, Hero } from "./cityGeometry";
import { Instances } from "./Instances";
import { liftShader } from "./bridgeLift";
import { NightLamps } from "./Night";
import {
  buildBand,
  buildCrosswalks,
  buildStreetTrees,
  CURB_Y,
  nearAny,
  SIDEWALK,
  SIDEWALK_Y,
  STREET_DEFAULTS as D,
  StreetBake,
  streetNet
} from "./streetGeometry";

// Street tree on y = 0: a thin trunk under a round canopy. Placements stand it on the sidewalk.
// open ended: the top sits inside the canopy, the bottom on the ground
const trunk = new THREE.CylinderGeometry(0.16, 0.22, 2.4, 5, 1, true).translate(
  0,
  1.2,
  0
);
const canopy = new THREE.IcosahedronGeometry(2.3, 0).translate(0, 4.2, 0);

// Frees a geometry's GPU buffers once it is replaced or unmounted (a baked one re-uploads if it
// comes back).
const useDispose = (g: THREE.BufferGeometry) =>
  React.useEffect(() => () => g.dispose(), [g]);

// Street detail: sidewalks, curbs, crosswalks, street trees. Owns the "Streets" folder in the Tweak panel.
export const Streets = ({
  data,
  heroes,
  baked
}: {
  data: CityData;
  heroes: Hero[];
  // the detail at the default settings, from the build worker
  baked?: StreetBake;
}): React.JSX.Element => {
  const s = useControls("Streets", {
    sidewalks: true,
    sidewalkColor: { value: "#F4F3EF", label: "sidewalk" },
    curb: true,
    curbColor: { value: "#BCC0C5", label: "curb color" },
    curbWidth: {
      value: D.curbWidth,
      min: 0.1,
      max: 1,
      step: 0.05,
      label: "curb (m)"
    },
    crosswalks: true,
    crosswalkColor: { value: "#FFFFFF", label: "zebra" },
    crosswalkLength: {
      value: D.crosswalkLength,
      min: 1.5,
      max: 6,
      step: 0.25,
      label: "zebra (m)"
    },
    // street trees line the streets round the workplaces only, unless "everywhere"
    streetTrees: { value: true, label: "street trees" },
    streetTreesEverywhere: { value: D.treesEverywhere, label: "everywhere" },
    streetTreeRadius: {
      value: D.treeRadius,
      min: 50,
      max: 1500,
      step: 10,
      label: "around workplaces (m)"
    },
    streetTreeSpacing: {
      value: D.treeSpacing,
      min: 6,
      max: 40,
      step: 1,
      label: "spacing (m)"
    },
    streetTreeSize: { value: 1, min: 0.4, max: 2, step: 0.05, label: "size" },
    streetTreeAmount: {
      value: 1,
      min: 0,
      max: 1,
      step: 0.05,
      label: "amount"
    },
    streetTreeFaceted: { value: true, label: "faceted" },
    streetTree1: { value: "#3F9A3C", label: "tree 1" },
    streetTree2: { value: "#2F8037", label: "tree 2" },
    streetTree3: { value: "#5DB244", label: "tree 3" },
    streetTrunk: { value: "#7A5A43", label: "trunk" }
  });
  // street lamps, lit at night (Night.tsx); in the Night folder with the rest of the night look
  const n = useControls("Night", {
    lamps: { value: true, label: "street lamps" },
    lampSpacing: {
      value: D.lampSpacing,
      min: 12,
      max: 120,
      step: 1,
      label: "lamp spacing (m)"
    },
    lampColor: { value: "#FFC879", label: "lamp light" },
    lampSize: { value: 0.9, min: 0.2, max: 3, step: 0.05, label: "lamp size" },
    lampHeight: {
      value: 5,
      min: 2,
      max: 12,
      step: 0.5,
      label: "lamp height (m)"
    },
    lampPool: {
      value: 11,
      min: 2,
      max: 30,
      step: 0.5,
      label: "light pool (m)"
    },
    lampGlow: {
      value: 0.55,
      min: 0,
      max: 1.5,
      step: 0.05,
      label: "light pool strength"
    }
  });

  // Geometry is static: rebuilt only for the data and the size settings, never for colors. At the
  // default settings it comes baked from the build worker; the street net is worked out here only
  // once a setting moves off its default.
  const curbAsBaked = !!baked && s.curbWidth === D.curbWidth;
  const zebraAsBaked = !!baked && s.crosswalkLength === D.crosswalkLength;
  const treesAsBaked =
    !!baked &&
    s.streetTreeSpacing === D.treeSpacing &&
    s.streetTreeRadius === D.treeRadius &&
    s.streetTreesEverywhere === D.treesEverywhere;
  // worked out on first need, once per data
  const netFor = React.useRef<{
    data: CityData;
    net: ReturnType<typeof streetNet>;
  } | null>(null);
  const net = () => {
    if (netFor.current?.data !== data)
      netFor.current = { data, net: streetNet(data) };
    return netFor.current.net;
  };

  const sidewalks = React.useMemo(
    () => baked?.sidewalks ?? buildBand(net(), SIDEWALK, SIDEWALK_Y),
    // net() is only read when there's no baked one
    [baked, data]
  );
  const curbs = React.useMemo(
    () =>
      curbAsBaked && baked
        ? baked.curbs
        : buildBand(net(), s.curbWidth, CURB_Y),
    [baked, curbAsBaked, s.curbWidth, data]
  );
  const crosswalks = React.useMemo(
    () =>
      zebraAsBaked && baked
        ? baked.crosswalks
        : buildCrosswalks(net(), s.crosswalkLength),
    [baked, zebraAsBaked, s.crosswalkLength, data]
  );
  // the workplaces in map meters (x east, y north)
  const centers = React.useMemo(
    () => heroes.map(h => [h.center[0], -h.center[1]]),
    [heroes]
  );
  const trees = React.useMemo(
    () =>
      treesAsBaked && baked
        ? baked.trees
        : buildStreetTrees(
            net(),
            s.streetTreeSpacing,
            s.streetTreesEverywhere
              ? undefined
              : nearAny(centers, s.streetTreeRadius)
          ),
    [
      baked,
      treesAsBaked,
      s.streetTreeSpacing,
      s.streetTreesEverywhere,
      s.streetTreeRadius,
      centers,
      data
    ]
  );
  // the lamps' spots: baked at the default spacing, worked out here (once) for another
  const lamps = React.useMemo(
    () =>
      baked && n.lampSpacing === D.lampSpacing && baked.lamps
        ? baked.lamps
        : n.lamps
          ? buildStreetTrees(net(), n.lampSpacing)
          : { data: new Float32Array(0), count: 0 },
    [baked, n.lampSpacing, n.lamps, data]
  );
  useDispose(sidewalks);
  useDispose(curbs);
  useDispose(crosswalks);

  return (
    <group>
      {/* sidewalks and curbs rise onto lifted bridges in the shader */}
      {s.sidewalks && (
        <mesh geometry={sidewalks} receiveShadow>
          <meshLambertMaterial
            color={s.sidewalkColor}
            onBeforeCompile={liftShader}
          />
        </mesh>
      )}
      {s.curb && (
        <mesh geometry={curbs} receiveShadow>
          <meshLambertMaterial
            color={s.curbColor}
            onBeforeCompile={liftShader}
          />
        </mesh>
      )}
      {s.crosswalks && (
        <mesh geometry={crosswalks} receiveShadow>
          <meshLambertMaterial color={s.crosswalkColor} />
        </mesh>
      )}
      {n.lamps && (
        <NightLamps
          spots={lamps}
          color={n.lampColor}
          size={n.lampSize}
          height={n.lampHeight}
          poolSize={n.lampPool}
          poolGlow={n.lampGlow}
        />
      )}
      {s.streetTrees && (
        <React.Fragment>
          <Instances
            geometry={trunk}
            placements={trees}
            color={s.streetTrunk}
            scale={s.streetTreeSize}
            amount={s.streetTreeAmount}
          />
          <Instances
            // three only reads flatShading when it compiles the material, so remount on change
            key={s.streetTreeFaceted ? "faceted" : "smooth"}
            geometry={canopy}
            placements={trees}
            colors={[s.streetTree1, s.streetTree2, s.streetTree3]}
            scale={s.streetTreeSize}
            amount={s.streetTreeAmount}
            flatShading={s.streetTreeFaceted}
          />
        </React.Fragment>
      )}
    </group>
  );
};
