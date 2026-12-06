import React from "react";
import { useControls } from "leva";
import { CityData } from "./cityGeometry";
import { bridgeHeight, liftDepthMaterial, liftShader } from "./bridgeLift";
import { buildBridges, deckOutline, DeckOutline } from "./bridgeGeometry";
import { streetNet } from "./streetGeometry";

/*
 * The lifted road bridges over the railway: deck sides, parapets and pillars.
 * Owns the "Bridges" folder in the Tweak panel. Its height also lifts the roads, sidewalks,
 * cars and people on the bridges: one shared uniform, so dragging it rebuilds nothing.
 */
export const Bridges = ({
  data,
  outline: baked
}: {
  data: CityData;
  // the deck outline from the build worker, if it made one
  outline?: DeckOutline;
}): React.JSX.Element => {
  const c = useControls("Bridges", {
    bridgeHeight: {
      value: 8,
      min: 0,
      max: 20,
      step: 0.1,
      label: "height (m)"
    },
    deckSide: { value: "#B9B6B0", label: "deck side" },
    parapet: true,
    parapetColor: { value: "#E8E6E1", label: "parapet color" },
    pillars: true,
    pillarColor: { value: "#A8A5A0", label: "pillar color" },
    deckDepth: {
      value: 1.2,
      min: 0.2,
      max: 4,
      step: 0.05,
      label: "side depth (m)"
    }
  });

  React.useLayoutEffect(() => {
    bridgeHeight.value = c.bridgeHeight;
  }, [c.bridgeHeight]);

  // the outline only depends on the data; the meshes are rebuilt for the side depth
  const outline = React.useMemo(
    () => baked ?? deckOutline(streetNet(data)),
    [baked, data]
  );
  const geo = React.useMemo(
    () =>
      buildBridges(
        outline,
        data.pillars ?? [],
        data.bridges ?? [],
        c.deckDepth
      ),
    [outline, data, c.deckDepth]
  );
  React.useEffect(
    () => () => {
      geo.sides.dispose();
      geo.parapets.dispose();
      geo.pillars.dispose();
    },
    [geo]
  );
  // shadows are drawn lifted too
  const depthMat = React.useMemo(liftDepthMaterial, []);
  React.useEffect(() => () => depthMat.dispose(), [depthMat]);

  return (
    <group>
      <mesh
        geometry={geo.sides}
        customDepthMaterial={depthMat}
        castShadow
        receiveShadow
      >
        <meshLambertMaterial color={c.deckSide} onBeforeCompile={liftShader} />
      </mesh>
      {c.parapet && (
        <mesh
          geometry={geo.parapets}
          customDepthMaterial={depthMat}
          castShadow
          receiveShadow
        >
          <meshLambertMaterial
            color={c.parapetColor}
            onBeforeCompile={liftShader}
          />
        </mesh>
      )}
      {c.pillars && (
        <mesh
          geometry={geo.pillars}
          customDepthMaterial={depthMat}
          castShadow
          receiveShadow
        >
          <meshLambertMaterial
            color={c.pillarColor}
            onBeforeCompile={liftShader}
          />
        </mesh>
      )}
    </group>
  );
};
