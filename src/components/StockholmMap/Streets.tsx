import React from "react";
import * as THREE from "three";
import { useControls } from "leva";
import { CityData, Hero } from "./cityGeometry";
import { Instances } from "./Instances";
import { liftShader } from "./bridgeLift";
import {
  buildBand,
  buildCrosswalks,
  buildStreetTrees,
  CURB_Y,
  SIDEWALK,
  SIDEWALK_Y,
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

// Frees a built geometry's GPU buffers once it is replaced or unmounted.
const useDispose = (g: THREE.BufferGeometry) =>
  React.useEffect(() => () => g.dispose(), [g]);

// Street detail: sidewalks, curbs, crosswalks, street trees. Owns the "Streets" folder in the Tweak panel.
export const Streets = ({
  data,
  heroes
}: {
  data: CityData;
  heroes: Hero[];
}): React.JSX.Element => {
  const s = useControls("Streets", {
    sidewalks: true,
    sidewalkColor: { value: "#F4F3EF", label: "sidewalk" },
    curb: true,
    curbColor: { value: "#BCC0C5", label: "curb color" },
    curbWidth: {
      value: 0.35,
      min: 0.1,
      max: 1,
      step: 0.05,
      label: "curb (m)"
    },
    crosswalks: true,
    crosswalkColor: { value: "#FFFFFF", label: "zebra" },
    crosswalkLength: {
      value: 3,
      min: 1.5,
      max: 6,
      step: 0.25,
      label: "zebra (m)"
    },
    // street trees line the streets round the workplaces only, unless "everywhere"
    streetTrees: { value: true, label: "street trees" },
    streetTreesEverywhere: { value: false, label: "everywhere" },
    streetTreeRadius: {
      value: 300,
      min: 50,
      max: 1500,
      step: 10,
      label: "around workplaces (m)"
    },
    streetTreeSpacing: {
      value: 14,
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

  // geometry is static: rebuilt only for the data and the size settings, never for colors
  const net = React.useMemo(() => streetNet(data), [data]);
  const sidewalks = React.useMemo(
    () => buildBand(net, SIDEWALK, SIDEWALK_Y),
    [net]
  );
  const curbs = React.useMemo(
    () => buildBand(net, s.curbWidth, CURB_Y),
    [net, s.curbWidth]
  );
  const crosswalks = React.useMemo(
    () => buildCrosswalks(net, s.crosswalkLength),
    [net, s.crosswalkLength]
  );
  // the workplaces in map meters (x east, y north)
  const centers = React.useMemo(
    () => heroes.map(h => [h.center[0], -h.center[1]]),
    [heroes]
  );
  const trees = React.useMemo(() => {
    const r = s.streetTreeRadius;
    return buildStreetTrees(
      net,
      s.streetTreeSpacing,
      s.streetTreesEverywhere
        ? undefined
        : (x, y) => centers.some(([cx, cy]) => Math.hypot(x - cx, y - cy) < r)
    );
  }, [
    net,
    s.streetTreeSpacing,
    s.streetTreesEverywhere,
    s.streetTreeRadius,
    centers
  ]);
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
