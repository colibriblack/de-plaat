// Backstube: rechnet das Bild kachelweise auf der Grafikkarte und speichert es ab.
// Kamera und Lage des Tellers müssen zu js/stage/stage.js und js/stage/kuchen.js passen.
const canvas = document.getElementById("bild");
const status = document.getElementById("stand");
const params = new URLSearchParams(location.search);
const gl = canvas.getContext("webgl2", { preserveDrawingBuffer: true, antialias: false, alpha: true, premultipliedAlpha: false });
gl.getExtension("EXT_color_buffer_float");
gl.getExtension("EXT_float_blend");

export const CAMERA = { plate: [-2.75, 0, -3.6], scale: 1.1, target: [-1.5, 0.3, -1.3], distance: 19, pitch: 47, yaw: 14, look: [-0.02, 0.38, 0], span: [2.48, 2.02] };

const radians = (degrees) => (degrees * Math.PI) / 180;
const sub = (a, b) => a.map((v, i) => v - b[i]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };

function eyeSetup() {
  const pitch = radians(CAMERA.pitch), yaw = radians(CAMERA.yaw);
  const dir = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
  const eye = CAMERA.target.map((v, i) => v + dir[i] * CAMERA.distance - CAMERA.plate[i]).map((v) => v / CAMERA.scale);
  const away = sub(CAMERA.look, eye);
  const far = Math.hypot(...away);
  const forward = unit(away);
  const right = unit(cross(forward, [0, 1, 0]));
  const up = cross(right, forward);
  return { eye, forward, right, up, span: CAMERA.span.map((v) => v / far) };
}

const vertex = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

function program(fragment) {
  const p = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(p, shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(shader));
    }
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(p));
  }
  return p;
}

/* ---------- Eierbecher: Querschnitt ---------- */

// Halbmesser und Höhe, von der Unterseite außen hoch, über den Rand und innen wieder hinunter
const CUP = [
  [0, 0.045], [0.2, 0.045], [0.38, 0.035], [0.425, 0.002], [0.475, 0.002], [0.497, 0.03], [0.487, 0.07], [0.43, 0.112], [0.31, 0.175], [0.205, 0.265],
  [0.158, 0.37], [0.172, 0.455], [0.265, 0.53], [0.40, 0.635], [0.508, 0.82], [0.561, 1.03], [0.573, 1.22], [0.578, 1.39],
  [0.582, 1.43], [0.571, 1.449], [0.553, 1.434], [0.542, 1.37], [0.536, 1.22], [0.522, 1.03], [0.468, 0.84], [0.365, 0.68], [0.22, 0.585], [0.1, 0.558], [0, 0.553]
];
// Weiche Linie durch die Punkte, danach in gleich langen Schritten abgelaufen
function cupPath(count = 1024) {
  const fine = [];
  const at = (i) => CUP[Math.min(CUP.length - 1, Math.max(0, i))];
  for (let i = 0; i < CUP.length - 1; i += 1) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    // zentripetal, damit enge Bögen nicht überschwingen
    const gap = (p, q) => Math.max(1e-4, Math.sqrt(Math.hypot(q[0] - p[0], q[1] - p[1])));
    const t1 = gap(a, b), t2 = t1 + gap(b, c), t3 = t2 + gap(c, d);
    for (let k = 0; k < 60; k += 1) {
      const t = t1 + ((t2 - t1) * k) / 60;
      fine.push([0, 1].map((n) => {
        const a1 = (a[n] * (t1 - t) + b[n] * t) / t1;
        const a2 = (b[n] * (t2 - t) + c[n] * (t - t1)) / (t2 - t1);
        const a3 = (c[n] * (t3 - t) + d[n] * (t - t2)) / (t3 - t2);
        const b1 = (a1 * (t2 - t) + a2 * t) / t2;
        const b2 = (a2 * (t3 - t) + a3 * (t - t1)) / (t3 - t1);
        return (b1 * (t2 - t) + b2 * (t - t1)) / (t2 - t1);
      }));
    }
  }
  fine.push(CUP[CUP.length - 1]);
  const length = [0];
  for (let i = 1; i < fine.length; i += 1) length.push(length[i - 1] + Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]));
  const total = length[length.length - 1];
  const points = [];
  for (let n = 0, i = 0; n < count; n += 1) {
    const want = (total * n) / (count - 1);
    while (i < fine.length - 2 && length[i + 1] < want) i += 1;
    const f = Math.min(1, (want - length[i]) / Math.max(1e-9, length[i + 1] - length[i]));
    points.push([Math.max(0, fine[i][0] + (fine[i + 1][0] - fine[i][0]) * f), fine[i][1] + (fine[i + 1][1] - fine[i][1]) * f]);
  }
  return points.map(([r, y], n) => {
    const p = points[Math.max(0, n - 2)], q = points[Math.min(count - 1, n + 2)];
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    return [r, y, (q[1] - p[1]) / l, -(q[0] - p[0]) / l];
  });
}

