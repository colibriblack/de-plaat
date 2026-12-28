// Gezeichnete Grafiken: Plattenetiketten und Plattenhüllen.
// Alles eigene Entwürfe, keine Original-Cover.

const SERIF = '"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif';
const SANS = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

let wordmarkPromise;

export function loadWordmark() {
  wordmarkPromise ||= new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = "/assets/wordmark.png";
  });
  return wordmarkPromise;
}

export function makeCanvas(width, height = width) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

export function drawWordmark(context, wordmark, x, y, width, color) {
  if (!wordmark) {
    return;
  }
  const height = (width * wordmark.height) / wordmark.width;
  const tint = makeCanvas(Math.ceil(width), Math.ceil(height));
  const inner = tint.getContext("2d");
  inner.drawImage(wordmark, 0, 0, tint.width, tint.height);
  inner.globalCompositeOperation = "source-in";
  inner.fillStyle = color;
  inner.fillRect(0, 0, tint.width, tint.height);
  context.drawImage(tint, x - width / 2, y - height / 2);
}

export function fitText(context, text, maxWidth, size, style = "600", family = SERIF) {
  let current = size;
  do {
    context.font = `${style} ${current}px ${family}`;
    current -= 2;
  } while (current > 10 && context.measureText(text).width > maxWidth);
}

export function wrapText(context, text, maxWidth) {
  const lines = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && context.measureText(next).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  return line ? [...lines, line] : lines;
}

export function drawLabel(context, size, { wordmark, paper = "#eeebe8", ink = "#1e1a1b", accent = "#d5232a", side = "", lines = [], title = "", rim = "Marktstraße 8, 26427 Esens" }) {
  const c = size / 2;
  const u = size / 1000;
  context.save();
  context.beginPath();
  context.arc(c, c, c, 0, Math.PI * 2);
  context.clip();
  context.fillStyle = paper;
  context.fillRect(0, 0, size, size);
  context.save();
  context.beginPath();
  context.arc(c, c, 474 * u, 0, Math.PI * 2);
  context.clip();
  context.fillStyle = accent;
  context.fillRect(0, 0, size, 118 * u);
  context.restore();
  context.strokeStyle = ink;
  context.lineWidth = 3 * u;
  context.beginPath();
  context.arc(c, c, 474 * u, 0, Math.PI * 2);
  context.stroke();

  context.textAlign = "center";
  context.textBaseline = "alphabetic";
  context.fillStyle = ink;
  drawWordmark(context, wordmark, c, 282 * u, 430 * u, ink);

  context.font = `600 ${40 * u}px ${SANS}`;
  if (side) {
    context.textAlign = "left";
    context.fillText(side, 92 * u, 512 * u);
    context.textAlign = "right";
    context.fillText("33⅓", 908 * u, 512 * u);
    context.textAlign = "center";
  }
  if (title) {
    fitText(context, title, 620 * u, 74 * u);
    context.fillText(title, c, 668 * u);
  }
  lines.forEach((line, index) => {
    fitText(context, line, 560 * u, (title ? 46 : 58) * u, title ? "400" : "600", title ? SANS : SERIF);
    context.fillText(line, c, (title ? 742 : 678) * u + index * 74 * u);
  });
  if (rim) {
    context.font = `500 ${25 * u}px ${SANS}`;
    context.textAlign = "center";
    const width = [...rim].reduce((sum, character) => sum + context.measureText(character).width, 0);
    // Unterer Rand: Buchstaben laufen gegen den Uhrzeigersinn, damit sie aufrecht stehen
    let angle = width / (446 * u) / 2;
    for (const character of rim) {
      const step = context.measureText(character).width / (446 * u);
      angle -= step / 2;
      context.save();
      context.translate(c, c);
      context.rotate(angle);
      context.fillText(character, 0, 452 * u);
      context.restore();
      angle -= step / 2;
    }
  }
  context.restore();
}

