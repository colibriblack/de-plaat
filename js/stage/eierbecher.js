// Eierlikör im Eierbecher, nur im Winter. Man kann ihn über den Kuchen gießen oder trinken.
// Das matte Licht ist vorab gerechnet (tools/kuchen), Glanz und Bewegung entstehen hier.
import * as THREE from "/vendor/three-0.188.0/three.module.js";

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const FOLDER = "/assets/kuchen/";
const UP = new THREE.Vector3(0, 1, 0);

// Maße aus tools/kuchen: Teller und Becher haben denselben Maßstab
const PLATE = new THREE.Vector3(-2.75, 0, -3.6);
const SCALE = 1.1;
const HOME = new THREE.Vector3(-3.24, 0, 0.60);
const LANDING = new THREE.Vector3(-0.774, 1.05, 0.533).multiplyScalar(SCALE).add(PLATE); // hier trifft der Strahl den Kuchen
const LEVEL = 1.27;
const EMPTY = 0.56;
const LIP = { r: 0.562, y: 1.443 };
const BACK = 4.468;       // Naht des Becherbilds, zeigt nach hinten
const RANGE = "1.6";      // CUP_RANGE in ofen.js
const POUR_SECONDS = 5.6;
const DRINK_SECONDS = 3.6;
const FILL_SECONDS = 1.3;

const ease = (t) => t * t * (3 - 2 * t);
const span = (t, from, to) => clamp((t - from) / (to - from), 0, 1);

const cupWall = /* glsl */ `
  float cupWall(float y) { float t = clamp((1.2 - y) / 0.68, 0.0, 1.0); return 0.553 * sqrt(1.0 - t * t); }
`;

async function bytes(name) {
  const answer = await fetch(FOLDER + name);
  if (!answer.ok) {
    throw new Error(`${name} fehlt`);
  }
  return answer.arrayBuffer();
}

/* ---------- Becher ---------- */