function cupTextures() {
  const path = cupPath();
  const line = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, line);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, path.length, 1, 0, gl.RGBA, gl.FLOAT, new Float32Array(path.flat()));
  for (const name of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, name, gl.NEAREST);
  // Abstandsfeld, Ausschnitt wie CUP_FIELD in szene.glsl
  const w = 160, h = 340;
  const field = new Float32Array(w * h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const px = ((x + 0.5) / w) * 0.8, py = -0.1 + ((y + 0.5) / h) * 1.7;
      let best = 1e9, inside = false;
      for (let n = 1; n < path.length; n += 1) {
        const [ax, ay] = path[n - 1], [bx, by] = path[n];
        const dx = bx - ax, dy = by - ay;
        const t = Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
        best = Math.min(best, (px - ax - dx * t) ** 2 + (py - ay - dy * t) ** 2);
        if (ay > py !== by > py && px < ax + ((py - ay) / dy) * dx) inside = !inside;
      }
      field[y * w + x] = Math.sqrt(best) * (inside ? -1 : 1);
    }
  }
  const shape = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, shape);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, w, h, 0, gl.RED, gl.FLOAT, field);
  for (const name of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, name, gl.LINEAR);
  for (const name of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, name, gl.CLAMP_TO_EDGE);
  return { path, line, shape };
}
const cup = cupTextures();

let view = null;
const wait = () => new Promise((resolve) => { const c = new MessageChannel(); c.port1.onmessage = resolve; c.port2.postMessage(0); });
const source = await (await fetch("szene.glsl")).text();
const started = performance.now();
const tracer = program(source);
status.textContent = `Ofen bereit (${Math.round(performance.now() - started)} ms)`;
gl.bindVertexArray(gl.createVertexArray());

