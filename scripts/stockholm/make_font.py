"""Turn a TrueType font into the small three.js typeface JSON the hero logos are extruded from.

Usage: python scripts/stockholm/make_font.py /usr/share/fonts/google-noto/NotoSans-SemiCondensedBlackItalic.ttf \
           src/components/StockholmMap/heroFont.json [chars]

Only the glyphs the map can need are kept (printable ASCII and Swedish letters). The format is the
one three's Font class reads: per glyph an advance (ha) and an outline string of m/l/q commands,
where q lists the end point before the control point.
"""
import json, sys
from fontTools.pens.basePen import BasePen
from fontTools.ttLib import TTFont

CHARS = [chr(c) for c in range(32, 127)] + list("ÅÄÖåäöé")
# or just the ones given as a third argument
if len(sys.argv) > 3:
    CHARS = list(dict.fromkeys(" " + sys.argv[3]))


class OutlinePen(BasePen):
    def __init__(self, glyphset):
        super().__init__(glyphset)
        self.out = []

    def _moveTo(self, p):
        self.out += ["m", round(p[0]), round(p[1])]

    def _lineTo(self, p):
        self.out += ["l", round(p[0]), round(p[1])]

    def _qCurveToOne(self, c, p):
        self.out += ["q", round(p[0]), round(p[1]), round(c[0]), round(c[1])]

    def _curveToOne(self, c1, c2, p):
        self.out += ["b", round(p[0]), round(p[1]), round(c1[0]), round(c1[1]), round(c2[0]), round(c2[1])]

    def _closePath(self):
        pass


font = TTFont(sys.argv[1])
cmap = font.getBestCmap()
glyphset = font.getGlyphSet()
hmtx = font["hmtx"]
head = font["head"]
glyphs = {}
for ch in CHARS:
    name = cmap.get(ord(ch))
    if not name:
        continue
    pen = OutlinePen(glyphset)
    glyphset[name].draw(pen)
    glyphs[ch] = {"ha": hmtx[name][0], "o": " ".join(str(v) for v in pen.out)}

name = font["name"].getDebugName(4)
post = font["post"]
data = {
    "glyphs": glyphs,
    "familyName": name,
    "resolution": head.unitsPerEm,
    "ascender": font["hhea"].ascent,
    "descender": font["hhea"].descent,
    "underlinePosition": post.underlinePosition,
    "underlineThickness": post.underlineThickness,
    "boundingBox": {"xMin": head.xMin, "yMin": head.yMin, "xMax": head.xMax, "yMax": head.yMax},
    "original_font_information": {"fullName": name, "license": "SIL Open Font License 1.1"},
}
with open(sys.argv[2], "w") as fh:
    json.dump(data, fh, separators=(",", ":"), ensure_ascii=False)
print(name, len(glyphs), "glyphs", file=sys.stderr)
