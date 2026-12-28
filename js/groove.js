// Rillenschrift: Jeder Buchstabe ist eine Linie, die in fünf parallele Rillen zerlegt wird.
// So entsteht eine eigene Schrift für De Plaat, ganz ohne Schriftdatei.

const HEIGHT = 140;
const GAP = 12;
const SPACE = 46;
const LAYERS = [36, 28, 20, 12, 4];

const GLYPHS = {
  A: [104, "M18 140V52A34 34 0 0 1 86 52V140M18 94H86"],
  C: [96, "M96 18H58A40 40 0 0 0 18 58V82A40 40 0 0 0 58 122H96"],
  D: [104, "M18 122V18H46A40 40 0 0 1 86 58V82A40 40 0 0 1 46 122H18V18"],
  E: [88, "M88 18H50A32 32 0 0 0 18 50V90A32 32 0 0 0 50 122H88M18 70H82"],
  F: [86, "M86 18H50A32 32 0 0 0 18 50V140M18 76H78"],
  H: [104, "M18 0V140M86 0V140M18 70H86"],
  I: [36, "M18 0V140"],
  K: [104, "M18 0V140M86 0V24A46 46 0 0 1 40 70H18M40 70A46 46 0 0 1 86 116V140"],
  L: [82, "M18 0V90A32 32 0 0 0 50 122H82"],
  M: [164, "M18 140V50A32 32 0 0 1 82 50V140M82 50A32 32 0 0 1 146 50V140"],
  N: [104, "M18 140V52A34 34 0 0 1 86 52V140"],
  O: [108, "M54 18A36 36 0 0 0 18 54V86A36 36 0 0 0 90 86V54A36 36 0 0 0 54 18"],
  P: [100, "M18 140V18H53A29 29 0 0 1 53 82H18"],
  R: [104, "M18 140V18H50A29 29 0 0 1 50 76H18M50 76A36 36 0 0 1 86 112V140"],
  S: [102, "M94 18H44A26 26 0 0 0 44 70H58A26 26 0 0 1 58 122H6"],
  T: [100, "M0 18H100M50 18V140"],
  U: [104, "M18 0V88A34 34 0 0 0 86 88V0"],
  V: [104, "M18 0V58L52 116L86 58V0"],
  W: [164, "M18 0V90A32 32 0 0 0 82 90V0M82 90A32 32 0 0 0 146 90V0"],
  Y: [104, "M18 0V36A34 34 0 0 0 86 36V0M52 70V140"]
};

const SVG = "http://www.w3.org/2000/svg";
let counter = 0;

function svgElement(name, attributes) {
  const element = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) {
    element.setAttribute(key, value);
  }
  return element;
}

export function layoutWord(word) {
  let x = 0;
  const letters = [];
  for (const character of word) {
    if (character === " ") {
      x += SPACE;
      continue;
    }
    const glyph = GLYPHS[character];
    if (!glyph) {
      throw new Error(`Rillenschrift kennt „${character}“ nicht`);
    }
    letters.push({ x, d: glyph[1] });
    x += glyph[0] + GAP;
  }
  return { width: x - GAP, letters };
}

function drawLine(word) {
  const { width, letters } = layoutWord(word);
  const id = `rillen-${(counter += 1)}`;
  const svg = svgElement("svg", { viewBox: `0 0 ${width} ${HEIGHT}`, focusable: "false" });
  const mask = svgElement("mask", {
    id, maskUnits: "userSpaceOnUse", x: -6, y: -6, width: width + 12, height: HEIGHT + 12
  });

  LAYERS.forEach((strokeWidth, layer) => {
    const group = svgElement("g", {
      fill: "none", stroke: layer % 2 ? "#000" : "#fff", "stroke-width": strokeWidth, "stroke-linejoin": "round"
    });
    for (const letter of letters) {
      group.append(svgElement("path", { d: letter.d, transform: `translate(${letter.x} 0)`, pathLength: 1 }));
    }
    mask.append(group);
  });

  svg.append(mask, svgElement("rect", {
    x: -6, y: -6, width: width + 12, height: HEIGHT + 12, fill: "currentColor", mask: `url(#${id})`
  }));
  return svg;
}

export function setupGrooves(reducedMotion) {
  for (const element of document.querySelectorAll("[data-groove]")) {
    const lines = element.dataset.groove.split("|").map(drawLine);
    element.replaceChildren(...lines);
    element.classList.add("groove-ready");
    if (element.hasAttribute("data-groove-draw") && !reducedMotion) {
      element.classList.add("groove-drawn");
    }
  }
}
