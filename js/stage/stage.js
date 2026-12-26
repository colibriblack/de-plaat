// Die Reise der roten Platte. Eine Leinwand hinter der Seite, gesteuert vom Scrollen.
import * as THREE from "/vendor/three-0.188.0/three.module.js";
import { drawLabel, loadWordmark, makeCanvas } from "/js/art.js";
import { createDisc } from "/js/stage/disc.js";
import { loadEggcup } from "/js/stage/eierbecher.js";
import { loadCake } from "/js/stage/kuchen.js";
import {
  PAINTING, canvasTexture, createBrush, createCrate, createCup, createPainting, createSteam, createTurntable, createWineGlass
} from "/js/stage/props.js";

const { clamp, damp, degToRad, lerp, smoothstep } = THREE.MathUtils;
const FOV = 30;
const REVOLUTION = 1.8; // Sekunden je Umdrehung bei 33⅓
const ORDER = ["hero", "vinyl", "kaffee", "flip", "wein", "kunst"];

// Stationen der Reise. wide = Text daneben, tall = Text darunter (Handy).
// Auf dem Handy wird der freie Platz über dem Text gemessen, siehe measure().
const KEYS = {
  hero: {
    pos: [0, 0, 0], tilt: -90, radius: 1.5, pitch: 50, yaw: -20,
    wide: { target: [0.42, -0.25, 0.05], fit: [5.5, 4.5], area: [0.505, 0.84], shift: [0.243, 0.0] },
    tall: { target: [0.42, -0.25, 0], fit: [5.4, 4.2], shiftX: 0.02 }
  },
  vinyl: {
    pos: [0, 1.62, 0.6], tilt: -9, radius: 1.5, pitch: 13, yaw: -16,
    wide: { target: [0, 0.62, 0], fit: [4.7, 5.5], area: [0.5, 0.84], shift: [0.225, -0.03] },
    tall: { target: [0, 0.72, 0], fit: [4.4, 5.3], shiftX: 0.0 }
  },
  kaffee: {
    pos: [0, 0.98, 0], tilt: -90, radius: 1.125, pitch: 47, yaw: 14,
    // Blickrichtung und Ziel stecken auch im vorab gerechneten Kuchen, siehe CAMERA in tools/kuchen/ofen.js
    wide: { target: [-1.5, 0.3, -1.3], fit: [7.4, 6.3], area: [0.52, 0.86], shift: [-0.25, 0.0] },
    tall: { target: [-1.5, 0.3, -1.3], fit: [6.9, 5.8], shiftX: -0.02 }
  },
  flip: {
    pos: [0, 0, 0], tilt: 0, radius: 1.75, pitch: 0, yaw: 0,
    wide: { target: [0, 0, 0], fit: [3.9, 3.9], area: [0.9, 0.7], shift: [0, 0.09] },
    tall: { target: [0, 0, 0], fit: [3.9, 3.9], shiftX: 0 }
  },
  wein: {
    pos: [0, 0, 0], tilt: -90, radius: 1.052, pitch: 12, yaw: 0,
    wide: { target: [0, -0.86, 0], fit: [3.6, 4.9], area: [0.5, 0.84], shift: [0.22, -0.03] },
    tall: { target: [0, -0.86, 0], fit: [3.2, 4.8], shiftX: 0 }
  },
  kunst: {
    pos: [PAINTING.record.x, PAINTING.record.y, 0], tilt: PAINTING.tilt, radius: PAINTING.record.radius, pitch: 0, yaw: 0,
    wide: { target: [0, 0, 0], fit: [6.3, 3.7], area: [0.66, 0.86], shift: [0.17, 0.0] },
    tall: { target: [0, 0, 0], fit: [6.2, 3.4], shiftX: 0 }
  }
};

const GROUND = { hero: "#e4e2df", vinyl: "#f3f2f0", kaffee: "#dedbd7", flip: "#d5232a", wein: "#1b1114", kunst: "#ffffff" };
const GROUND_EVENING = { ...GROUND, hero: "#55535b" };

const ease = (t) => t * t * (3 - 2 * t);
const mixKey = (a, b, t) => lerp(a, b, t);
const mixVec = (a, b, t) => a.map((value, index) => lerp(value, b[index], t));