// Rechnet eine Ebene und gibt die Summe aller Durchgänge als Float-Feld zurück
export async function bake({ layer = 0, first = 0, width = 620, height = Math.round(width * CAMERA.span[1] / CAMERA.span[0]), passes = 16, tile = 128, plateOnly = false, likoer = false, becher = false, sheet = 0, onPass = () => {} } = {}) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, width, height);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  const buffer = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  gl.viewport(0, 0, width, height);
  gl.disable(gl.SCISSOR_TEST);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.useProgram(tracer);
  const at = (name) => gl.getUniformLocation(tracer, name);
  const now = view || eyeSetup();
  gl.uniform2f(at("uSize"), width, height);
  gl.uniform1i(at("uLayer"), layer);
  gl.uniform1i(at("uPlateOnly"), plateOnly ? 1 : 0);
  gl.uniform1i(at("uLikoer"), likoer ? 1 : 0);
  gl.uniform1i(at("uBecher"), becher ? 1 : 0);
  gl.uniform1i(at("uSheet"), sheet);
  gl.uniform1i(at("uCupShape"), 1);
  gl.uniform1i(at("uCupPath"), 2);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, cup.shape);
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D, cup.line);
  gl.activeTexture(gl.TEXTURE0);
  gl.uniform3fv(at("uEye"), now.eye);
  gl.uniform3fv(at("uRight"), now.right);
  gl.uniform3fv(at("uUp"), now.up);
  gl.uniform3fv(at("uForward"), now.forward);
  gl.uniform2fv(at("uSpan"), now.span);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);
  gl.enable(gl.SCISSOR_TEST);
  const frame = at("uFrame");
  const pixel = new Float32Array(4);
  const result = new Float32Array(width * height * 4);
  for (let pass = 0; pass < passes; pass += 1) {
    gl.uniform1i(frame, first + pass + 1);
    for (let y = 0; y < height; y += tile) {
      for (let x = 0; x < width; x += tile) {
        gl.scissor(x, y, tile, tile);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.flush();
      }
    }
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, pixel); // wartet auf die Grafikkarte
    if (gl.isContextLost()) throw new Error("Die Grafikkarte hat abgebrochen. Seite neu laden, notfalls kleinere Kacheln (tile)");
    status.textContent = `Ebene ${layer}: ${pass + 1} / ${passes}`;
    onPass(pass);
    await wait();
  }
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.FLOAT, result);
  gl.disable(gl.SCISSOR_TEST);
  gl.disable(gl.BLEND);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(buffer);
  gl.deleteTexture(texture);
  return { data: result, width, height, passes };
}

const EXPOSURE = 0.76;

// Dieselbe Tonwertkurve wie three.NeutralToneMapping
function tone(r, g, b) {
  const s = 0.76, d = 0.15;
  const x = Math.min(r, g, b);
  const off = x < 0.08 ? x - 6.25 * x * x : 0.04;
  r -= off; g -= off; b -= off;
  const p = Math.max(r, g, b);
  if (p < s) return [r, g, b];
  const e = 1 - s;
  const n = 1 - (e * e) / (p + e - s);
  r *= n / p; g *= n / p; b *= n / p;
  const mix = 1 - 1 / (d * (p - n) + 1);
  return [r + (n - r) * mix, g + (n - g) * mix, b + (n - b) * mix];
}
const encode = (v) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.max(v, 0) ** (1 / 2.4) - 0.055);

// Summe → Mittelwert je Bildpunkt, oberste Zeile zuerst; Alpha = getroffener Anteil
export function average({ data, width, height, passes }) {
  const color = new Float32Array(width * height * 3);
  const alpha = new Float32Array(width * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const from = ((height - 1 - y) * width + x) * 4;
      const to = y * width + x;
      const hits = data[from + 3];
      alpha[to] = hits / passes;
      for (let c = 0; c < 3 && hits > 0; c += 1) {
        color[to * 3 + c] = data[from + c] / hits;
      }
    }
  }
  return { color, alpha, width, height };
}

