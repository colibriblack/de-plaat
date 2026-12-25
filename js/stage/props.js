// Requisiten der Bühne: Plattenspieler, Plattenkiste, Tasse, Kuchen, Glas, Aquarell.
// Alles aus einfachen Formen gebaut, es werden keine fremden 3D-Modelle geladen.
import * as THREE from "/vendor/three-0.188.0/three.module.js";
import { drawCover, drawWordmark, makeCanvas } from "/js/art.js";

const v2 = (x, y) => new THREE.Vector2(x, y);
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

export function canvasTexture(canvas, { data = false } = {}) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = data ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function roundedBox(width, height, depth, radius, bevel = 0.03) {
  const x = width / 2 - bevel;
  const z = depth / 2 - bevel;
  const r = Math.max(0.001, radius - bevel);
  const shape = new THREE.Shape();
  shape.moveTo(-x + r, -z);
  shape.lineTo(x - r, -z);
  shape.absarc(x - r, -z + r, r, -Math.PI / 2, 0);
  shape.lineTo(x, z - r);
  shape.absarc(x - r, z - r, r, 0, Math.PI / 2);
  shape.lineTo(-x + r, z);
  shape.absarc(-x + r, z - r, r, Math.PI / 2, Math.PI);
  shape.lineTo(-x, -z + r);
  shape.absarc(-x + r, -z + r, r, Math.PI, Math.PI * 1.5);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: height - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 10
  });
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, -height / 2 + bevel, 0);
  return geometry;
}

const cylinder = (top, bottom, height, segments = 96) => new THREE.CylinderGeometry(top, bottom, height, segments);

