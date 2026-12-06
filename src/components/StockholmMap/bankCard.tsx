import React from "react";
import * as THREE from "three";

/*
 * A giant bank card, Handelsbanken's portrait Bankkort: turquoise to blue face, a stripe of blues
 * along the top, the chip, the wordmark and "Bankkort", and the two card-network circles bottom
 * right. Standing on y = 0 on its bottom edge, face toward +z, `width` wide (ISO card proportions).
 */

export const CARD_ASPECT = 85.6 / 54;

export interface CardColors {
  top: string;
  bottom: string;
  edge: string;
  stripe: string[];
}

// The card's face, painted on a canvas with the wordmark's own path.
const cardFace = (wordmark: string, c: CardColors) => {
  const W = 1080;
  const H = Math.round(W * CARD_ASPECT);
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, c.top);
  g.addColorStop(1, c.bottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // stripe of blues along the top
  const sh = H * 0.045;
  const widths = [0.24, 0.2, 0.22, 0.16, 0.18];
  let x = 0;
  c.stripe.forEach((col, i) => {
    const w = W * widths[i % widths.length];
    ctx.fillStyle = col;
    ctx.fillRect(x, 0, w + 1, sh);
    x += w;
  });
  // chip
  const cw = W * 0.17;
  const ch = cw * 0.8;
  const cx = W / 2 - cw / 2;
  const cy = H * 0.1;
  const chip = ctx.createLinearGradient(cx, cy, cx + cw, cy + ch);
  chip.addColorStop(0, "#D9D9D6");
  chip.addColorStop(1, "#9A9B98");
  ctx.fillStyle = chip;
  ctx.beginPath();
  ctx.roundRect(cx, cy, cw, ch, cw * 0.14);
  ctx.fill();
  ctx.strokeStyle = "#7E7F7C";
  ctx.lineWidth = W * 0.006;
  ctx.beginPath();
  ctx.moveTo(cx, cy + ch / 3);
  ctx.lineTo(cx + cw, cy + ch / 3);
  ctx.moveTo(cx, cy + (ch * 2) / 3);
  ctx.lineTo(cx + cw, cy + (ch * 2) / 3);
  ctx.moveTo(cx + cw / 2, cy);
  ctx.lineTo(cx + cw / 2, cy + ch);
  ctx.stroke();
  // the wordmark (its path is 1872 x 200) and "Bankkort"
  if (wordmark) {
    const s = (W * 0.76) / 1872;
    ctx.save();
    ctx.translate(W * 0.08, H * 0.36);
    ctx.scale(s, s);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill(new Path2D(wordmark));
    ctx.restore();
  }
  ctx.fillStyle = "#FFFFFF";
  ctx.font = `500 ${Math.round(W * 0.06)}px system-ui, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`;
  ctx.textBaseline = "top";
  ctx.fillText("Bankkort", W * 0.08, H * 0.36 + W * 0.1);
  // the two circles, bottom right
  const r = W * 0.085;
  const my = H * 0.9;
  const mx = W * 0.8;
  ctx.fillStyle = "#EB001B";
  ctx.beginPath();
  ctx.arc(mx - r * 0.62, my, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#F79E1B";
  ctx.beginPath();
  ctx.arc(mx + r * 0.62, my, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.arc(mx - r * 0.62, my, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = "#FF5F00";
  ctx.beginPath();
  ctx.arc(mx + r * 0.62, my, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
};

// A rounded rectangle w x h standing on y = 0, centered on x.
const cardShape = (w: number, h: number) => {
  const r = w * 0.06;
  const s = new THREE.Shape();
  const x0 = -w / 2;
  s.moveTo(x0 + r, 0);
  s.lineTo(x0 + w - r, 0);
  s.quadraticCurveTo(x0 + w, 0, x0 + w, r);
  s.lineTo(x0 + w, h - r);
  s.quadraticCurveTo(x0 + w, h, x0 + w - r, h);
  s.lineTo(x0 + r, h);
  s.quadraticCurveTo(x0, h, x0, h - r);
  s.lineTo(x0, r);
  s.quadraticCurveTo(x0, 0, x0 + r, 0);
  return s;
};

export const BankCard = ({
  width,
  thickness,
  wordmark,
  colors
}: {
  width: number;
  thickness: number;
  wordmark: string;
  colors: CardColors;
}) => {
  const h = width * CARD_ASPECT;
  const texture = React.useMemo(
    () => cardFace(wordmark, colors),
    [wordmark, colors]
  );
  React.useEffect(() => () => texture.dispose(), [texture]);
  const geo = React.useMemo(() => {
    const shape = cardShape(width, h);
    const slab = new THREE.ExtrudeGeometry(shape, {
      depth: thickness,
      bevelEnabled: false,
      curveSegments: 6
    }).translate(0, 0, -thickness);
    const face = new THREE.ShapeGeometry(shape, 6);
    const pos = face.getAttribute("position");
    const uv = face.getAttribute("uv");
    for (let i = 0; i < pos.count; i++)
      uv.setXY(i, pos.getX(i) / width + 0.5, pos.getY(i) / h);
    uv.needsUpdate = true;
    face.translate(0, 0, 0.02);
    return { slab, face };
  }, [width, h, thickness]);
  React.useEffect(
    () => () => {
      geo.slab.dispose();
      geo.face.dispose();
    },
    [geo]
  );
  return (
    <group>
      <mesh geometry={geo.slab} castShadow receiveShadow>
        <meshLambertMaterial color={colors.edge} />
      </mesh>
      <mesh geometry={geo.face}>
        <meshLambertMaterial map={texture} />
      </mesh>
    </group>
  );
};
