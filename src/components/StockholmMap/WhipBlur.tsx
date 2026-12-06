import React from "react";
import { Uniform, Vector2 } from "three";
import { useFrame } from "@react-three/fiber";
import { BlendFunction, Effect, EffectAttribute } from "postprocessing";
import { flightCtx } from "./flight";

/*
 * The whip-pan blur on a long hop: the picture smeared along the way the ground moves on screen,
 * as long as the camera's motion that frame (capped). The camera rig sets the direction, length and
 * strength in flightCtx.blur from how far the ground moved; at glide speeds it stays sharp.
 */
const fragment = /* glsl */ `
uniform vec2 dir;
uniform float strength;

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  if (strength <= 0.001) {
    outputColor = inputColor;
    return;
  }
  vec4 sum = vec4(0.0);
  float total = 0.0;
  for (int i = -8; i <= 8; i++) {
    float t = float(i) / 8.0;
    float w = 1.0 - abs(t) * 0.7;
    sum += texture2D(inputBuffer, uv + dir * t) * w;
    total += w;
  }
  outputColor = mix(inputColor, sum / total, strength);
}
`;

class WhipBlurEffect extends Effect {
  constructor() {
    super("WhipBlurEffect", fragment, {
      blendFunction: BlendFunction.NORMAL,
      attributes: EffectAttribute.CONVOLUTION,
      uniforms: new Map<string, Uniform>([
        ["dir", new Uniform(new Vector2())],
        ["strength", new Uniform(0)]
      ])
    });
  }
}

export const WhipBlur = () => {
  const effect = React.useMemo(() => new WhipBlurEffect(), []);
  React.useEffect(() => () => effect.dispose(), [effect]);
  useFrame(() => {
    const b = flightCtx.blur;
    (effect.uniforms.get("dir")!.value as Vector2).set(b.x, b.y);
    effect.uniforms.get("strength")!.value = b.strength;
  });
  return <primitive object={effect} dispose={null} />;
};
