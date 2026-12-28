// Oma Lottes Käsekuchen auf dem alten Teller.
// Licht und Oberfläche sind vorab ausgerechnet (tools/kuchen), hier wird nur noch das Relief aufgebaut.
import * as THREE from "/vendor/three-0.188.0/three.module.js";

const FOLDER = "/assets/kuchen/";

const vertexShader = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";

function material(map, masks, channel, opacity) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uMap: { value: map }, uMasks: { value: masks }, uOpacity: opacity },
    vertexShader,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap; uniform sampler2D uMasks; uniform float uOpacity; varying vec2 vUv;
      void main(){
        float mask = texture2D(uMasks, vUv).${channel};
        if (mask < 0.004) discard;
        gl_FragColor = vec4(${map ? "texture2D(uMap, vUv).rgb" : "vec3(0.006, 0.004, 0.005)"}, mask * uOpacity);
        #include <colorspace_fragment>
      }`
  });
}

export async function loadCake(renderer) {
  const loader = new THREE.TextureLoader();
  const [form, plateMap, cakeMap, masks] = await Promise.all([
    fetch(`${FOLDER}kuchen-form.bin`).then((answer) => {
      if (!answer.ok) {
        throw new Error("Kuchenform fehlt");
      }
      return answer.arrayBuffer();
    }),
    loader.loadAsync(`${FOLDER}kuchen-teller.webp`),
    loader.loadAsync(`${FOLDER}kuchen-stueck.webp`),
    loader.loadAsync(`${FOLDER}kuchen-masken.webp`)
  ]);
  for (const texture of [plateMap, cakeMap, masks]) {
    texture.colorSpace = texture === masks ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    renderer.initTexture(texture);
  }

  // Kopfzeile: Gitter, Tiefenbereich, Lage des Tellers und die Kamera, aus der gerechnet wurde
  const head = new Float32Array(form, 0, 22);
  const [cols, rows, near, far] = head;
  const vector = (at) => new THREE.Vector3(head[at], head[at + 1], head[at + 2]);
  const eye = vector(8);
  const right = vector(11).multiplyScalar(head[20]);
  const up = vector(14).multiplyScalar(head[21]);
  const forward = vector(17);
  const depths = new Uint16Array(form, 22 * 4);

  const relief = (distance) => {
    const position = new Float32Array(cols * rows * 3);
    const uv = new Float32Array(cols * rows * 2);
    const index = [];
    const filled = new Uint8Array(cols * rows);
    const ray = new THREE.Vector3();
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        const i = y * cols + x;
        const u = x / (cols - 1);
        const v = 1 - y / (rows - 1);
        ray.copy(forward).addScaledVector(right, u * 2 - 1).addScaledVector(up, v * 2 - 1).normalize();
        const t = distance(i, ray);
        filled[i] = t > 0 ? 1 : 0;
        ray.multiplyScalar(t).add(eye).toArray(position, i * 3);
        uv.set([u, v], i * 2);
        if (x > 0 && y > 0 && filled[i] && filled[i - 1] && filled[i - cols] && filled[i - cols - 1]) {
          index.push(i - cols - 1, i - 1, i, i - cols - 1, i, i - cols);
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
    geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geometry.setIndex(index);
    return geometry;
  };
  const baked = (offset) => relief((i) => {
    const value = depths[offset + i];
    return value ? near + ((value - 1) / 65534) * (far - near) : 0;
  });

  const opacity = { value: 0 };
  const group = new THREE.Group();
  const add = (geometry, map, channel, order) => {
    const mesh = new THREE.Mesh(geometry, material(map, masks, channel, opacity));
    mesh.renderOrder = order;
    group.add(mesh);
  };
  add(relief((i, ray) => -eye.y / ray.y), null, "b", -1.9);
  add(baked(0), plateMap, "r", -1.8);
  add(baked(cols * rows), cakeMap, "g", -1.7);
  group.position.copy(vector(4));
  group.scale.setScalar(head[7]);
  return { group, opacity, relief, count: cols * rows };
}