export function softShadow(width, depth, strength = 0.42) {
  const canvas = makeCanvas(256);
  const context = canvas.getContext("2d");
  const gradient = context.createRadialGradient(128, 128, 0, 128, 128, 128);
  gradient.addColorStop(0, "rgba(20,14,16,1)");
  gradient.addColorStop(0.45, "rgba(20,14,16,0.62)");
  gradient.addColorStop(0.75, "rgba(20,14,16,0.16)");
  gradient.addColorStop(1, "rgba(20,14,16,0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 256, 256);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth),
    new THREE.MeshBasicMaterial({ map: canvasTexture(canvas), transparent: true, opacity: strength, depthWrite: false, toneMapped: false })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = -2;
  return mesh;
}

/* ---------- Plattenspieler ---------- */

export function createTurntable() {
  const group = new THREE.Group();
  const silver = new THREE.MeshPhysicalMaterial({ color: "#d6d4d3", metalness: 0.55, roughness: 0.36, clearcoat: 0.25, clearcoatRoughness: 0.4 });
  const steel = new THREE.MeshStandardMaterial({ color: "#e6e4e3", metalness: 1, roughness: 0.17 });
  const black = new THREE.MeshPhysicalMaterial({ color: "#191617", roughness: 0.5, clearcoat: 0.3 });
  const rubber = new THREE.MeshStandardMaterial({ color: "#141213", roughness: 0.92 });
  const red = new THREE.MeshStandardMaterial({ color: "#d5232a", roughness: 0.4, emissive: "#d5232a", emissiveIntensity: 0.5 });

  const add = (geometry, material, x, y, z, parent = group) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };

  const top = -0.2;
  add(roundedBox(4.6, 0.3, 3.6, 0.14), silver, 0.52, top - 0.15, 0);
  add(roundedBox(4.52, 0.5, 3.52, 0.14), black, 0.52, top - 0.53, 0);
  for (const [x, z] of [[-1.4, 1.4], [2.44, 1.4], [-1.4, -1.4], [2.44, -1.4]]) {
    add(cylinder(0.27, 0.24, 0.26, 40), black, x, top - 0.86, z);
  }

  // Teller mit Stroboskop-Punkten
  const strobe = makeCanvas(2048, 64);
  const dots = strobe.getContext("2d");
  dots.fillStyle = "#cfccca";
  dots.fillRect(0, 0, 2048, 64);
  dots.fillStyle = "#4a4647";
  for (const [count, y] of [[180, 13], [168, 29], [150, 47]]) {
    for (let i = 0; i < count; i += 1) {
      dots.beginPath();
      dots.arc(((i + 0.5) * 2048) / count, y, 3.7, 0, Math.PI * 2);
      dots.fill();
    }
  }
  const platterSide = new THREE.MeshStandardMaterial({ map: canvasTexture(strobe), metalness: 0.6, roughness: 0.35 });
  const platter = new THREE.Group();
  const well = add(new THREE.RingGeometry(0, 1.76, 96), black, 0, top + 0.004, 0);
  well.rotation.x = -Math.PI / 2;
  add(new THREE.CylinderGeometry(1.66, 1.7, 0.16, 128, 1, true), platterSide, 0, top + 0.085, 0, platter);
  const rim = add(new THREE.RingGeometry(1.5, 1.66, 128), steel, 0, top + 0.166, 0, platter);
  rim.rotation.x = -Math.PI / 2;
  const mat = add(new THREE.CircleGeometry(1.52, 128), rubber, 0, top + 0.168, 0, platter);
  mat.rotation.x = -Math.PI / 2;
  add(cylinder(0.031, 0.031, 0.16, 24), steel, 0, 0.03, 0, platter);
  group.add(platter);

  // Bedienelemente
  add(roundedBox(0.62, 0.07, 0.42, 0.03, 0.012), silver, -1.36, top + 0.03, 1.43);
  const lamp = add(cylinder(0.035, 0.035, 0.04, 20), red, -1.02, top + 0.02, 1.62);
  add(cylinder(0.2, 0.21, 0.16, 48), silver, -1.5, top + 0.08, 0.95);
  add(cylinder(0.02, 0.02, 0.17, 12), red, -1.5, top + 0.085, 0.79);
  add(roundedBox(0.34, 0.02, 1.4, 0.03, 0.006), black, 2.5, top + 0.01, 0.92);
  add(roundedBox(0.025, 0.03, 1.2, 0.01, 0.004), steel, 2.5, top + 0.02, 0.92);
  add(roundedBox(0.28, 0.1, 0.16, 0.04, 0.02), silver, 2.5, top + 0.06, 0.86);

  // Tonarm
  const pivot = v3(1.9, top, -1.0);
  add(cylinder(0.46, 0.48, 0.09, 64), silver, pivot.x, top + 0.045, pivot.z);
  add(cylinder(0.31, 0.34, 0.12, 64), black, pivot.x, top + 0.14, pivot.z);
  add(cylinder(0.1, 0.12, 0.26, 32), steel, pivot.x, top + 0.25, pivot.z);
  const rest = add(cylinder(0.04, 0.04, 0.3, 16), black, 2.02, top + 0.14, 0.32);
  rest.renderOrder = 0;

  const arm = new THREE.Group();
  arm.position.set(pivot.x, top + 0.36, pivot.z);
  const swing = new THREE.Group();
  arm.add(swing);
  const curve = new THREE.CatmullRomCurve3([
    v3(0, 0, -0.35), v3(0, 0, 0), v3(0, 0, 0.5), v3(0.015, 0, 0.95), v3(0.14, -0.01, 1.35), v3(0.15, -0.02, 1.62), v3(0.03, -0.05, 1.95)
  ]);
  add(new THREE.TubeGeometry(curve, 80, 0.042, 14), steel, 0, 0, 0, swing);
  add(roundedBox(0.17, 0.2, 0.2, 0.04, 0.02), silver, 0, 0, 0, swing);
  const counterweight = add(cylinder(0.17, 0.17, 0.3, 48), silver, 0, 0, -0.42, swing);
  counterweight.rotation.x = Math.PI / 2;
  const collar = add(cylinder(0.172, 0.172, 0.05, 48), black, 0, 0, -0.29, swing);
  collar.rotation.x = Math.PI / 2;
  const shell = new THREE.Group();
  shell.position.set(0.0, -0.07, 2.08);
  shell.rotation.y = -0.38;
  add(roundedBox(0.17, 0.045, 0.36, 0.03, 0.012), black, 0, 0.02, 0.03, shell);
  add(roundedBox(0.13, 0.12, 0.2, 0.02, 0.01), new THREE.MeshPhysicalMaterial({ color: "#d5232a", roughness: 0.35, clearcoat: 0.5 }), 0, -0.055, 0.09, shell);
  const finger = add(cylinder(0.012, 0.012, 0.22, 10), steel, 0.13, 0.03, 0.08, shell);
  finger.rotation.z = Math.PI / 2.4;
  const needle = add(new THREE.ConeGeometry(0.018, 0.07, 10), steel, 0, -0.14, 0.15, shell);
  needle.rotation.x = Math.PI;
  swing.add(shell);
  group.add(arm);

  // Haube, nur als Glaskante angedeutet, wie im Aquarell
  const shadow = softShadow(8.6, 7.2, 0.5);
  shadow.position.set(0.62, top - 1.0, 0.16);
  group.add(shadow);

  const PARKED = -0.03;
  const OUTER = -0.44;
  const INNER = -0.8;
  return {
    group,
    platter,
    lamp: red,
    // lift: 0 = Nadel liegt auf, 1 = angehoben; over: 0 = geparkt, 1 = über der Platte
    pose(over, lift, progress) {
      const target = THREE.MathUtils.lerp(OUTER, INNER, progress);
      arm.rotation.y = THREE.MathUtils.lerp(PARKED, target, over);
      swing.rotation.x = -0.085 * lift - 0.004;
    }
  };
}