function cupGeometry(form) {
  const points = new Float32Array(form);
  const rings = points.length / 5;
  const around = 112;
  const position = [], normal = [], uv = [], index = [];
  for (let i = 0; i < rings; i += 1) {
    const [r, y, nr, ny, v] = points.subarray(i * 5, i * 5 + 5);
    for (let k = 0; k <= around; k += 1) {
      const angle = BACK + (k / around) * Math.PI * 2;
      position.push(r * Math.cos(angle), y, r * Math.sin(angle));
      normal.push(nr * Math.cos(angle), ny, nr * Math.sin(angle));
      uv.push(k / around, (256 + 1 + v * 702) / 960);
      if (i > 0 && k > 0) {
        const c = i * (around + 1) + k;
        const a = c - around - 2;
        index.push(a, c - 1, a + 1, a + 1, c - 1, c);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  return geometry;
}

function cupMaterial(sheet, uniforms) {
  const material = new THREE.MeshPhysicalMaterial({ color: "#000000", roughness: 0.07, emissive: "#ffffff", emissiveMap: sheet });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vCup;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvCup = position;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vCup; uniform float uResidue; uniform float uLift; uniform vec2 uLip;`)
      .replace("#include <metalnessmap_fragment>", /* glsl */ `
        float around = length(vCup.xz);
        float gold = max(step(1.408, vCup.y), step(0.05, vCup.y) * step(vCup.y, 0.092) * step(0.44, around));
        float metalnessFactor = gold;
        roughnessFactor = mix(roughnessFactor, 0.2, gold);
        diffuseColor.rgb = vec3(0.43, 0.30, 0.125) * gold;`)
      .replace("#include <emissivemap_fragment>", /* glsl */ `
        #include <emissivemap_fragment>
        totalEmissiveRadiance *= ${RANGE} * mix(1.0, 0.5, gold);
        // Der Boden ist im Stehen schwarz, angehoben bekommt er Licht
        totalEmissiveRadiance = mix(totalEmissiveRadiance, vec3(0.40, 0.39, 0.37), uLift * smoothstep(0.376, 0.360, vEmissiveMapUv.y));
        // Nach dem ersten Schluck bleibt innen ein gelber Film zurück
        float inner = step(0.745, vEmissiveMapUv.y);
        float a = atan(vCup.z, vCup.x);
        float drips = 0.030 * sin(a * 5.0) + 0.018 * sin(a * 13.0 + 1.0) + 0.010 * sin(a * 29.0 + 2.0);
        float coat = smoothstep(1.30, 1.26, vCup.y + drips) * mix(0.94, 0.42, smoothstep(0.62, 1.22, vCup.y + 3.0 * drips));
        float track = smoothstep(0.93, 0.965, dot(vCup.xz / max(around, 1e-3), uLip) + 0.012 * sin(vCup.y * 15.0));
        coat = max(coat, 0.88 * track);
        totalEmissiveRadiance *= mix(vec3(1.0), vec3(1.05, 0.79, 0.30), coat * inner * uResidue);`);
  };
  return material;
}

// Der Likör im Becher: eine waagerechte Fläche, sichtbar nur innerhalb der Becherwand
function poolMaterial(sheet, uniforms) {
  const material = new THREE.MeshPhysicalMaterial({ color: "#000000", roughness: 0.14, emissive: "#ffffff" });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, { uSheet: { value: sheet } });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vCup; uniform mat4 uToCup;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvCup = (uToCup * vec4(position, 1.0)).xyz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vCup; uniform sampler2D uSheet; uniform float uDeep;\n${cupWall}`)
      .replace("#include <clipping_planes_fragment>", /* glsl */ `
        #include <clipping_planes_fragment>
        float around = length(vCup.xz);
        if (vCup.y > 1.446 || vCup.y < 0.54 || around > cupWall(vCup.y) + 0.012) discard;`)
      .replace("#include <emissivemap_fragment>", /* glsl */ `
        vec2 at = vCup.xz * min(1.0, 0.525 / max(around, 1e-3)) / 0.56 * 0.5 + 0.5;
        totalEmissiveRadiance *= ${RANGE} * uDeep * texture2D(uSheet, vec2(at.x * 0.25, at.y * 256.0 / 960.0)).rgb;`);
  };
  return material;
}

/* ---------- Strahl ---------- */

const THREAD = 0.01;
function createStream(from, side) {
  const down = (x, y) => from.clone().addScaledVector(side, x).add(new THREE.Vector3(0, y, 0));
  const drop = LANDING.y - from.y;
  const curve = new THREE.CatmullRomCurve3([down(-0.06, 0.012), down(0.03, 0.0), down(0.105, -0.07), down(0.15, -0.22), down(0.17, drop * 0.6), down(0.175, drop - 0.02)]);
  const uniforms = { uHead: { value: 0 }, uTail: { value: 0 }, uTime: { value: 0 } };
  const material = new THREE.MeshPhysicalMaterial({ color: "#f2c965", roughness: 0.16, emissive: "#f0bd4c", emissiveIntensity: 0.34 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying float vAlong; uniform float uHead; uniform float uTail; uniform float uTime;")
      .replace("#include <begin_vertex>", /* glsl */ `
        vAlong = uv.x;
        float thick = mix(0.088, 0.050, smoothstep(0.0, 0.45, uv.x)) * (1.0 + 0.09 * sin(uv.x * 15.0 - uTime * 17.0));
        thick *= 1.0 + 0.9 * smoothstep(0.90, 1.0, uv.x);
        thick *= sqrt(smoothstep(0.0, 0.07, uHead - uv.x) * smoothstep(0.0, 0.16, uv.x - uTail));
        vec3 transformed = position + normal * (thick - ${THREAD});`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vAlong; uniform float uHead; uniform float uTail;")
      .replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\nif (vAlong > uHead || vAlong < uTail) discard;");
  };
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 60, THREAD, 18), material);
  mesh.visible = false;
  return { mesh, uniforms };
}

/* ---------- Likör auf dem Kuchen ---------- */

function createCoat(form, map, mask, cake) {
  const [near, far] = new Float32Array(form, 0, 2);
  const depths = new Uint16Array(form, 8, cake.count);
  const times = new Uint8Array(form, 8 + cake.count * 2, cake.count);
  const geometry = cake.relief((i) => (depths[i] ? near + ((depths[i] - 1) / 65534) * (far - near) : 0));
  geometry.setAttribute("arrival", new THREE.BufferAttribute(times, 1, true));
  const uniforms = { uMap: { value: map }, uMask: { value: mask }, uFlow: { value: 0 }, uFade: { value: 1 }, uOpacity: cake.opacity };
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms,
    vertexShader: "attribute float arrival; varying float vWhen; varying vec2 vUv; void main(){ vUv = uv; vWhen = arrival; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap; uniform sampler2D uMask; uniform float uFlow; uniform float uFade; uniform float uOpacity;
      varying float vWhen; varying vec2 vUv;
      void main(){
        float ahead = uFlow * 1.06 - vWhen;
        float mask = texture2D(uMask, vUv).r * smoothstep(0.0, 0.022, ahead);
        if (mask < 0.004) discard;
        // vorne läuft eine dicke, etwas dunklere Kante
        vec3 color = texture2D(uMap, vUv).rgb * mix(0.80, 1.0, smoothstep(0.0, 0.085, ahead));
        gl_FragColor = vec4(color, mask * uFade * uOpacity);
        #include <colorspace_fragment>
      }`
  }));
  mesh.renderOrder = -1.6;
  mesh.visible = false;
  return { mesh, uniforms };
}

/* ---------- Alles zusammen ---------- */

export async function loadEggcup(renderer, cake, { reducedMotion = false, onChange = () => {} } = {}) {
  const loader = new THREE.TextureLoader();
  const [cupForm, coatForm, sheet, coatMap, coatMask] = await Promise.all([
    bytes("eierbecher-form.bin"),
    bytes("likoer-form.bin"),
    loader.loadAsync(`${FOLDER}eierbecher.webp`),
    loader.loadAsync(`${FOLDER}likoer-kuchen.webp`),
    loader.loadAsync(`${FOLDER}likoer-maske.webp`)
  ]);
  for (const texture of [sheet, coatMap, coatMask]) {
    texture.colorSpace = texture === coatMask ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    renderer.initTexture(texture);
  }

  const uniforms = { uResidue: { value: 0 }, uLift: { value: 0 }, uLip: { value: new THREE.Vector2(1, 0) }, uToCup: { value: new THREE.Matrix4() }, uDeep: { value: 1 } };
  const group = new THREE.Group();
  const cup = new THREE.Mesh(cupGeometry(cupForm), cupMaterial(sheet, uniforms));
  cup.scale.setScalar(SCALE);
  const pool = new THREE.Mesh(new THREE.CircleGeometry(1.5, 48).rotateX(-Math.PI / 2), poolMaterial(sheet, uniforms));
  pool.scale.setScalar(SCALE);

  const shade = { value: 1 };
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3 * SCALE, 3 * SCALE).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uSheet: { value: sheet }, uShade: shade, uOpacity: cake.opacity },
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: /* glsl */ `
        uniform sampler2D uSheet; uniform float uShade; uniform float uOpacity; varying vec2 vUv;
        void main(){
          float dark = pow(texture2D(uSheet, vec2(0.25 + (0.004 + vUv.x * 0.992) * 0.25, (0.004 + (1.0 - vUv.y) * 0.992) * 256.0 / 960.0)).r, 1.0 / 2.2);
          gl_FragColor = vec4(vec3(0.006, 0.004, 0.005), dark * uShade * uOpacity);
          #include <colorspace_fragment>
        }`
    })
  );
  shadow.position.set(HOME.x + 0.6 * SCALE, 0, HOME.z - 0.6 * SCALE);
  shadow.renderOrder = -1.89;

  // Gegossen wird von links vorne, dann bleibt der Becher im Bild
  const side = new THREE.Vector3(0.74, 0, -0.67).normalize();
  const lipSpot = LANDING.clone().addScaledVector(side, -0.175).add(new THREE.Vector3(0, 0.74, 0));
  const stream = createStream(lipSpot, side);
  const coat = createCoat(coatForm, coatMap, coatMask, cake);
  cake.group.add(coat.mesh);
  group.add(shadow, cup, pool, stream.mesh);

  const state = { act: "", time: 0, level: LEVEL, full: true, wet: false, fade: 1 };
  const axis = new THREE.Vector3();
  const lip = new THREE.Vector3();
  const spot = new THREE.Vector3();
  const toward = new THREE.Vector3();
  let lipSide = side;

  // Becher so halten, dass seine Lippe genau an einer Stelle bleibt
  const byLip = (target, direction, angle) => {
    axis.crossVectors(UP, direction).normalize();
    cup.quaternion.setFromAxisAngle(axis, angle);
    lip.copy(direction).multiplyScalar(LIP.r).addScaledVector(UP, LIP.y).applyQuaternion(cup.quaternion).multiplyScalar(SCALE);
    return spot.copy(target).sub(lip);
  };

  const finish = (next) => {
    state.act = "";
    state.time = 0;
    onChange(next);
  };

  function pose(camera) {
    const { act, time } = state;
    let angle = 0;
    let lift = 0;
    cup.quaternion.identity();
    cup.position.copy(HOME);
    stream.mesh.visible = false;

    if (act === "pour") {
      const there = ease(span(time, 0, 1.05));
      const back = ease(span(time, 3.95, 5.1));
      angle = THREE.MathUtils.degToRad(lerp(lerp(0, 34, ease(span(time, 0.35, 1.2))), 86, span(time, 1.2, 3.5) ** 0.8) * (1 - ease(span(time, 3.6, 4.7))));
      lift = there * (1 - back);
      const held = byLip(lipSpot, side, angle);
      cup.position.lerpVectors(HOME, held, lift);
      cup.position.y += Math.sin(lift * Math.PI) * 0.9;
      stream.uniforms.uHead.value = span(time, 1.32, 1.66) ** 1.6 * 1.08;
      stream.uniforms.uTail.value = span(time, 3.38, 3.8) ** 1.5 * 1.1;
      stream.uniforms.uTime.value = time;
      stream.mesh.visible = time > 1.32 && time < 3.8;
      coat.uniforms.uFlow.value = 1 - (1 - span(time, 1.6, POUR_SECONDS)) ** 1.7;
      if (time > 3.5) {
        state.level = 0;
      }
      uniforms.uResidue.value = smoothstep(time, 1.2, 2.4);
    } else if (act === "drink") {
      const there = ease(span(time, 0, 0.95));
      const back = ease(span(time, 2.55, DRINK_SECONDS));
      lift = there * (1 - back);
      angle = THREE.MathUtils.degToRad(88 * ease(span(time, 0.55, 2.2)) * (1 - ease(span(time, 2.4, 3.2))));
      toward.copy(camera.position).setY(0).normalize();
      axis.crossVectors(UP, toward).normalize();
      cup.quaternion.setFromAxisAngle(axis, angle);
      spot.copy(camera.position).sub(HOME);
      cup.position.copy(HOME).addScaledVector(spot, 0.26 * lift).addScaledVector(axis, 0.7 * lift);
      if (time > 2.25) {
        state.level = 0;
      }
      uniforms.uResidue.value = smoothstep(time, 0.9, 1.8);
    } else if (act === "fill") {
      const t = ease(span(time, 0, FILL_SECONDS));
      state.level = lerp(EMPTY, LEVEL, t);
      uniforms.uResidue.value = 1 - smoothstep(t, 0.6, 1);
    }

    if (act === "pour" || act === "drink") {
      lipSide = act === "pour" ? side : toward;
      uniforms.uLip.value.set(lipSide.x, lipSide.z).normalize();
    }
    uniforms.uLift.value = smoothstep(lift, 0.05, 0.5);
    shade.value = 1 - smoothstep(lift, 0, 0.4);
    const highest = LIP.y * Math.cos(angle) - LIP.r * Math.sin(angle);
    pool.visible = state.level > EMPTY - 0.001;
    pool.position.copy(cup.position);
    pool.position.y += Math.min(state.level * Math.cos(angle), highest) * SCALE;
    uniforms.uDeep.value = lerp(0.74, 1, span(state.level, EMPTY, LEVEL));
    coat.uniforms.uFade.value = state.fade;
    coat.mesh.visible = (state.wet || act === "pour") && state.fade > 0.001;
    cup.updateMatrix();
    pool.updateMatrix();
    uniforms.uToCup.value.copy(cup.matrix).invert().multiply(pool.matrix);
  }

  const seconds = { pour: POUR_SECONDS, drink: DRINK_SECONDS, fill: FILL_SECONDS };
  const after = { pour: "poured", drink: "drunk", fill: "full" };

  function settle(act) {
    state.full = act === "fill";
    state.level = state.full ? LEVEL : 0;
    uniforms.uResidue.value = state.full ? 0 : 1;
    if (act === "pour") {
      state.wet = true;
      coat.uniforms.uFlow.value = 1;
    }
    if (act === "fill") {
      state.wet = false;
      state.fade = 1;
      coat.uniforms.uFlow.value = 0;
    }
  }

  function begin(act) {
    if (state.act || (act === "fill") === state.full) {
      return false;
    }
    if (reducedMotion) {
      settle(act);
      finish(after[act]);
      return true;
    }
    state.act = act;
    state.time = 0;
    onChange(act);
    return true;
  }

  return {
    group,
    state,
    pour: () => begin("pour"),
    drink: () => begin("drink"),
    fill: () => begin("fill"),
    hit: (raycaster) => !state.act && raycaster.intersectObject(cup, false).length > 0,
    update(dt, camera) {
      if (state.act) {
        state.time += dt;
        if (state.act === "fill" && state.wet) {
          state.fade = 1 - ease(span(state.time, 0, 0.7)); // frisches Stück Kuchen
        }
        if (state.time >= seconds[state.act]) {
          const done = state.act;
          settle(done);
          finish(after[done]);
        }
      }
      pose(camera);
    }
  };
}