// Entrauschen: Licht ohne Eigenfarbe weichzeichnen, aber nur auf derselben Fläche (Farbe und Richtung gleich)
export function denoise(image, albedo, normal, { levels = 3, light = 0.5 } = {}) {
  const { width, height, alpha } = image;
  const size = width * height;
  let from = new Float32Array(size * 3);
  for (let i = 0; i < size * 3; i += 1) {
    from[i] = image.color[i] / (albedo.color[i] + 0.03);
  }
  const kernel = [0.0625, 0.25, 0.375, 0.25, 0.0625];
  for (let level = 0; level < levels; level += 1) {
    const step = 1 << level;
    const sigma = light / (1 << level);
    const to = new Float32Array(size * 3);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const i = y * width + x;
        if (alpha[i] === 0) continue;
        const a = i * 3;
        const lum = from[a] + from[a + 1] + from[a + 2];
        let sum = 0, r = 0, g = 0, b = 0;
        for (let v = -2; v <= 2; v += 1) {
          const yy = y + v * step;
          if (yy < 0 || yy >= height) continue;
          for (let u = -2; u <= 2; u += 1) {
            const xx = x + u * step;
            if (xx < 0 || xx >= width) continue;
            const j = yy * width + xx;
            if (alpha[j] === 0) continue;
            const k = j * 3;
            const facing = normal.color[a] * normal.color[k] + normal.color[a + 1] * normal.color[k + 1] + normal.color[a + 2] * normal.color[k + 2];
            if (facing < 0.5) continue;
            const dl = (from[k] + from[k + 1] + from[k + 2] - lum) / (lum * sigma + 0.05);
            const da = Math.abs(albedo.color[a] - albedo.color[k]) + Math.abs(albedo.color[a + 1] - albedo.color[k + 1]) + Math.abs(albedo.color[a + 2] - albedo.color[k + 2]);
            const w = kernel[u + 2] * kernel[v + 2] * Math.exp(-dl * dl - da * 6) * facing ** 24 * alpha[j];
            sum += w; r += from[k] * w; g += from[k + 1] * w; b += from[k + 2] * w;
          }
        }
        if (sum > 0) { to[a] = r / sum; to[a + 1] = g / sum; to[a + 2] = b / sum; } else { to[a] = from[a]; to[a + 1] = from[a + 1]; to[a + 2] = from[a + 2]; }
      }
    }
    from = to;
  }
  const color = new Float32Array(size * 3);
  for (let i = 0; i < size * 3; i += 1) {
    color[i] = from[i] * (albedo.color[i] + 0.03);
  }
  return { ...image, color };
}

export function develop({ color, alpha, width, height }, opaque = false) {
  const image = new ImageData(width, height);
  for (let i = 0; i < width * height; i += 1) {
    const c = tone(color[i * 3] * EXPOSURE, color[i * 3 + 1] * EXPOSURE, color[i * 3 + 2] * EXPOSURE);
    image.data[i * 4] = encode(c[0]);
    image.data[i * 4 + 1] = encode(c[1]);
    image.data[i * 4 + 2] = encode(c[2]);
    image.data[i * 4 + 3] = opaque ? 255 : Math.round(alpha[i] * 255);
  }
  return image;
}

// Farben über den Rand hinaus verlängern, damit beim Skalieren keine dunklen Säume entstehen
export function bleed(image) {
  const { width, height } = image;
  let level = { w: width, h: height, c: new Float32Array(width * height * 3), a: new Float32Array(width * height) };
  for (let i = 0; i < width * height; i += 1) {
    const a = image.alpha[i] > 0.6 ? 1 : 0;
    level.a[i] = a;
    for (let k = 0; k < 3; k += 1) level.c[i * 3 + k] = image.color[i * 3 + k] * a;
  }
  const stack = [level];
  while (level.w > 1 || level.h > 1) {
    const w = Math.max(1, Math.ceil(level.w / 2)), h = Math.max(1, Math.ceil(level.h / 2));
    const next = { w, h, c: new Float32Array(w * h * 3), a: new Float32Array(w * h) };
    for (let y = 0; y < level.h; y += 1) {
      for (let x = 0; x < level.w; x += 1) {
        const i = y * level.w + x, j = (y >> 1) * w + (x >> 1);
        next.a[j] += level.a[i];
        for (let k = 0; k < 3; k += 1) next.c[j * 3 + k] += level.c[i * 3 + k];
      }
    }
    for (let j = 0; j < w * h; j += 1) {
      if (next.a[j] > 0) {
        for (let k = 0; k < 3; k += 1) next.c[j * 3 + k] /= next.a[j];
        next.a[j] = 1;
      }
    }
    stack.push(next);
    level = next;
  }
  for (let n = stack.length - 2; n >= 0; n -= 1) {
    const fine = stack[n], coarse = stack[n + 1];
    for (let y = 0; y < fine.h; y += 1) {
      for (let x = 0; x < fine.w; x += 1) {
        const i = y * fine.w + x;
        if (fine.a[i] > 0) continue;
        const j = (y >> 1) * coarse.w + (x >> 1);
        for (let k = 0; k < 3; k += 1) fine.c[i * 3 + k] = coarse.c[j * 3 + k];
      }
    }
  }
  const color = Float32Array.from(image.color);
  for (let i = 0; i < width * height; i += 1) {
    if (image.alpha[i] <= 0.6) {
      for (let k = 0; k < 3; k += 1) color[i * 3 + k] = stack[0].c[i * 3 + k];
    }
  }
  return { ...image, color };
}