/* ---------- Plattenkiste ---------- */

function woodTexture(stamp, wordmark) {
  const canvas = makeCanvas(1024, 512);
  const context = canvas.getContext("2d");
  context.fillStyle = "#efece7";
  context.fillRect(0, 0, 1024, 512);
  let seed = 11;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 260; i += 1) {
    const y = random() * 512;
    context.strokeStyle = `rgba(${120 + random() * 40},${108 + random() * 30},${96 + random() * 20},${0.03 + random() * 0.09})`;
    context.lineWidth = 0.6 + random() * 2.2;
    context.beginPath();
    context.moveTo(0, y);
    context.bezierCurveTo(340, y + random() * 14 - 7, 680, y + random() * 14 - 7, 1024, y + random() * 8 - 4);
    context.stroke();
  }
  context.fillStyle = "rgba(60,50,48,0.25)";
  context.fillRect(0, 254, 1024, 4);
  if (stamp) {
    context.globalAlpha = 0.9;
    drawWordmark(context, wordmark, 512, 256, 400, "#d5232a");
    context.globalAlpha = 1;
  }
  return canvasTexture(canvas);
}

export function createCrate(records, wordmark) {
  const group = new THREE.Group();
  const SIZE = 3.12;
  const front = new THREE.MeshStandardMaterial({ map: woodTexture(true, wordmark), roughness: 0.8 });
  const board = new THREE.MeshStandardMaterial({ map: woodTexture(false), roughness: 0.82 });
  const floor = -1.62;
  const place = (geometry, material, x, y, z) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  };
  place(new THREE.BoxGeometry(3.74, 1.36, 0.1), front, 0, floor + 0.68, 1.02);
  place(new THREE.BoxGeometry(3.74, 1.36, 0.1), board, 0, floor + 0.68, -1.12);
  place(new THREE.BoxGeometry(0.1, 1.36, 2.1), board, -1.82, floor + 0.68, -0.05);
  place(new THREE.BoxGeometry(0.1, 1.36, 2.1), board, 1.82, floor + 0.68, -0.05);
  const shadow = softShadow(6.6, 5.2, 0.5);
  shadow.position.set(0.1, floor - 0.02, 0.2);
  group.add(shadow);

  const paper = new THREE.MeshStandardMaterial({ color: "#f3f0ec", roughness: 0.85 });
  const covers = records.map((record) => {
    const canvas = makeCanvas(1024);
    drawCover(canvas.getContext("2d"), 1024, record, wordmark);
    return new THREE.MeshPhysicalMaterial({ map: canvasTexture(canvas), roughness: 0.55, clearcoat: 0.35, clearcoatRoughness: 0.35 });
  });
  const geometry = new THREE.BoxGeometry(SIZE, SIZE, 0.045);
  geometry.translate(0, SIZE / 2, 0);
  const makeSleeve = (material) => {
    const sleeve = new THREE.Mesh(geometry, [paper, paper, paper, paper, material, paper]);
    group.add(sleeve);
    return sleeve;
  };
  const sleeves = covers.map(makeSleeve);

  // Ein paar Nachbarn, damit die Kiste nach Plattenladen aussieht
  ["#d5232a", "#f4f2ef", "#64626a", "#2a2526", "#c9c5c1", "#8e1219", "#efece8", "#45434a"].forEach((color, index) => {
    const sleeve = makeSleeve(new THREE.MeshStandardMaterial({ color, roughness: 0.7 }));
    sleeve.scale.setScalar(0.985);
    sleeve.position.set((index % 3) * 0.05 - 0.05, floor + 0.06, -0.28 - index * 0.095);
    sleeve.rotation.set(-0.1 - index * 0.008, 0, ((index * 7) % 5) * 0.006 - 0.012);
  });

  const raise = records.map((_, index) => (index === 0 ? 1 : 0));
  const slot = records.map((_, index) => index);
  return {
    group,
    raiseHeight: 0.98,
    floor,
    size: SIZE,
    update(current, dt) {
      sleeves.forEach((sleeve, index) => {
        raise[index] = THREE.MathUtils.damp(raise[index], index === current ? 1 : 0, 7, dt);
        const order = (index - current + records.length) % records.length;
        slot[index] = THREE.MathUtils.damp(slot[index], order, 6, dt);
        const lift = raise[index];
        sleeve.position.set(Math.sin(index * 2.4) * 0.05 * (1 - lift), floor + 0.06 + 0.98 * lift, 0.72 - slot[index] * 0.17);
        sleeve.rotation.set(-0.12 + 0.02 * lift, 0, Math.sin(index * 5.1) * 0.014 * (1 - lift));
      });
    }
  };
}