const COVERS = {
  kreise(context, s, colors) {
    for (let i = 9; i > 0; i -= 1) {
      context.fillStyle = i % 2 ? colors.akzent : colors.linie;
      context.beginPath();
      context.arc(s * (0.5 + 0.018 * (9 - i)), s * (0.6 - 0.012 * (9 - i)), (s * 0.4 * i) / 9, 0, Math.PI * 2);
      context.fill();
    }
  },
  tasten(context, s, colors) {
    const count = 11;
    const width = s / count;
    for (let i = 0; i < count; i += 1) {
      context.fillStyle = i === 6 ? colors.akzent : colors.linie;
      context.fillRect(i * width + 3, s * 0.36, width - 6, s * 0.64);
    }
    context.fillStyle = colors.grund;
    for (const i of [1, 2, 4, 5, 6, 8, 9]) {
      context.fillRect(i * width - width * 0.3, s * 0.36, width * 0.6, s * 0.37);
    }
  },
  zacken(context, s, colors) {
    const spikes = [[0.02, 0.98], [0.12, 0.44], [0.24, 0.8], [0.35, 0.3], [0.47, 0.74], [0.6, 0.36], [0.7, 0.86], [0.82, 0.4], [0.98, 0.98]];
    context.fillStyle = colors.akzent;
    context.beginPath();
    spikes.forEach(([x, y], index) => context[index ? "lineTo" : "moveTo"](x * s, y * s));
    context.fill();
    context.strokeStyle = colors.linie;
    context.lineWidth = s * 0.02;
    for (let k = 0; k < 4; k += 1) {
      context.beginPath();
      spikes.forEach(([x, y], index) => context[index ? "lineTo" : "moveTo"](x * s, (y - 0.035 * (k + 1)) * s));
      context.stroke();
    }
  },
  sterne(context, s, colors) {
    context.strokeStyle = colors.linie;
    context.lineWidth = s * 0.004;
    for (let i = 1; i < 15; i += 1) {
      context.beginPath();
      context.arc(s * 0.5, s * 1.04, s * 0.052 * i, Math.PI, Math.PI * 2);
      context.stroke();
    }
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 46; i += 1) {
      context.fillStyle = i % 9 ? colors.linie : colors.akzent;
      context.beginPath();
      context.arc(random() * s, s * (0.3 + random() * 0.66), s * (0.003 + random() * (i % 9 ? 0.006 : 0.016)), 0, Math.PI * 2);
      context.fill();
    }
  },
  frage(context, s, colors) {
    context.strokeStyle = colors.linie;
    for (let i = 0; i < 9; i += 1) {
      context.lineWidth = s * 0.008;
      context.beginPath();
      context.arc(s * 0.5, s * 0.63, s * (0.05 + i * 0.034), 0, Math.PI * 2);
      context.stroke();
    }
    context.fillStyle = colors.akzent;
    context.textAlign = "center";
    context.font = `700 ${s * 0.5}px ${SERIF}`;
    context.fillText("?", s * 0.5, s * 0.79);
  }
};

export function drawCover(context, size, record, wordmark) {
  const colors = record.cover;
  context.fillStyle = colors.grund;
  context.fillRect(0, 0, size, size);
  context.save();
  (COVERS[colors.form] || COVERS.kreise)(context, size, colors);
  context.restore();

  // Ruhiger Streifen für die Schrift, damit der Titel immer lesbar bleibt
  context.fillStyle = colors.grund;
  context.fillRect(0, 0, size, size * 0.3);
  context.fillStyle = colors.schrift;
  context.textAlign = "left";
  fitText(context, record.artist, size * 0.86, size * 0.112, "700");
  context.fillText(record.artist, size * 0.07, size * 0.155);
  if (record.title) {
    fitText(context, record.title, size * 0.86, size * 0.062, "500");
    context.fillText(record.title, size * 0.07, size * 0.24);
  }
  drawWordmark(context, wordmark, size * 0.87, size * 0.945, size * 0.17, colors.schrift);

  // Leichter Ringabdruck, wie ihn jede geliebte Hülle bekommt
  context.strokeStyle = "rgba(255,255,255,0.1)";
  context.lineWidth = size * 0.01;
  context.beginPath();
  context.arc(size / 2, size / 2, size * 0.455, 0, Math.PI * 2);
  context.stroke();
}