export function display(image) {
  let sheet = document.getElementById("ansicht");
  if (!sheet) {
    sheet = document.createElement("canvas");
    sheet.id = "ansicht";
    canvas.replaceWith(sheet);
  }
  sheet.width = image.width;
  sheet.height = image.height;
  sheet.getContext("2d").putImageData(image, 0, 0);
  return sheet;
}
const blob = (image, type, quality) => new Promise((resolve) => display(image).toBlob(resolve, type, quality));

export async function put(name, body) {
  const answer = await fetch(name, { method: "PUT", body });
  if (!answer.ok) throw new Error(`${name}: ${answer.status}`);
}

/* ---------- Fertige Dateien für die Website ---------- */

const GRID = { cols: 168, rows: 137 };

// Tiefe an den Gitterpunkten; 0 = hier ist nichts
async function relief(layer, options = {}) {
  const { cols, rows } = GRID;
  // Gitterpunkte liegen auf den Bildrändern, deshalb wird ein Bild mit einer Randreihe gerechnet
  const full = eyeSetup();
  view = { ...full, span: [full.span[0] * cols / (cols - 1), full.span[1] * rows / (rows - 1)] };
  const { data } = await bake({ layer, width: cols, height: rows, passes: 1, ...options });
  view = null;
  let depth = new Float32Array(cols * rows);
  let second = new Float32Array(cols * rows);
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      depth[y * cols + x] = Math.max(0, data[((rows - 1 - y) * cols + x) * 4]);
      second[y * cols + x] = data[((rows - 1 - y) * cols + x) * 4 + 1];
    }
  }
  // Rand um zwei Maschen verlängern, die Maske schneidet später genau aus
  for (let round = 0; round < 3; round += 1) {
    const next = Float32Array.from(depth);
    const nextSecond = Float32Array.from(second);
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        if (depth[y * cols + x] > 0) continue;
        let sum = 0, count = 0, other = 0;
        for (let v = -1; v <= 1; v += 1) {
          for (let u = -1; u <= 1; u += 1) {
            const xx = x + u, yy = y + v;
            if (xx < 0 || yy < 0 || xx >= cols || yy >= rows) continue;
            const value = depth[yy * cols + xx];
            if (value > 0) { sum += value; other += second[yy * cols + xx]; count += 1; }
          }
        }
        if (count) {
          next[y * cols + x] = sum / count;
          nextSecond[y * cols + x] = other / count;
        }
      }
    }
    depth = next;
    second = nextSecond;
  }
  return options.likoer ? [depth, second] : depth;
}