// Wie gedimmt ist es abends an welcher Station (Reihenfolge wie ORDER)
const DUSK = [1, 0, 0, 1, 1, 0];

function studio(renderer, evening) {
  const scene = new THREE.Scene();
  const box = new THREE.BoxGeometry();
  const wall = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(evening ? "#4a4042" : "#a8a5a3"), side: THREE.BackSide }));
  wall.scale.set(20, 12, 20);
  scene.add(wall);
  const light = (x, y, z, w, h, d, power, color = "#ffffff") => {
    const mesh = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power) }));
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    scene.add(mesh);
  };
  if (evening) {
    light(0, 5.8, 0, 7, 0.1, 7, 2.8, "#fff1e6");
    light(-9.8, 1.5, -2, 0.1, 5, 5, 5, "#ffdcc4");
    light(7, 2, 9.8, 3, 4, 0.1, 3, "#fff4ec");
  } else {
    light(0, 5.8, 0, 9, 0.1, 9, 4.2);
    light(-9.8, 1.6, 0, 0.1, 6, 8, 7.5, "#fbfdff");
    light(9.8, 1, 3, 0.1, 5, 3, 3.2);
    light(0, 1, 9.8, 7, 3, 0.1, 1.8);
  }
  const floor = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: evening ? "#1d1718" : "#8a8684" }));
  floor.position.y = -5.8;
  floor.scale.set(20, 0.1, 20);
  scene.add(floor);
  const generator = new THREE.PMREMGenerator(renderer);
  const target = generator.fromScene(scene, 0.03);
  generator.dispose();
  return target.texture;
}