/* ---------- Kaffee ---------- */

export function createCup(wordmark) {
  const group = new THREE.Group();
  const glaze = new THREE.MeshPhysicalMaterial({ color: "#171415", roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08, side: THREE.DoubleSide });
  const white = new THREE.MeshPhysicalMaterial({ color: "#f4f2f0", roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.15 });
  const outer = [[0, 0.13], [0.62, 0.13], [0.72, 0.2], [0.96, 0.46], [1.14, 0.78], [1.24, 1.08], [1.28, 1.3]];
  const profile = [...outer, [1.265, 1.335], [1.235, 1.33], [1.2, 1.2], [1.13, 0.95], [0.98, 0.6], [0.6, 0.3], [0, 0.26]];
  const smooth = new THREE.SplineCurve(profile.map(([x, y]) => v2(x, y))).getPoints(90).map((p) => v2(Math.max(0, p.x), p.y));
  group.add(new THREE.Mesh(new THREE.LatheGeometry(smooth, 128), glaze));

  const lip = new THREE.Mesh(new THREE.TorusGeometry(1.256, 0.021, 14, 128), white);
  lip.rotation.x = Math.PI / 2;
  lip.position.y = 1.33;
  group.add(lip);

  const handle = new THREE.CatmullRomCurve3([v3(1.16, 1.12, 0), v3(1.5, 1.2, 0), v3(1.86, 1.06, 0), v3(1.9, 0.76, 0), v3(1.62, 0.48, 0), v3(1.0, 0.44, 0)]);
  const handleMesh = new THREE.Mesh(new THREE.TubeGeometry(handle, 60, 0.105, 18), glaze);
  handleMesh.scale.z = 1.25;
  handleMesh.rotation.y = -0.35;
  group.add(handleMesh);

  // Schriftzug auf der Tasse
  const canvas = makeCanvas(1024, 320);
  const context = canvas.getContext("2d");
  context.fillStyle = "#000";
  context.fillRect(0, 0, 1024, 320);
  drawWordmark(context, wordmark, 512, 160, 820, "#fff");
  const alphaMap = canvasTexture(canvas, { data: true });
  const angle = 1.18;
  const decalProfile = [[0.99, 0.5], [1.075, 0.64], [1.147, 0.79], [1.2, 0.94], [1.232, 1.05]].map(([x, y]) => v2(x + 0.006, y));
  const decal = new THREE.Mesh(
    new THREE.LatheGeometry(new THREE.SplineCurve(decalProfile).getPoints(16), 40, -angle / 2, angle),
    new THREE.MeshPhysicalMaterial({ color: "#f4f2f0", roughness: 0.35, alphaMap, transparent: true, side: THREE.DoubleSide })
  );
  decal.rotation.y = 0.2;
  decal.renderOrder = 6;
  group.add(decal);

  const saucerProfile = [[0, 0.05], [0.7, 0.05], [0.78, 0.1], [1.4, 0.14], [2.0, 0.26], [2.24, 0.36], [2.26, 0.34], [2.0, 0.2], [1.3, 0.03], [0.8, 0], [0, 0]].map(([x, y]) => v2(x, y));
  group.add(new THREE.Mesh(new THREE.LatheGeometry(saucerProfile, 128), glaze));
  const saucerRim = new THREE.Mesh(new THREE.TorusGeometry(2.25, 0.02, 12, 160), white);
  saucerRim.rotation.x = Math.PI / 2;
  saucerRim.position.y = 0.352;
  group.add(saucerRim);

  // Kaffeelöffel
  const steel = new THREE.MeshStandardMaterial({ color: "#e4e2e1", metalness: 1, roughness: 0.2 });
  const spoon = new THREE.Group();
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.22, 32, 20), steel);
  bowl.scale.set(0.75, 0.2, 1.15);
  bowl.position.z = -0.78;
  const stick = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 1.35, 6, 14), steel);
  stick.rotation.x = Math.PI / 2;
  stick.scale.x = 1.5;
  spoon.add(bowl, stick);
  spoon.position.set(-1.52, 0.33, 0.62);
  spoon.rotation.set(0.05, 0.5, 0.14);
  group.add(spoon);

  const shadow = softShadow(6.4, 6.2, 0.55);
  shadow.position.set(0.16, -0.01, 0.1);
  group.add(shadow);

  // Oma Lottes Käsekuchen
  const cake = new THREE.Group();
  const wedge = (radius, height, y, color, roughness, bevel = 0.02) => {
    const half = 0.4;
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.absarc(0, 0, radius, -half, half);
    shape.lineTo(0, 0);
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 28 });
    geometry.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geometry, new THREE.MeshPhysicalMaterial({ color, roughness, clearcoat: 0.12, clearcoatRoughness: 0.6 }));
    mesh.position.y = y;
    cake.add(mesh);
    return mesh;
  };
  wedge(1.62, 0.1, 0.02, "#b27b45", 0.95);
  wedge(1.58, 0.56, 0.15, "#fbf0d2", 0.7);
  // Oben gebacken: goldgelb in der Mitte, dunkler zum Rand, mit kleinen Flecken
  const baked = makeCanvas(1024);
  const oven = baked.getContext("2d");
  const heat = oven.createRadialGradient(512, 512, 0, 512, 512, 512);
  heat.addColorStop(0, "#f0c987");
  heat.addColorStop(0.55, "#e8b566");
  heat.addColorStop(0.84, "#cf8c3f");
  heat.addColorStop(1, "#8f5222");
  oven.fillStyle = heat;
  oven.fillRect(0, 0, 1024, 1024);
  let seed = 23;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 520; i += 1) {
    const x = random() * 1024;
    const y = random() * 1024;
    const size = 8 + random() * 58;
    const spot = oven.createRadialGradient(x, y, 0, x, y, size);
    const color = random() > 0.45 ? "143,82,34" : "255,226,166";
    spot.addColorStop(0, `rgba(${color},${0.05 + random() * 0.16})`);
    spot.addColorStop(1, `rgba(${color},0)`);
    oven.fillStyle = spot;
    oven.fillRect(x - size, y - size, size * 2, size * 2);
  }
  const top = new THREE.Mesh(
    new THREE.CircleGeometry(1.6, 40, -0.4, 0.8),
    new THREE.MeshPhysicalMaterial({ map: canvasTexture(baked), roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.5 })
  );
  top.rotation.x = -Math.PI / 2;
  top.position.y = 0.802;
  cake.add(top);
  wedge(1.6, 0.035, 0.745, "#cf8f45", 0.6);
  const crustShape = new THREE.Shape();
  crustShape.absarc(0, 0, 1.67, -0.41, 0.41);
  crustShape.absarc(0, 0, 1.58, 0.41, -0.41, true);
  const crustGeometry = new THREE.ExtrudeGeometry(crustShape, { depth: 0.66, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2, curveSegments: 28 });
  crustGeometry.rotateX(-Math.PI / 2);
  const crust = new THREE.Mesh(crustGeometry, new THREE.MeshStandardMaterial({ color: "#b27b45", roughness: 0.95 }));
  cake.add(crust);
  cake.position.set(-0.86, 0.14, 0);
  const plate = new THREE.Group();
  const plateProfile = [[0, 0.06], [0.9, 0.06], [1.1, 0.12], [1.52, 0.22], [1.55, 0.2], [1.1, 0.05], [0.85, 0], [0, 0]].map(([x, y]) => v2(x, y));
  plate.add(new THREE.Mesh(new THREE.LatheGeometry(plateProfile, 96), white), cake);
  const plateShadow = softShadow(4.2, 4.1, 0.42);
  plateShadow.position.y = -0.012;
  plate.add(plateShadow);
  plate.position.set(-2.72, 0, -1.78);
  plate.rotation.y = 0.5;
  group.add(plate);

  return { group, plate };
}