export async function backen({ width = 1536, plate = 64, cake = 104, shadow = 96, aux = 12 } = {}) {
  const from = performance.now();
  const layers = {};
  for (const [name, layer, passes, plateOnly] of [["teller", 1, plate, true], ["stueck", 2, cake, false]]) {
    const image = average(await bake({ layer, width, passes }));
    const albedo = average(await bake({ layer: 6, plateOnly, width, passes: aux }));
    const normal = average(await bake({ layer: 7, plateOnly, width, passes: aux }));
    const clean = denoise(image, albedo, normal, { levels: 3, light: 0.32 });
    layers[name] = clean;
    await put(`kuchen-${name}.webp`, await blob(develop(bleed(clean), true), "image/webp", 0.86));
    await put(`roh-${name}.png`, await blob(develop(clean), "image/png"));
  }

  // Masken: Rot = Teller, Grün = Kuchen, Blau = Schatten auf dem Tisch
  const raw = await bake({ layer: 5, width: width / 4, passes: shadow });
  const { height } = layers.teller;
  const shade = new Float32Array(raw.width * raw.height);
  for (let y = 0; y < raw.height; y += 1) {
    for (let x = 0; x < raw.width; x += 1) {
      const i = ((raw.height - 1 - y) * raw.width + x) * 4;
      const rim = Math.min(x, raw.width - 1 - x, y, raw.height - 1 - y) / (raw.width * 0.09);
      shade[y * raw.width + x] = Math.max(0, 1 - raw.data[i] / raw.data[i + 1]) * Math.min(1, rim) ** 1.5;
    }
  }
  let soft = shade;
  for (let round = 0; round < 3; round += 1) {
    const flat = soft;
    soft = Float32Array.from(flat);
    for (let y = 2; y < raw.height - 2; y += 1) {
      for (let x = 2; x < raw.width - 2; x += 1) {
        let sum = 0;
        for (let v = -2; v <= 2; v += 1) {
          for (let u = -2; u <= 2; u += 1) sum += flat[(y + v) * raw.width + x + u];
        }
        soft[y * raw.width + x] = sum / 25;
      }
    }
  }
  const mask = new ImageData(width, height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = y * width + x;
      const sx = Math.min(raw.width - 1.001, Math.max(0, (x + 0.5) / 4 - 0.5)), sy = Math.min(raw.height - 1.001, Math.max(0, (y + 0.5) / 4 - 0.5));
      const x0 = Math.floor(sx), y0 = Math.floor(sy), fx = sx - x0, fy = sy - y0;
      const at = (u, v) => soft[(y0 + v) * raw.width + x0 + u];
      const s = (at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fy) + (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fy;
      mask.data.set([layers.teller.alpha[i] * 255, layers.stueck.alpha[i] * 255, Math.max(0, s - 0.012) * 255, 255], i * 4);
    }
  }
  await put("kuchen-masken.webp", await blob(mask, "image/webp", 1)); // Qualität 1 = verlustfrei

  // Form: Kopfzeile mit der Kamera, danach die Tiefen beider Ebenen als 16-Bit-Zahlen
  const depths = [await relief(3), await relief(4)];
  const values = depths.flatMap((depth) => Array.from(depth)).filter((value) => value > 0);
  const near = Math.min(...values), far = Math.max(...values);
  const { eye, right, up, forward, span } = eyeSetup();
  const head = new Float32Array([GRID.cols, GRID.rows, near, far, ...CAMERA.plate, CAMERA.scale, ...eye, ...right, ...up, ...forward, ...span]);
  const body = new Uint16Array(GRID.cols * GRID.rows * 2);
  depths.forEach((depth, n) => depth.forEach((value, i) => {
    body[n * GRID.cols * GRID.rows + i] = value > 0 ? 1 + Math.round(((value - near) / (far - near)) * 65534) : 0;
  }));
  await put("kuchen-form.bin", new Blob([head, body]));
  return `gebacken in ${((performance.now() - from) / 1000).toFixed(0)} s`;
}

/* ---------- Winter: Eierlikör und Eierbecher ---------- */

const SHEET = { width: 1024, wall: 704, small: 256 };
const CUP_RANGE = 1.6; // hellste Stelle auf dem Becherbild, die Website rechnet sie wieder hoch

// Nur so viele Punkte behalten, wie die Rundungen brauchen
function thin(path, tolerance = 0.0007) {
  const keep = new Set([0, path.length - 1]);
  const split = (a, b) => {
    const [ax, ay] = path[a], [bx, by] = path[b];
    const l = Math.hypot(bx - ax, by - ay) || 1e-9;
    let worst = 0, at = -1;
    for (let i = a + 1; i < b; i += 1) {
      const d = Math.abs((path[i][0] - ax) * (by - ay) - (path[i][1] - ay) * (bx - ax)) / l;
      if (d > worst) { worst = d; at = i; }
    }
    if (worst > tolerance) { keep.add(at); split(a, at); split(at, b); }
  };
  split(0, path.length - 1);
  return [...keep].sort((a, b) => a - b).map((i) => [...path[i], i / (path.length - 1)]);
}

