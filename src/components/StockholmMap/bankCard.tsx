import React from "react";
import * as THREE from "three";
import { Letter } from "./heroLetters";

/*
 * A giant bank card in the map's toy style, after Handelsbanken's portrait Bankkort: a rounded
 * slab with a flat turquoise face, raised blocks of blues along the top, a
 * raised chip with its contacts, the wordmark in raised white letters (if given), and the card network's two
 * discs bottom right (overlap in orange). Everything is geometry with flat colors, no image.
 * Built in the xy plane standing on y = 0, `width` wide, face toward +z (raised parts too).
 */

export const CARD_ASPECT = 85.6 / 54;

export interface CardColors {
  face: string;
  edge: string;
  stripe: string[];
}

// The rounded rectangle's outline between heights y0 and y1 (corners rounded at the card's ends).
const bandShape = (w: number, h: number, r: number, y0: number, y1: number) => {
  const s = new THREE.Shape();
  const x0 = -w / 2;
  const x1 = w / 2;
  if (y0 <= 0) {
    s.moveTo(x0 + r, 0);
    s.lineTo(x1 - r, 0);
    s.quadraticCurveTo(x1, 0, x1, r);
  } else {
    s.moveTo(x0, y0);
    s.lineTo(x1, y0);
  }
  if (y1 >= h) {
    s.lineTo(x1, h - r);
    s.quadraticCurveTo(x1, h, x1 - r, h);
    s.lineTo(x0 + r, h);
    s.quadraticCurveTo(x0, h, x0, h - r);
  } else {
    s.lineTo(x1, y1);
    s.lineTo(x0, y1);
  }
  if (y0 <= 0) {
    s.lineTo(x0, r);
    s.quadraticCurveTo(x0, 0, x0 + r, 0);
  } else s.lineTo(x0, y0);
  return s;
};

// The overlap of two circles of radius r centered at (-d, 0) and (d, 0).
const lensShape = (r: number, d: number) => {
  const yi = Math.sqrt(Math.max(r * r - d * d, 0));
  const a = Math.atan2(yi, d);
  const s = new THREE.Shape();
  s.moveTo(0, yi);
  s.absarc(-d, 0, r, a, -a, true);
  s.absarc(d, 0, r, Math.PI + a, Math.PI - a, true);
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
  // raised letters of the wordmark (1 unit tall, 1 deep) and the word's width in those units
  wordmark?: { letters: Letter[]; width: number };
  colors: CardColors;
}) => {
  const W = width;
  const H = W * CARD_ASPECT;
  const r = W * 0.06;
  const geo = React.useMemo(() => {
    const slab = new THREE.ExtrudeGeometry(bandShape(W, H, r, 0, H), {
      depth: thickness,
      bevelEnabled: false,
      curveSegments: 6
    }).translate(0, 0, -thickness);
    const face = new THREE.ShapeGeometry(bandShape(W, H, r, 0, H), 6).translate(
      0,
      0,
      0.02
    );
    const disc = new THREE.CylinderGeometry(1, 1, 1, 32)
      .rotateX(Math.PI / 2)
      .translate(0, 0, 0.5);
    const cr = W * 0.085;
    const lens = new THREE.ExtrudeGeometry(lensShape(cr, cr * 0.62), {
      depth: 1,
      bevelEnabled: false,
      curveSegments: 16
    });
    return { slab, face, disc, lens, cr };
  }, [W, H, r, thickness]);
  React.useEffect(
    () => () => {
      geo.slab.dispose();
      geo.face.dispose();
      geo.disc.dispose();
      geo.lens.dispose();
    },
    [geo]
  );
  // stripe blocks along the top, inside the rounded corners
  const stripeH = H * 0.045;
  const widths = [0.24, 0.2, 0.22, 0.16, 0.18];
  const inner = W - 2 * r;
  let sx = -inner / 2;
  const stripe = colors.stripe.map((col, i) => {
    const w = inner * widths[i % widths.length];
    const x = sx + w / 2;
    sx += w;
    return { x, w, col };
  });
  // chip, wordmark, discs (raised along +z)
  const chipW = W * 0.17;
  const chipH = chipW * 0.8;
  const chipY = H - H * 0.1 - chipH / 2;
  const word = wordmark ? (W * 0.76) / wordmark.width : 0;
  const raise = Math.max(0.2, W * 0.012);
  const cr = geo.cr;
  const dx = cr * 0.62;
  const discX = W * 0.3;
  const discY = H * 0.1;

  return (
    <group>
      <mesh geometry={geo.slab} castShadow receiveShadow>
        <meshLambertMaterial color={colors.edge} />
      </mesh>
      <mesh geometry={geo.face} receiveShadow>
        <meshLambertMaterial color={colors.face} />
      </mesh>
      {stripe.map((s, i) => (
        <mesh
          key={i}
          position={[s.x, H - stripeH / 2 - r * 0.15, raise / 2]}
          castShadow
        >
          <boxGeometry args={[s.w, stripeH, raise]} />
          <meshLambertMaterial color={s.col} />
        </mesh>
      ))}
      {/* the chip and its contacts */}
      <group position={[0, chipY, 0]}>
        <mesh position={[0, 0, raise / 2]} castShadow>
          <boxGeometry args={[chipW, chipH, raise]} />
          <meshLambertMaterial color="#D2CFC4" />
        </mesh>
        {[-chipH / 6, chipH / 6].map(y => (
          <mesh key={y} position={[0, y, raise + 0.02]}>
            <boxGeometry args={[chipW * 0.9, chipH * 0.04, 0.05]} />
            <meshLambertMaterial color="#8E8B80" />
          </mesh>
        ))}
        <mesh position={[0, 0, raise + 0.02]}>
          <boxGeometry args={[chipW * 0.04, chipH * 0.9, 0.05]} />
          <meshLambertMaterial color="#8E8B80" />
        </mesh>
      </group>
      {/* the wordmark, raised in white */}
      {wordmark && (
        <group
          position={[
            -W / 2 + W * 0.08 + (wordmark.width * word) / 2,
            H * 0.55,
            0
          ]}
        >
          {wordmark.letters.map((l, i) => (
            <mesh
              key={i}
              geometry={l.geometry}
              position={[l.x * word, l.y * word, 0]}
              scale={[word, word, raise]}
              castShadow
            >
              <meshLambertMaterial color="#FFFFFF" />
            </mesh>
          ))}
        </group>
      )}
      {/* the two discs and their overlap */}
      <group position={[discX, discY, 0]}>
        <mesh
          geometry={geo.disc}
          position={[-dx, 0, 0]}
          scale={[cr, cr, raise]}
          castShadow
        >
          <meshLambertMaterial color="#EB001B" />
        </mesh>
        <mesh
          geometry={geo.disc}
          position={[dx, 0, 0]}
          scale={[cr, cr, raise * 1.05]}
          castShadow
        >
          <meshLambertMaterial color="#F79E1B" />
        </mesh>
        <mesh geometry={geo.lens} scale={[1, 1, raise * 1.12]}>
          <meshLambertMaterial color="#FF5F00" />
        </mesh>
      </group>
    </group>
  );
};
