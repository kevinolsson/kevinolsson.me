import * as THREE from "three";
import { Font, FontData } from "three/examples/jsm/loaders/FontLoader.js";
import { SVGLoader } from "three/examples/jsm/loaders/SVGLoader.js";
import italicJson from "./heroFont.json";
import blackJson from "./heroFontBlack.json";

/*
 * Raised lettering for the workplaces' wordmarks: one extruded mesh per letter so each can pop
 * out on its own, from a font (small subsets made by scripts/stockholm/make_font.py: a black
 * italic for ComeOn, an upright black with just Påmind's letters and the calculator's keys) or
 * from a brand's own SVG wordmark (Handelsbanken).
 */
export const FONTS = {
  italic: new Font(italicJson as unknown as FontData),
  black: new Font(blackJson as unknown as FontData)
};

export interface Letter {
  geometry: THREE.ExtrudeGeometry;
  x: number;
  y: number;
}

/*
 * The text slanted (radians, on top of the font's own) and tilted (radians, the whole word
 * turning up to the right). Each letter is centered on its own middle, so it pops in place;
 * x, y place it in the word. 1 unit = 1 em; the letters are 1 deep, out of the wall along +z.
 */
export const wordLetters = (
  font: Font,
  text: string,
  slant: number,
  tilt: number,
  spacing: number
) => {
  const data = font.data;
  const shear = new THREE.Matrix4().makeShear(0, 0, Math.tan(slant), 0, 0, 0);
  const m = new THREE.Matrix4().makeRotationZ(tilt).multiply(shear);
  const letters: Letter[] = [];
  const all = new THREE.Box3();
  const box = new THREE.Box3();
  const c = new THREE.Vector3();
  let x = 0;
  for (const ch of text) {
    const glyph = data.glyphs[ch] ?? data.glyphs["?"];
    if (!glyph) continue;
    const shapes = font.generateShapes(ch, 1);
    if (shapes.length) {
      const g = new THREE.ExtrudeGeometry(shapes, {
        depth: 1,
        bevelEnabled: false,
        curveSegments: 5
      });
      g.translate(x, 0, 0);
      g.applyMatrix4(m);
      g.computeBoundingBox();
      box.copy(g.boundingBox!);
      all.union(box);
      box.getCenter(c);
      g.translate(-c.x, -c.y, 0);
      letters.push({ geometry: g, x: c.x, y: c.y });
    }
    x += glyph.ha / data.resolution + spacing;
  }
  const mid = all.getCenter(new THREE.Vector3());
  for (const l of letters) {
    l.x -= mid.x;
    l.y -= mid.y;
  }
  return {
    letters,
    width: all.max.x - all.min.x,
    height: all.max.y - all.min.y
  };
};

// The path data of a single-path SVG (a wordmark), for drawing it on a canvas too.
export const svgPathData = (svg: string) =>
  /\sd="([^"]+)"/.exec(svg)?.[1] ?? "";

/*
 * A wordmark from an SVG as raised letters, like wordLetters: each closed shape (with its holes)
 * is a letter, ordered left to right. The word is 1 unit tall; letters are 1 deep along +z.
 */
export const svgLetters = (svg: string) => {
  const data = new SVGLoader().parse(svg);
  const flip = (v: THREE.Vector2) => new THREE.Vector2(v.x, -v.y);
  const shapes: THREE.Shape[] = [];
  for (const path of data.paths)
    for (const s of SVGLoader.createShapes(path)) {
      // SVG y runs down: flip each outline into a fresh shape
      const pts = s.extractPoints(8);
      const shape = new THREE.Shape(pts.shape.map(flip));
      shape.holes = pts.holes.map(h => new THREE.Path(h.map(flip)));
      shapes.push(shape);
    }
  const all = new THREE.Box2();
  const boxes = shapes.map(s => {
    const b = new THREE.Box2().setFromPoints(s.getPoints());
    all.union(b);
    return b;
  });
  const scale = 1 / Math.max(all.max.y - all.min.y, 1e-6);
  const mid = all.getCenter(new THREE.Vector2());
  const order = shapes
    .map((s, i) => ({ s, b: boxes[i] }))
    .sort((a, b) => a.b.min.x - b.b.min.x);
  const c = new THREE.Vector2();
  const letters: Letter[] = order.map(({ s, b }) => {
    const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false });
    b.getCenter(c);
    g.translate(-c.x, -c.y, 0);
    g.scale(scale, scale, 1);
    return {
      geometry: g,
      x: (c.x - mid.x) * scale,
      y: (c.y - mid.y) * scale
    };
  });
  return {
    letters,
    width: (all.max.x - all.min.x) * scale,
    height: 1
  };
};