// Dreimal gemittelt ergibt eine weiche Glocke
function soften(from, width, height, reach) {
  let flat = from;
  for (let round = 0; round < 3; round += 1) {
    const next = Float32Array.from(flat);
    for (let y = reach; y < height - reach; y += 1) {
      for (let x = reach; x < width - reach; x += 1) {
        let sum = 0;
        for (let v = -reach; v <= reach; v += 1) {
          for (let u = -reach; u <= reach; u += 1) sum += flat[(y + v) * width + x + u];
        }
        next[y * width + x] = sum / (2 * reach + 1) ** 2;
      }
    }
    flat = next;
  }
  return flat;
}

export async function einschenken({ width = 1536, likoer = 80, wall = 160, small = 160, shadow = 200, aux = 10, parts = "kuchen,becher" } = {}) {
  const from = performance.now();
  if (parts.includes("kuchen")) {
    const scene = { likoer: true };
    const image = average(await bake({ layer: 8, width, passes: likoer, tile: 64, ...scene }));
    const albedo = average(await bake({ layer: 6, width, passes: aux, ...scene }));
    const normal = average(await bake({ layer: 7, width, passes: aux, ...scene }));
    const clean = denoise(image, albedo, normal, { levels: 3, light: 0.28 });
    await put("likoer-kuchen.webp", await blob(develop(bleed(clean), true), "image/webp", 0.92));
    const mask = new ImageData(clean.width, clean.height);
    for (let i = 0; i < clean.alpha.length; i += 1) mask.data.set([clean.alpha[i] * 255, clean.alpha[i] * 255, clean.alpha[i] * 255, 255], i * 4);
    await put("likoer-maske.webp", await blob(mask, "image/webp", 1));
    // Gleiches Gitter und gleiche Kamera wie kuchen-form.bin, dazu die Ankunftszeit des Likörs
    const [depth, time] = await relief(9, scene);
    const values = Array.from(depth).filter((value) => value > 0);
    const near = Math.min(...values), far = Math.max(...values);
    const body = new Uint16Array(depth.length);
    const when = new Uint8Array(depth.length);
    depth.forEach((value, i) => {
      body[i] = value > 0 ? 1 + Math.round(((value - near) / (far - near)) * 65534) : 0;
      when[i] = Math.round(Math.min(1, Math.max(0, time[i])) * 255);
    });
    await put("likoer-form.bin", new Blob([new Float32Array([near, far]), body, when]));
  }
  if (parts.includes("becher")) {
    const sheet = new ImageData(SHEET.width, SHEET.wall + SHEET.small);
    const paste = ({ color, width: w, height: h }, left, top) => {
      for (let y = 0; y < h; y += 1) {
        for (let x = 0; x < w; x += 1) {
          const i = (y * w + x) * 3, to = ((top + y) * SHEET.width + left + x) * 4;
          for (let c = 0; c < 3; c += 1) sheet.data[to + c] = encode((color[i + c] * EXPOSURE) / CUP_RANGE);
          sheet.data[to + 3] = 255;
        }
      }
    };
    const flat = async (layer, size, passes, scene) => {
      const image = average(await bake({ layer, ...size, passes, ...scene }));
      const albedo = average(await bake({ layer: 6, sheet: layer, ...size, passes: aux, ...scene }));
      const normal = average(await bake({ layer: 7, sheet: layer, ...size, passes: aux, ...scene }));
      return denoise(image, albedo, normal, { levels: 4, light: 0.4 });
    };
    // Bild oben: Becher rundherum abgewickelt. Darunter links der Likörspiegel, daneben der Schatten auf dem Tisch
    paste(await flat(10, { width: SHEET.width, height: SHEET.wall }, wall, { becher: true }), 0, 0);
    const square = { width: SHEET.small, height: SHEET.small };
    paste(await flat(11, square, small, { becher: true, likoer: true }), 0, SHEET.wall);
    const raw = await bake({ layer: 12, ...square, passes: shadow, becher: true });
    const dark = Float32Array.from({ length: SHEET.small ** 2 }, (_, i) => 1 - raw.data[i * 4] / raw.data[i * 4 + 1]);
    const soft = soften(dark, SHEET.small, SHEET.small, 3);
    for (let y = 0; y < SHEET.small; y += 1) {
      for (let x = 0; x < SHEET.small; x += 1) {
        const i = (SHEET.small - 1 - y) * SHEET.small + x;
        const rim = Math.min(x, SHEET.small - 1 - x, y, SHEET.small - 1 - y) / (SHEET.small * 0.1);
        const shade = Math.max(0, soft[i] - 0.015) * Math.min(1, rim) ** 1.5 * 255;
        sheet.data.set([shade, shade, shade, 255], ((SHEET.wall + y) * SHEET.width + SHEET.small + x) * 4);
      }
    }
    await put("eierbecher.webp", await blob(sheet, "image/webp", 0.9));
    const points = thin(cup.path);
    await put("eierbecher-form.bin", new Blob([new Float32Array(points.flat())]));
  }
  return `eingeschenkt in ${((performance.now() - from) / 1000).toFixed(0)} s`;
}