const steamMaterial = () => new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  uniforms: { uTime: { value: 0 }, uStrength: { value: 1 } },
  vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: /* glsl */ `
    uniform float uTime; uniform float uStrength; varying vec2 vUv;
    float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
    void main(){
      vec2 p = vUv;
      p.x += (noise(vec2(p.y * 2.4 - uTime * 0.42, uTime * 0.12)) - 0.5) * 0.55 * p.y;
      float ribbon = noise(vec2(p.x * 5.0, p.y * 1.7 - uTime * 0.5)) * noise(vec2(p.x * 9.0 + 4.0, p.y * 2.6 - uTime * 0.7));
      float shape = smoothstep(0.0, 0.22, p.y) * smoothstep(1.0, 0.35, p.y) * smoothstep(0.42, 0.05, abs(p.x - 0.5));
      gl_FragColor = vec4(vec3(1.0), smoothstep(0.1, 0.55, ribbon) * shape * uStrength);
    }`
});

export function createSteam() {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 3.1), steamMaterial());
  mesh.renderOrder = 9;
  return mesh;
}

/* ---------- Wein ---------- */

const windowReflection = /* glsl */ `
  float pane(vec3 r) {
    float a = atan(r.x, r.z);
    float h = r.y;
    float left = smoothstep(0.26, 0.22, abs(a + 0.95)) * smoothstep(0.5, 0.46, abs(h - 0.22));
    left *= smoothstep(0.008, 0.02, abs(a + 0.95)) * smoothstep(0.01, 0.03, abs(h - 0.3));
    float right = smoothstep(0.1, 0.07, abs(a - 1.25)) * smoothstep(0.62, 0.55, abs(h - 0.1));
    return left + right * 0.6;
  }
`;