export async function createStage({ canvas, sections, reducedMotion, evening, winter = false, records, onScratch = () => {}, onTone = () => {}, onEggcup = () => {} }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance", alpha: false });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 60);
  scene.environment = studio(renderer, evening);
  scene.environmentIntensity = 0.62;
  const key = new THREE.DirectionalLight(evening ? "#fff1e6" : "#ffffff", evening ? 1.0 : 1.5);
  key.position.set(-4, 7, 4);
  scene.add(key);

  const [wordmark, paintingTexture] = await Promise.all([
    loadWordmark(),
    new THREE.TextureLoader().loadAsync("/assets/de-plaat-aquarell-vinyl-wein.jpg")
  ]);

  const labelTexture = (options) => {
    const label = makeCanvas(1024);
    drawLabel(label.getContext("2d"), 1024, { wordmark, ...options });
    return canvasTexture(label);
  };
  const disc = createDisc({
    a: labelTexture({ side: "Seite A", lines: ["Vinyl", "Kaffee"] }),
    b: labelTexture({ side: "Seite B", lines: ["Wein", "Kunst"] })
  });
  const crateLabels = records.map((record) => labelTexture({ title: record.artist, lines: record.title ? [record.title] : [] }));
  disc.uniforms.uEvening.value = evening ? 1 : 0;
  scene.add(disc.group);

  const turntable = createTurntable();
  const crate = createCrate(records, wordmark);
  const cup = createCup(wordmark);
  const steam = createSteam();
  steam.position.set(0, 2.55, 0);
  cup.group.add(steam);
  // Der Kuchen kommt nach, sobald er geladen ist. Ohne ihn steht die Tasse eben allein da.
  let cake = null;
  let eggcup = null;
  let cakeOrdered = false;
  function orderCake() {
    if (cakeOrdered) {
      return;
    }
    cakeOrdered = true;
    loadCake(renderer).then((loaded) => {
      cake = loaded;
      cup.group.add(cake.group);
      renderer.compile(cake.group, camera, scene);
      return winter ? loadEggcup(renderer, loaded, { reducedMotion, onChange: onEggcup }) : null;
    }).then((loaded) => {
      if (loaded) {
        eggcup = loaded;
        cup.group.add(eggcup.group);
        renderer.compile(cup.group, camera, scene);
        onEggcup("ready");
        measure();   // die Knöpfe brauchen Platz unter der Bühne
      }
    }).catch(() => {});
  }
  setTimeout(orderCake, 2500);
  const glass = createWineGlass();
  const painting = createPainting(paintingTexture);
  const brush = createBrush(renderer);
  scene.add(turntable.group, crate.group, cup.group, glass.group, painting.mesh);

  const state = {
    intro: reducedMotion ? 1 : 0, s: 0, targetS: 0, hold: 0, targetHold: 0,
    angle: 0, rate: reducedMotion ? 0 : 0.35, playing: false, needle: 0, lift: 1, progress: 0.05,
    stir: 0, ripple: 0, tilt: new THREE.Vector2(), tiltSpeed: new THREE.Vector2(),
    pointer: new THREE.Vector2(0, 0), sway: new THREE.Vector2(0, 0), scrollSpeed: 0,
    record: 0, shownRecord: 0, dip: 0, scratching: false, brushDown: 0, lastBrush: 0,
    active: true, tall: false, width: 0, height: 0, ratio: Math.min(window.devicePixelRatio || 1, 2)
  };
  const brushFrom = new THREE.Vector2(-1, -1);
  const brushTo = new THREE.Vector2(-1, -1);
  const rimRed = new THREE.Color("#d5232a");
  let bounds = [];
  let running = false;
  let last = 0;

  function measure() {
    const width = document.documentElement.clientWidth;
    const height = canvas.clientHeight || window.innerHeight;
    if (width !== state.width || height !== state.height) {
      state.width = width;
      state.height = height;
      renderer.setPixelRatio(state.ratio);
      renderer.setSize(width, height, false);
    }
    const view = window.innerHeight;
    bounds = sections.map((section) => {
      const rect = section.getBoundingClientRect();
      const top = rect.top + window.scrollY;
      return { start: top, end: top + Math.max(0, rect.height - view) };
    });
    state.tall = window.matchMedia("(max-width: 860px)").matches;
    if (state.tall) {
      const head = document.querySelector("[data-head]").offsetHeight;
      sections.forEach((section, index) => {
        const pin = section.querySelector(".scene-pin").getBoundingClientRect();
        const copy = section.querySelector(".scene-copy").getBoundingClientRect();
        const free = Math.max(height * 0.2, copy.top - pin.top - head);
        const layout = KEYS[ORDER[index]].tall;
        layout.area = [1, (free * 0.95) / height];
        layout.shift = [layout.shiftX, 0.5 - (head + free / 2) / height];
      });
    }
    readScroll();
  }

  function readScroll() {
    const y = window.scrollY;
    let s = bounds.length - 1;
    let hold = 1;
    for (let i = 0; i < bounds.length; i += 1) {
      const { start, end } = bounds[i];
      if (y <= end) {
        s = i;
        hold = end > start ? clamp((y - start) / (end - start), 0, 1) : 0;
        break;
      }
      const next = bounds[i + 1];
      if (next && y < next.start) {
        s = i + (y - end) / Math.max(1, next.start - end);
        hold = 0;
        break;
      }
    }
    state.targetS = s;
    state.targetHold = hold;
    if (s > 0.2) {
      orderCake();
    }
    if (reducedMotion) {
      state.targetS = Math.round(s);
      state.targetHold = Number.isInteger(s) ? hold : s > state.targetS ? 1 : 0;
    }
    const lastBound = bounds[bounds.length - 1];
    const visible = state.active && y < lastBound.end + window.innerHeight * 1.05;
    if (visible) {
      start();
    } else {
      running = false;
    }
  }

  const presence = (index, s) => {
    const distance = Math.abs(s - index);
    return distance >= 0.5 ? 0 : ease(clamp((0.5 - distance) / 0.44, 0, 1));
  };
  // Die Umgebung wechselt weicher als die Requisiten
  const nearness = (index, s) => ease(clamp(1 - Math.abs(s - index), 0, 1));

  function pose(dt, time) {
    const { s } = state;
    const index = clamp(Math.floor(s), 0, ORDER.length - 2);
    const t = clamp(s - index, 0, 1);
    const e = ease(t);
    const from = KEYS[ORDER[index]];
    const to = KEYS[ORDER[index + 1]];
    const layoutA = state.tall ? from.tall : from.wide;
    const layoutB = state.tall ? to.tall : to.wide;
    const aspect = state.width / state.height;

    // Kamera
    const target = mixVec(layoutA.target, layoutB.target, e);
    const reach = (layout) => Math.max(layout.fit[1] / layout.area[1], layout.fit[0] / (layout.area[0] * aspect)) / (2 * Math.tan(degToRad(FOV / 2)));
    const distance = mixKey(reach(layoutA), reach(layoutB), e);
    const shift = mixVec(layoutA.shift, layoutB.shift, e);
    const calm = 1 - nearness(5, s);
    const pitch = degToRad(mixKey(from.pitch, to.pitch, e) + state.sway.y * 2.2 * calm);
    const yaw = degToRad(mixKey(from.yaw, to.yaw, e) + state.sway.x * 3.6 * calm);
    camera.aspect = aspect;
    camera.position.set(
      target[0] + distance * Math.sin(yaw) * Math.cos(pitch),
      target[1] + distance * Math.sin(pitch),
      target[2] + distance * Math.cos(yaw) * Math.cos(pitch)
    );
    camera.lookAt(target[0], target[1], target[2]);
    camera.setViewOffset(state.width, state.height, -shift[0] * state.width, shift[1] * state.height, state.width, state.height);

    // Untergrund
    const ground = evening ? GROUND_EVENING : GROUND;
    const color = new THREE.Color(ground[ORDER[index]]).lerp(new THREE.Color(ground[ORDER[index + 1]]), smoothstep(t, 0.15, 0.85));
    renderer.setClearColor(color, 1);
    const tone = 0.3 * color.r + 0.59 * color.g + 0.11 * color.b < 0.24 ? "dark" : "light";
    if (tone !== state.tone) {
      state.tone = tone;
      onTone(tone);
    }
    painting.uniforms.uGround.value.copy(color);

    // Abends ist nur gedimmt, wo auch der Untergrund dunkel ist
    if (evening) {
      const dusk = mixKey(DUSK[index], DUSK[index + 1], smoothstep(t, 0.15, 0.85));
      scene.environmentIntensity = mixKey(1.25, 0.62, dusk);
      key.intensity = mixKey(1.7, 1, dusk);
      disc.uniforms.uEvening.value = dusk;
    }

    // Requisiten fahren wie auf einer Theaterbühne herein und hinaus
    const stage = [presence(0, s), presence(1, s), presence(2, s), presence(4, s)];
    [turntable.group, crate.group, cup.group, glass.group].forEach((group, i) => {
      group.visible = stage[i] > 0.001;
      group.position.y = -(1 - stage[i]) * 8.5;
    });
    painting.mesh.visible = s > 4.2;

    // Auftritt: erst fährt der Plattenspieler hoch, dann landet die Platte
    state.intro = Math.min(1, state.intro + dt / 1.7);
    const landing = 1 - ease(clamp((state.intro - 0.3) / 0.62, 0, 1));
    turntable.group.position.y -= (1 - ease(clamp(state.intro / 0.55, 0, 1))) * 5;

    // Die Scheibe
    const arc = Math.sin(t * Math.PI);
    const lifts = [0.5, 1.1, 0.4, 0.55, 0.25];
    const position = mixVec(from.pos, to.pos, e);
    let radius = mixKey(from.radius, to.radius, e);
    let tilt = mixKey(from.tilt, to.tilt, e);
    position[1] += arc * lifts[index] + (s < 1 ? landing * 3.6 : 0);
    tilt += s < 1 ? landing * 34 : 0;

    // In der Plattenkiste: Platte taucht in die Hülle und kommt mit der nächsten wieder hoch
    const inCrate = nearness(1, s);
    if (state.record !== state.shownRecord) {
      state.dip = Math.min(1, state.dip + dt * 5.2);
      if (state.dip >= 1) {
        state.shownRecord = state.record;
        disc.uniforms.uLabelCrate.value = crateLabels[state.shownRecord];
        disc.uniforms.uVinyl.value.set(records[state.shownRecord].vinyl);
      }
    } else {
      state.dip = Math.max(0, state.dip - dt * 3.4);
    }
    position[1] -= ease(state.dip) * 1.75 * inCrate;
    crate.update(state.record, reducedMotion ? 1 : dt);
    disc.uniforms.uCrate.value = smoothstep(inCrate, 0.55, 0.98);

    // Umdrehen
    let flip = 0;
    if (index >= 3 && s >= 4) {
      flip = Math.PI;
    } else if (s >= 3) {
      flip = t > 0 ? Math.PI : Math.PI * ease(clamp((state.hold - 0.18) / 0.6, 0, 1));
    }
    if (index === 3 || (index === 2 && s > 2)) {
      radius *= 1 + 0.06 * Math.sin(flip);
    }

    const coffee = index === 1 ? smoothstep(t, 0.45, 0.92) : index === 2 ? 1 - smoothstep(t, 0.05, 0.45) : 0;
    const wine = index === 3 ? smoothstep(t, 0.5, 0.94) : index === 4 ? 1 - smoothstep(t, 0.35, 0.85) : 0;
    const arrived = s >= 4.999 ? 1 : 0;
    const paint = index === 4 ? smoothstep(t, 0.4, 0.95) : 0;
    const reveal = arrived ? state.hold : 0;
    disc.uniforms.uCoffee.value = coffee;
    disc.uniforms.uWine.value = wine;
    disc.uniforms.uPaint.value = paint;
    disc.uniforms.uFade.value = 1 - smoothstep(reveal, 0.33, 0.47);
    painting.uniforms.uInk.value = reducedMotion ? 1 : smoothstep(reveal, 0.0, 0.42);
    painting.uniforms.uReveal.value = reducedMotion ? 1 : smoothstep(reveal, 0.3, 0.9);
    disc.mesh.visible = disc.uniforms.uFade.value > 0.001;

    // Schwappen und Rühren
    const push = clamp(state.scrollSpeed, -60, 60) * 0.004;
    state.tiltSpeed.x += (-state.tilt.x * 60 + state.sway.x * 1.2) * dt;
    state.tiltSpeed.y += (-state.tilt.y * 60 + push * 26) * dt;
    state.tiltSpeed.multiplyScalar(Math.exp(-2.6 * dt));
    state.tilt.addScaledVector(state.tiltSpeed, dt);
    state.tilt.clampLength(0, 0.12);
    const slosh = wine * (reducedMotion ? 0 : 1);
    state.ripple = damp(state.ripple, Math.min(1, state.tiltSpeed.length() * 0.9), 3, dt);
    disc.uniforms.uRipple.value = state.ripple;
    glass.uniforms.uTilt.value.set(state.tilt.x * slosh, state.tilt.y * slosh);
    // Der Wein steigt erst, wenn die Scheibe im Glas ankommt
    glass.uniforms.uFill.value = index === 3 ? lerp(-1.34, 0, smoothstep(t, 0.62, 0.97)) : 0;
    if (index === 4) {
      glass.uniforms.uFill.value = 0;
    }
    state.stir = damp(state.stir, 0, 0.35, dt);
    disc.uniforms.uStir.value = state.stir;

    disc.group.position.set(position[0], position[1], position[2]);
    disc.group.rotation.set(degToRad(tilt), 0, 0);
    disc.mesh.rotation.y = flip;
    disc.mesh.scale.setScalar(radius);
    disc.rim.visible = coffee < 0.35 && wine < 0.35 && paint < 0.2 && disc.mesh.visible;
    disc.rim.material.color.copy(disc.uniforms.uVinyl.value).lerp(rimRed, 1 - disc.uniforms.uCrate.value).multiplyScalar(0.55);
    if (slosh > 0.001) {
      disc.group.rotation.set(degToRad(tilt) - Math.atan(state.tilt.y) * slosh, 0, Math.atan(state.tilt.x) * slosh, "ZXY");
    } else {
      disc.group.rotation.order = "XYZ";
    }

    disc.uniforms.uTime.value = reducedMotion ? 4 : time;
    disc.uniforms.uSpin.value = -state.angle;
    turntable.platter.rotation.y = -state.angle;
    turntable.lamp.emissiveIntensity = state.playing ? 2.4 : 0.3;
    state.needle = damp(state.needle, state.playing ? 1 : 0, 3.2, dt);
    state.lift = damp(state.lift, state.playing && state.needle > 0.93 ? 0 : 1, 5, dt);
    turntable.pose(state.needle, state.lift, state.progress);
    steam.material.uniforms.uTime.value = time;
    steam.material.uniforms.uStrength.value = 0.85 * stage[2];
    steam.quaternion.copy(camera.quaternion);
    if (cake) {
      cake.opacity.value = Math.min(1, cake.opacity.value + dt * 3);
    }
    eggcup?.update(dt, camera);
  }

  function spin(dt) {
    const target = state.playing ? 1 : reducedMotion ? 0 : 0.12;
    if (!state.scratching) {
      state.rate = damp(state.rate, target, state.playing ? 3.2 : 1.7, dt);
      state.angle += (state.rate * dt * Math.PI * 2) / REVOLUTION;
    }
    if (state.playing) {
      state.progress = (state.progress + dt / 240) % 1;
    }
  }

  function frame(now) {
    if (!running) {
      return;
    }
    requestAnimationFrame(frame);
    const raw = (now - last) / 1000;
    last = now;
    const dt = clamp(raw, 0.001, 0.05);

    state.s = reducedMotion ? state.targetS : damp(state.s, state.targetS, 9, dt);
    if (Math.abs(state.s - state.targetS) < 0.0006) {
      state.s = state.targetS;
    }
    state.hold = damp(state.hold, state.targetHold, 8, dt);
    if (Math.floor(state.s) !== Math.floor(state.targetS)) {
      state.hold = state.targetHold;
    }
    state.sway.x = damp(state.sway.x, state.pointer.x, 2.4, dt);
    state.sway.y = damp(state.sway.y, state.pointer.y, 2.4, dt);
    state.scrollSpeed = damp(state.scrollSpeed, 0, 5, dt);
    spin(dt);
    pose(dt, now / 1000);

    if (painting.mesh.visible) {
      const recent = now - state.lastBrush < 90 ? 1 : 0;
      brush.step(brushFrom, brushTo, recent * state.brushDown);
      brushFrom.copy(brushTo);
      painting.uniforms.uBrush.value = brush.texture;
    }
    renderer.render(scene, camera);

    tune(raw);
  }

  // Langsame Geräte bekommen weniger Bildpunkte. Bringt das nichts (etwa weil der
  // Browser im Sparmodus ohnehin nur 30 Bilder zeigt), bleibt es beim scharfen Bild.
  const tuning = { frames: 0, sum: 0, before: 0, previous: 0, done: false };
  function setRatio(ratio) {
    state.ratio = ratio;
    renderer.setPixelRatio(ratio);
    renderer.setSize(state.width, state.height, false);
  }
  function tune(raw) {
    if (tuning.done || raw > 0.2 || document.hidden) {
      return;
    }
    tuning.frames += 1;
    if (tuning.frames <= 25) {
      return;
    }
    tuning.sum += raw;
    if (tuning.frames < 85) {
      return;
    }
    const average = tuning.sum / 60;
    tuning.frames = 0;
    tuning.sum = 0;
    if (tuning.previous && average > tuning.before * 0.88) {
      setRatio(tuning.previous);
      tuning.done = true;
      return;
    }
    tuning.previous = 0;
    if (average > 0.024 && state.ratio > 0.85) {
      tuning.before = average;
      tuning.previous = state.ratio;
      setRatio(Math.max(0.85, state.ratio * 0.72));
    }
  }

  function start() {
    if (!running) {
      running = true;
      last = performance.now();
      requestAnimationFrame(frame);
    }
  }

  /* ---------- Zeiger ---------- */

  const raycaster = new THREE.Raycaster();
  const point = new THREE.Vector2();
  const aim = (event) => {
    point.set((event.clientX / state.width) * 2 - 1, -(event.clientY / state.height) * 2 + 1);
    raycaster.setFromCamera(point, camera);
  };
  const isControl = (event) => event.target.closest?.("a, button, input, textarea, select, label, summary, .head, .dock, .shop, .runout");

  function discAngle(event) {
    aim(event);
    const hit = raycaster.intersectObject(disc.mesh, false)[0];
    if (!hit) {
      return null;
    }
    const local = disc.mesh.worldToLocal(hit.point.clone());
    return Math.atan2(local.y, local.x);
  }

  let grab = null;
  window.addEventListener("pointerdown", (event) => {
    if (!running || isControl(event) || event.button > 0 || state.s > 1.4) {
      return;
    }
    const angle = discAngle(event);
    if (angle !== null) {
      grab = { id: event.pointerId, angle, time: event.timeStamp };
      state.scratching = true;
      state.rate = 0;
      document.documentElement.classList.add("is-scratching");
      onScratch({ phase: "start", rate: 0 });
    }
  });

  window.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "touch") {
      state.pointer.set((event.clientX / Math.max(1, state.width)) * 2 - 1, (event.clientY / Math.max(1, state.height)) * 2 - 1);
    }
    if (!running) {
      return;
    }
    if (grab && event.pointerId === grab.id) {
      const angle = discAngle(event);
      if (angle !== null) {
        let delta = angle - grab.angle;
        delta = Math.atan2(Math.sin(delta), Math.cos(delta));
        const seconds = Math.max(0.004, (event.timeStamp - grab.time) / 1000);
        // Im Uhrzeigersinn läuft die Musik vorwärts
        state.angle -= delta;
        const rate = clamp((-delta / seconds) * (REVOLUTION / (Math.PI * 2)), -6, 6);
        state.rate = rate;
        grab.angle = angle;
        grab.time = event.timeStamp;
        onScratch({ phase: "move", rate });
      }
      return;
    }
    if (isControl(event)) {
      return;
    }
    if (Math.abs(state.s - 2) < 0.4) {
      const angle = discAngle(event);
      if (angle !== null && state.lastStir !== undefined) {
        const delta = Math.atan2(Math.sin(angle - state.lastStir), Math.cos(angle - state.lastStir));
        state.stir = clamp(state.stir + delta * 0.32, -4.5, 4.5);
      }
      state.lastStir = angle === null ? undefined : angle;
    }
    if (Math.abs(state.s - 4) < 0.45) {
      state.tiltSpeed.x += clamp(event.movementX, -40, 40) * 0.0032;
    }
    if (state.s > 4.6) {
      aim(event);
      const hit = raycaster.intersectObject(painting.mesh, false)[0];
      if (hit) {
        if (performance.now() - state.lastBrush > 160) {
          brushFrom.copy(hit.uv);
        }
        brushTo.copy(hit.uv);
        state.lastBrush = performance.now();
        state.brushDown = 1;
      }
    }
  }, { passive: true });

  // Den Eierbecher kann man auch direkt antippen
  const overEggcup = (event) => {
    if (!running || !eggcup || Math.abs(state.s - 2) > 0.4 || isControl(event)) {
      return false;
    }
    aim(event);
    return eggcup.hit(raycaster);
  };
  window.addEventListener("click", (event) => {
    if (overEggcup(event)) {
      onEggcup("tap");
    }
  });
  window.addEventListener("pointermove", (event) => {
    if (eggcup && event.pointerType !== "touch") {
      document.documentElement.classList.toggle("is-over-eggcup", overEggcup(event));
    }
  }, { passive: true });

  const release = (event) => {
    if (grab && event.pointerId === grab.id) {
      grab = null;
      state.scratching = false;
      document.documentElement.classList.remove("is-scratching");
      onScratch({ phase: "end", rate: state.rate });
    }
  };
  window.addEventListener("pointerup", release);
  window.addEventListener("pointercancel", release);

  let lastY = window.scrollY;
  window.addEventListener("scroll", () => {
    state.scrollSpeed += (window.scrollY - lastY) * 0.35;
    lastY = window.scrollY;
    readScroll();
  }, { passive: true });
  window.addEventListener("resize", measure);
  new ResizeObserver(measure).observe(document.body);

  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    running = false;
    document.documentElement.classList.remove("gl");
  });

  disc.uniforms.uLabelCrate.value = crateLabels[0];
  disc.uniforms.uVinyl.value.set(records[0].vinyl);
  brush.clear();
  measure();
  state.s = state.targetS;
  state.hold = state.targetHold;
  // Alle Formen einmal vorbereiten, damit beim Scrollen nichts ruckelt
  for (const group of [turntable.group, crate.group, cup.group, glass.group, painting.mesh]) {
    group.visible = true;
  }
  painting.uniforms.uBrush.value = brush.texture;
  renderer.compile(scene, camera);
  if (state.s > 0.5) {
    state.intro = 1;
  }

  return {
    state,
    measure,
    eggcup(act) {
      return Boolean(eggcup?.[act]());
    },
    get table() {
      return { cake, eggcup };
    },
    setPlaying(playing) {
      state.playing = playing;
    },
    setActive(active) {
      state.active = active;
      measure();
    },
    setRecord(index) {
      state.record = index;
    }
  };
}