window.ofen = { einschenken, bake, average, denoise, develop, display, put, backen, CAMERA, eyeSetup };
const png = (view) => new Promise((resolve) => view.toBlob(resolve, "image/png"));
let queue = Promise.resolve();
// Aufträge nacheinander abarbeiten und als Bild ablegen
window.auftrag = (name, job) => {
  queue = queue.then(async () => {
    status.textContent = "läuft";
    const text = await job();
    if (name.endsWith(".png")) await put(name, await png(document.getElementById("ansicht")));
    status.textContent = `${name} ${text}`;
  }).catch((error) => { status.textContent = `Fehler: ${error.message}`; put("fehler.json", JSON.stringify(error.stack)); });
  return name;
};
// Ausschnitt groß rechnen: x, y = Mitte im Bild (0..1), part = Bildanteil
window.lupe = async (x, y, part, options = {}) => {
  const full = eyeSetup();
  const shift = [(x * 2 - 1) * full.span[0], (1 - y * 2) * full.span[1]];
  view = {
    ...full,
    forward: full.forward.map((v, i) => v + full.right[i] * shift[0] + full.up[i] * shift[1]),
    span: full.span.map((v) => v * part)
  };
  const text = await window.probe(options);
  view = null;
  return text;
};
// Den Eierbecher allein ansehen, aus derselben Richtung wie auf der Website
window.becher = async ({ half = 1.05, pitch = CAMERA.pitch, ...options } = {}) => {
  const p = radians(pitch), y = radians(CAMERA.yaw);
  const dir = [Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)];
  const forward = dir.map((v) => -v);
  const right = unit(cross(forward, [0, 1, 0]));
  view = { eye: dir.map((v, i) => v * 17 + [0, 0.7, 0][i]), forward, right, up: cross(right, forward), span: [half / 17, half / 17] };
  const text = await window.probe({ width: 640, height: 640, becher: true, likoer: true, ...options });
  view = null;
  return text;
};
window.probe = async (options = {}) => {
  const from = performance.now();
  const raw = await bake({ passes: 24, ...options });
  display(develop(average(raw), options.layer === 6 || options.layer === 7));
  return `fertig in ${((performance.now() - from) / 1000).toFixed(1)} s`;
};
if (params.has("probe")) {
  await window.probe({ width: Number(params.get("breite") || 620), passes: Number(params.get("probe") || 24) });
}