const plainVertex = /* glsl */ `
  varying vec3 vWorld; varying vec3 vLocal; varying vec3 vNormalW;
  void main(){
    vLocal = position;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

export function createWineGlass() {
  const group = new THREE.Group();
  // y = 0 ist der Weinspiegel, dort liegt die Scheibe
  const bowl = [[0.07, -1.32], [0.2, -1.25], [0.62, -1.02], [0.92, -0.66], [1.06, -0.24], [1.08, 0.1], [1.03, 0.5], [0.94, 0.95], [0.83, 1.42]];
  const bowlCurve = new THREE.SplineCurve(bowl.map(([x, y]) => v2(x, y))).getPoints(90);
  const foot = [[0.07, -1.32], [0.052, -1.7], [0.05, -2.5], [0.07, -2.86], [0.2, -2.98], [0.7, -3.06], [1.02, -3.1], [1.02, -3.125], [0, -3.125]];
  const footCurve = new THREE.SplineCurve(foot.map(([x, y]) => v2(x, y))).getPoints(90).map((p) => v2(Math.max(0, p.x), p.y));

  const glassMaterial = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {},
    vertexShader: plainVertex,
    fragmentShader: /* glsl */ `
      varying vec3 vWorld; varying vec3 vLocal; varying vec3 vNormalW;
      ${windowReflection}
      void main(){
        vec3 V = normalize(cameraPosition - vWorld);
        vec3 N = normalize(vNormalW);
        if (dot(N, V) < 0.0) N = -N;
        float f = pow(1.0 - max(dot(N, V), 0.0), 2.6);
        float glow = pane(reflect(-V, N)) * (gl_FrontFacing ? 0.55 : 0.2);
        vec3 col = mix(vec3(0.62, 0.55, 0.57), vec3(1.0), clamp(f + glow, 0.0, 1.0));
        gl_FragColor = vec4(col, clamp(f * 0.72 + glow + 0.018, 0.0, 0.95));
        #include <colorspace_fragment>
      }`
  });

  const wineMaterial = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    transparent: true,
    uniforms: { uTilt: { value: v2(0, 0) }, uFill: { value: 0 } },
    vertexShader: plainVertex,
    fragmentShader: /* glsl */ `
      uniform vec2 uTilt; uniform float uFill;
      varying vec3 vWorld; varying vec3 vLocal; varying vec3 vNormalW;
      ${windowReflection}
      void main(){
        float level = uFill + vLocal.x * uTilt.x + vLocal.z * uTilt.y;
        if (vLocal.y > level) discard;
        vec3 V = normalize(cameraPosition - vWorld);
        vec3 N = normalize(vNormalW);
        if (dot(N, V) < 0.0) N = -N;
        float f = max(dot(N, V), 0.0);
        vec3 deep = vec3(0.055, 0.001, 0.006);
        vec3 bright = vec3(0.3, 0.008, 0.024);
        vec3 col = mix(bright, deep, smoothstep(0.02, 0.62, f));
        float belly = smoothstep(-1.3, -0.5, vLocal.y);
        col += vec3(0.34, 0.012, 0.026) * (1.0 - belly) * 0.5;
        col += vec3(0.4, 0.03, 0.045) * smoothstep(0.08, 0.0, level - vLocal.y) * 0.4;
        col += vec3(1.0, 0.85, 0.82) * pane(reflect(-V, N)) * 0.16;
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`
  });

  const wine = new THREE.Mesh(new THREE.LatheGeometry(bowlCurve.map((p) => v2(Math.max(0.001, p.x - 0.022), p.y + 0.015)), 128), wineMaterial);
  wine.renderOrder = 3;
  const back = new THREE.Mesh(new THREE.LatheGeometry(bowlCurve, 128), glassMaterial);
  back.renderOrder = 7;
  const stem = new THREE.Mesh(new THREE.LatheGeometry(footCurve, 96), glassMaterial);
  stem.renderOrder = 7;
  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.83, 0.013, 10, 128), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.75, toneMapped: false }));
  lip.rotation.x = Math.PI / 2;
  lip.position.y = 1.42;
  lip.renderOrder = 8;

  // Roter Lichtfleck, den das Glas auf den Tisch wirft
  const canvas = makeCanvas(256);
  const context = canvas.getContext("2d");
  const gradient = context.createRadialGradient(128, 128, 0, 128, 128, 128);
  gradient.addColorStop(0, "rgba(213,35,42,0.85)");
  gradient.addColorStop(0.35, "rgba(150,16,28,0.4)");
  gradient.addColorStop(1, "rgba(90,8,16,0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 256, 256);
  const caustic = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 5), new THREE.MeshBasicMaterial({ map: canvasTexture(canvas), transparent: true, opacity: 0.6, depthWrite: false, toneMapped: false }));
  caustic.rotation.x = -Math.PI / 2;
  caustic.position.set(0.55, -3.13, 0.3);
  caustic.renderOrder = -1;

  group.add(wine, back, stem, lip, caustic);
  return { group, uniforms: wineMaterial.uniforms };
}

/* ---------- Aquarell ---------- */

export const PAINTING = {
  width: 6.4,
  height: (6.4 * 852) / 1400,
  // Mitte und Halbachse der gemalten roten Platte, abgemessen im Original
  record: { x: (856 / 1400 - 0.5) * 6.4, y: (0.5 - 497.5 / 852) * ((6.4 * 852) / 1400), radius: (136 / 1400) * 6.4 },
  tilt: -68.6
};

export function createPainting(texture) {
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const uniforms = {
    uMap: { value: texture },
    uBrush: { value: null },
    uReveal: { value: 0 },
    uInk: { value: 0 },
    uGround: { value: new THREE.Color("#ffffff") },
    uCenter: { value: v2(856 / 1400, 1 - 497.5 / 852) }
  };
  const material = new THREE.ShaderMaterial({
    depthWrite: false,
    transparent: true,
    uniforms,
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap; uniform sampler2D uBrush; uniform float uReveal; uniform float uInk; uniform vec3 uGround; uniform vec2 uCenter;
      varying vec2 vUv;
      float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
      float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = mat2(1.6,1.2,-1.2,1.6) * p; a *= 0.5; } return v; }
      void main(){
        vec3 tex = texture2D(uMap, vUv).rgb;
        vec3 pigment = min(tex / vec3(0.95), vec3(1.0));
        // Scanrand ausblenden, damit das Blatt im Weiß der Seite aufgeht
        vec2 border = smoothstep(vec2(0.02, 0.04), vec2(0.05, 0.1), vUv) * smoothstep(vec2(0.02, 0.04), vec2(0.05, 0.1), 1.0 - vUv);
        pigment = mix(vec3(1.0), pigment, border.x * border.y);
        float n = fbm(vUv * vec2(9.0, 5.6));
        vec2 d2 = (vUv - uCenter) * vec2(1.643, 1.0);
        float d = length(d2) + (n - 0.5) * 0.42;
        float brush = texture2D(uBrush, vUv).r;
        float front = uReveal * 1.75 - 0.1;
        float washed = max(smoothstep(0.02, -0.07, d - front), smoothstep(0.3, 0.5, brush + (n - 0.5) * 0.35));
        // Erst kommt die Tuschelinie, dann läuft die Farbe nach
        float ink = max(smoothstep(0.1, -0.05, d - uInk * 1.75 + 0.1), smoothstep(0.08, 0.2, brush + (n - 0.5) * 0.1));
        float lum = dot(tex, vec3(0.299, 0.587, 0.114));
        float line = smoothstep(0.42, 0.08, lum) * ink * border.x * border.y;
        float rim = washed * (1.0 - washed) * 4.0;
        vec3 col = mix(vec3(1.0), pigment, washed);
        col = mix(col, min(col, vec3(lum * 1.25)), line * (1.0 - washed) * 0.85);
        float strength = 1.0 - min(min(pigment.r, pigment.g), pigment.b);
        col *= 1.0 - rim * 0.3 * strength;
        gl_FragColor = vec4(uGround * col, 1.0);
        #include <colorspace_fragment>
      }`
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(PAINTING.width, PAINTING.height), material);
  mesh.renderOrder = 1;
  return { mesh, uniforms };
}

