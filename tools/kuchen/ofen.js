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

let view = null;
const wait = () => new Promise((resolve) => { const c = new MessageChannel(); c.port1.onmessage = resolve; c.port2.postMessage(0); });
const source = await (await fetch("szene.glsl")).text();
const started = performance.now();
const tracer = program(source);
status.textContent = `Ofen bereit (${Math.round(performance.now() - started)} ms)`;
gl.bindVertexArray(gl.createVertexArray());

// Rechnet eine Ebene und gibt die Summe aller Durchgänge als Float-Feld zurück
export async function bake({ layer = 0, first = 0, width = 620, height = Math.round(width * CAMERA.span[1] / CAMERA.span[0]), passes = 16, tile = 128, plateOnly = false, onPass = () => {} } = {}) {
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
      }
      gl.flush();
    }
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, pixel); // wartet auf die Grafikkarte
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
async function relief(layer) {
  const { cols, rows } = GRID;
  // Gitterpunkte liegen auf den Bildrändern, deshalb wird ein Bild mit einer Randreihe gerechnet
  const full = eyeSetup();
  view = { ...full, span: [full.span[0] * cols / (cols - 1), full.span[1] * rows / (rows - 1)] };
  const { data } = await bake({ layer, width: cols, height: rows, passes: 1 });
  view = null;
  let depth = new Float32Array(cols * rows);
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      depth[y * cols + x] = Math.max(0, data[((rows - 1 - y) * cols + x) * 4]);
    }
  }
  // Rand um zwei Maschen verlängern, die Maske schneidet später genau aus
  for (let round = 0; round < 3; round += 1) {
    const next = Float32Array.from(depth);
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        if (depth[y * cols + x] > 0) continue;
        let sum = 0, count = 0;
        for (let v = -1; v <= 1; v += 1) {
          for (let u = -1; u <= 1; u += 1) {
            const xx = x + u, yy = y + v;
            if (xx < 0 || yy < 0 || xx >= cols || yy >= rows) continue;
            const value = depth[yy * cols + xx];
            if (value > 0) { sum += value; count += 1; }
          }
        }
        if (count) next[y * cols + x] = sum / count;
      }
    }
    depth = next;
  }
  return depth;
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

window.ofen = { bake, average, denoise, develop, display, put, backen, CAMERA, eyeSetup };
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
window.probe = async (options = {}) => {
  const from = performance.now();
  const raw = await bake({ passes: 24, ...options });
  display(develop(average(raw)));
  return `fertig in ${((performance.now() - from) / 1000).toFixed(1)} s`;
};
if (params.has("probe")) {
  await window.probe({ width: Number(params.get("breite") || 620), passes: Number(params.get("probe") || 24) });
}
