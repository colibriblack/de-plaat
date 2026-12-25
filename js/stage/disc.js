// Die eine Scheibe, um die sich alles dreht: Platte, Kaffee, Wein, Farbe.
import * as THREE from "/vendor/three-0.188.0/three.module.js";

const vertexShader = /* glsl */ `
  varying vec2 vP;
  varying vec3 vWorld;
  varying vec3 vN;
  varying vec3 vX;
  varying vec3 vY;
  void main() {
    vP = position.xy;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    mat3 m = mat3(modelMatrix);
    vX = normalize(m * vec3(1.0, 0.0, 0.0));
    vY = normalize(m * vec3(0.0, 1.0, 0.0));
    vN = normalize(m * vec3(0.0, 0.0, 1.0));
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const fragmentShader = /* glsl */ `
  uniform float uTime;
  uniform float uSpin;
  uniform float uStir;
  uniform float uRipple;
  uniform float uCoffee;
  uniform float uWine;
  uniform float uPaint;
  uniform float uFade;
  uniform float uCrate;
  uniform float uEvening;
  uniform vec3 uVinyl;
  uniform sampler2D uLabelA;
  uniform sampler2D uLabelB;
  uniform sampler2D uLabelCrate;

  varying vec2 vP;
  varying vec3 vWorld;
  varying vec3 vN;
  varying vec3 vX;
  varying vec3 vY;

  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 4; i++) { v += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; }
    return v;
  }
  float line1(float x) { float i = floor(x), f = fract(x); return mix(hash(vec2(i, 7.0)), hash(vec2(i + 1.0, 7.0)), f * f * (3.0 - 2.0 * f)); }
  mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

  // Heller Fensterreflex auf flüssigen Oberflächen
  float window(vec3 r) {
    vec2 p = r.xz / max(r.y, 0.05);
    vec2 q = p - vec2(-0.62, -0.5);
    float box = smoothstep(0.34, 0.3, abs(q.x)) * smoothstep(0.46, 0.42, abs(q.y));
    float bars = smoothstep(0.012, 0.03, abs(q.x)) * smoothstep(0.012, 0.03, abs(q.y + 0.08));
    return box * bars * step(0.0, r.y);
  }

  float grooveLight(vec3 L, vec3 V, vec3 N, vec3 T, vec3 R, float g) {
    vec3 H = normalize(L + V);
    float along = dot(T, H);
    float streak = pow(max(0.0, 1.0 - along * along), 90.0);
    float spread = pow(max(dot(normalize(N + R * (g - 0.5) * 0.55), H), 0.0), 9.0);
    return streak * spread * smoothstep(0.0, 0.25, dot(N, L));
  }

  vec3 vinyl(float r, vec2 q, vec3 N, vec3 V, vec3 T, vec3 R, out float hole) {
    float fw = fwidth(r);
    float fine = mix(line1(r * 520.0), 0.5, smoothstep(0.3, 1.1, fw * 520.0));
    float mid = mix(line1(r * 150.0), 0.5, smoothstep(0.3, 1.1, fw * 150.0));
    float g = mid * 0.55 + fine * 0.45;

    float gap = 0.0;
    gap += smoothstep(0.007 + fw, 0.0, abs(r - 0.845));
    gap += smoothstep(0.007 + fw, 0.0, abs(r - 0.7));
    gap += smoothstep(0.007 + fw, 0.0, abs(r - 0.555));
    float smoothZone = max(gap, max(smoothstep(0.965, 0.975, r), smoothstep(0.425, 0.415, r)));
    g = mix(g, 0.5, smoothZone * 0.85);

    vec3 base = mix(vec3(0.62, 0.018, 0.024), uVinyl, uCrate);
    float pale = smoothstep(0.25, 0.6, dot(base, vec3(0.333)));
    vec3 L1 = normalize(vec3(-0.55, 0.85, 0.5));
    vec3 L2 = normalize(vec3(0.75, 0.6, -0.35));
    float day = mix(1.0, 0.62, uEvening);
    vec3 col = base * (0.5 + 0.42 * max(dot(N, L1), 0.0) + 0.2 * g) * mix(1.0, 0.8, uEvening);
    col *= 1.0 - 0.32 * gap;
    float s1 = grooveLight(L1, V, N, T, R, g);
    float s2 = grooveLight(L2, V, N, T, R, g);
    vec3 shine = mix(vec3(1.0, 0.86, 0.84), vec3(1.0), 1.0 - pale);
    col += shine * (s1 * 0.95 * day + s2 * 0.5) * (0.35 + 0.95 * g) * mix(1.0, 0.35, pale);
    col += base * pow(1.0 - max(dot(N, V), 0.0), 3.0) * 0.6;
    col += vec3(1.0) * smoothstep(0.985, 0.995, r) * 0.08;

    float labelR = 0.333;
    vec2 uv = q / labelR * 0.5 + 0.5;
    vec3 label = gl_FrontFacing ? texture2D(uLabelA, uv).rgb : texture2D(uLabelB, uv).rgb;
    label = mix(label, texture2D(uLabelCrate, uv).rgb, uCrate);
    label *= (0.78 + 0.26 * max(dot(N, L1), 0.0)) * mix(1.0, 0.8, uEvening);
    label *= 1.0 - 0.14 * smoothstep(0.012, 0.0, abs(r - 0.155));
    col = mix(label, col, smoothstep(labelR - fw, labelR + fw, r));
    col *= mix(1.0, 0.72, smoothstep(0.012, 0.0, abs(r - labelR - 0.004)));
    hole = smoothstep(0.022 + fw, 0.022 - fw, r);
    return col;
  }

  float heart(vec2 p) {
    p.y += 0.18;
    p.x = abs(p.x);
    float a = atan(p.x, p.y) / 3.14159265;
    float h = a;
    float d = (13.0 * h - 22.0 * h * h + 10.0 * h * h * h) / (6.0 - 5.0 * h);
    return length(p) - d * 0.92;
  }

  vec3 coffee(vec2 p, float r, vec3 N, vec3 V) {
    float swirl = uStir * exp(-r * r * 2.2) * 2.6 + sin(uTime * 0.4) * 0.05 * (1.0 - r);
    vec2 q = rot(swirl) * p;
    vec2 warp = vec2(fbm(q * 3.0 + uTime * 0.06), fbm(q * 3.0 + 9.0 - uTime * 0.05)) - 0.47;
    q += warp * (0.045 + 0.18 * min(1.0, abs(uStir)));
    float h = heart(q * 1.28);
    float body = smoothstep(0.02, -0.03, h);
    float rings = 0.5 + 0.5 * cos(h * 38.0);
    float outer = smoothstep(0.42, 0.0, h) * smoothstep(0.62, 1.0, rings) * step(0.0, h);
    float milk = max(body * mix(0.86, 1.0, smoothstep(0.25, 0.7, rings)), outer * 0.7);
    float crema = fbm(q * 7.0 + 3.0);
    vec3 dark = vec3(0.105, 0.036, 0.012);
    vec3 gold = vec3(0.46, 0.2, 0.066);
    vec3 col = mix(dark, gold, smoothstep(0.12, 0.8, crema + r * 0.5));
    col = mix(col, vec3(0.86, 0.68, 0.47), milk);
    col *= 0.9 + 0.2 * noise(q * 70.0);
    col = mix(col, vec3(0.075, 0.026, 0.01), smoothstep(0.9, 1.0, r) * 0.75);
    vec3 refl = reflect(-V, normalize(N + vec3(warp.x, 0.0, warp.y) * 0.1));
    col += vec3(1.0, 0.97, 0.93) * window(refl) * 0.28;
    return col;
  }

  vec3 wine(vec2 p, float r, vec3 N, vec3 V) {
    float wave = sin(r * 26.0 - uTime * 7.0) * uRipple * (1.0 - r * 0.6);
    vec3 n = normalize(N + (vX * p.x + vY * p.y) / max(r, 0.02) * wave * 0.22);
    float facing = max(dot(n, V), 0.0);
    vec3 col = mix(vec3(0.21, 0.006, 0.018), vec3(0.07, 0.002, 0.008), smoothstep(1.0, 0.45, r));
    col += vec3(0.42, 0.03, 0.055) * smoothstep(0.92, 0.995, r) * 0.6;
    col += vec3(0.75, 0.55, 0.56) * pow(1.0 - facing, 4.0) * 0.32;
    vec3 refl = reflect(-V, n);
    col += vec3(1.0, 0.9, 0.86) * window(refl) * 0.5;
    return col;
  }

  vec3 paint(vec2 p, float r, float grain) {
    vec3 col = mix(vec3(0.66, 0.02, 0.03), vec3(0.32, 0.01, 0.02), smoothstep(0.35, 0.8, fbm(p * 3.4 + 2.0)));
    col = mix(col, vec3(0.86, 0.32, 0.31), smoothstep(0.55, 0.85, fbm(p * 5.0 - 4.0)) * 0.65);
    return col * mix(1.0, 0.72, smoothstep(0.86, 0.97, r + grain * 0.05));
  }

  void main() {
    float r = length(vP);
    float fw = fwidth(r);
    vec2 dir = vP / max(r, 1e-4);
    vec3 N = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
    vec3 V = normalize(cameraPosition - vWorld);
    vec3 R = normalize(vX * dir.x + vY * dir.y);
    vec3 T = cross(N, R);

    vec2 q = rot(gl_FrontFacing ? uSpin : -uSpin) * vP;
    if (!gl_FrontFacing) q.x *= -1.0;

    float grain = fbm(vP * 4.0 + 11.0);
    float hole;
    vec3 col = vinyl(r, q, N, V, T, R, hole);
    float solid = 1.0 - hole;

    float c = smoothstep(0.0, 1.0, uCoffee * 1.7 - grain * 0.7);
    float w = smoothstep(0.0, 1.0, uWine * 1.7 - grain * 0.7);
    float a = smoothstep(0.0, 1.0, uPaint * 1.7 - grain * 0.7);
    vec2 flat2 = gl_FrontFacing ? vP : vec2(-vP.x, vP.y);
    if (c > 0.001) col = mix(col, coffee(flat2, r, N, V), c);
    if (w > 0.001) col = mix(col, wine(vP, r, N, V), w);
    if (a > 0.001) col = mix(col, paint(vP, r, grain), a);
    solid = max(solid, max(c, max(w, a)));

    float edge = 1.0 - smoothstep(1.0 - fw * 1.5, 1.0, r + a * (grain - 0.35) * 0.09);
    float alpha = edge * solid * smoothstep(0.0, 0.35, uFade * 1.35 - grain * 0.6);
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(col, alpha);
    #include <colorspace_fragment>
  }
`;

export function createDisc(labels) {
  const material = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    side: THREE.DoubleSide,
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
      uSpin: { value: 0 },
      uStir: { value: 0 },
      uRipple: { value: 0 },
      uCoffee: { value: 0 },
      uWine: { value: 0 },
      uPaint: { value: 0 },
      uFade: { value: 1 },
      uCrate: { value: 0 },
      uEvening: { value: 0 },
      uVinyl: { value: new THREE.Color("#d5232a") },
      uLabelA: { value: labels.a },
      uLabelB: { value: labels.b },
      uLabelCrate: { value: labels.a }
    }
  });
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(1, 160), material);
  mesh.renderOrder = 5;
  // Schmale Kante, damit die Platte beim Umdrehen nicht verschwindet
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.996, 0.0085, 10, 200), new THREE.MeshBasicMaterial({ color: "#8e1219", toneMapped: false }));
  rim.scale.z = 0.9;
  rim.renderOrder = 4;
  mesh.add(rim);
  const group = new THREE.Group();
  group.add(mesh);
  return { group, mesh, rim, uniforms: material.uniforms };
}