// Kleine Farbfläche, auf der Pinselstriche liegen bleiben und langsam verlaufen
export function createBrush(renderer) {
  const options = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, type: THREE.HalfFloatType };
  let read = new THREE.WebGLRenderTarget(320, 196, options);
  let write = new THREE.WebGLRenderTarget(320, 196, options);
  const uniforms = {
    uOld: { value: null },
    uFrom: { value: v2(-1, -1) },
    uTo: { value: v2(-1, -1) },
    uDown: { value: 0 }
  };
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms,
    depthTest: false,
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: /* glsl */ `
      uniform sampler2D uOld; uniform vec2 uFrom; uniform vec2 uTo; uniform float uDown; varying vec2 vUv;
      void main(){
        vec2 px = vec2(1.0 / 320.0, 1.0 / 196.0);
        float c = texture2D(uOld, vUv).r;
        float around = 0.25 * (texture2D(uOld, vUv + vec2(px.x, 0)).r + texture2D(uOld, vUv - vec2(px.x, 0)).r
          + texture2D(uOld, vUv + vec2(0, px.y)).r + texture2D(uOld, vUv - vec2(0, px.y)).r);
        float value = max(c, mix(c, around, 0.5) * 0.9995);
        vec2 scale = vec2(1.643, 1.0);
        vec2 a = uFrom * scale, b = uTo * scale, p = vUv * scale;
        vec2 ab = b - a;
        float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
        float stamp = smoothstep(0.1, 0.01, distance(p, a + ab * t)) * uDown;
        gl_FragColor = vec4(min(1.0, value + stamp * 0.22), 0.0, 0.0, 1.0);
      }`
  })));
  return {
    get texture() { return read.texture; },
    clear() {
      for (const target of [read, write]) {
        renderer.setRenderTarget(target);
        renderer.clear();
      }
      renderer.setRenderTarget(null);
    },
    step(from, to, down) {
      uniforms.uOld.value = read.texture;
      uniforms.uFrom.value.copy(from);
      uniforms.uTo.value.copy(to);
      uniforms.uDown.value = down;
      renderer.setRenderTarget(write);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      [read, write] = [write, read];
    }
  };
}
