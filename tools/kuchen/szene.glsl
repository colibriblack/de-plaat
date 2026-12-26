#version 300 es
// Oma Lottes Käsekuchen als Formel: Kuchen ohne Boden, Sahne, Erdbeeren, Teller.
// Für den Winter dazu: Eierlikör auf dem Kuchen und ein Eierbecher im Muster des Tellers.
// Ein kleiner Path-Tracer rechnet das Licht aus, auch das Durchscheinen im Quark.
precision highp float;
precision highp int;

uniform vec2 uSize;      // Bildgröße
uniform int uFrame;
uniform int uLayer;      // 0 = alles, 1 = Teller ohne Kuchen davor, 2 = Kuchen ohne Teller, 3/4 = Tiefe dazu, 5 = Schatten auf dem Tisch,
                         // 6/7 = Farbe und Richtung der Flächen (Hilfsbilder zum Entrauschen)
                         // 8 = nur der Eierlikör auf dem Kuchen, 9 = Tiefe und Ankunftszeit dazu
                         // 10 = Eierbecher abgewickelt, 11 = Likörspiegel im Becher, 12 = Schatten des Bechers von oben
uniform bool uLikoer;    // steht Eierlikör in der Szene?
uniform bool uBecher;    // true = nur der Eierbecher, er steht dann im Nullpunkt
uniform sampler2D uCupShape;   // Querschnitt des Bechers als Abstandsfeld
uniform sampler2D uCupPath;    // derselbe Querschnitt als Linie: r, y, Richtung
uniform vec3 uEye;
uniform vec3 uRight, uUp, uForward;
uniform vec2 uSpan;      // halbe Bildbreite und -höhe bei Abstand 1
out vec4 outColor;

const float PI = 3.14159265;

/* ---------- Zufall und Rauschen ---------- */

uvec4 seed;
void pcg4d(inout uvec4 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z;
  v ^= v >> 16u;
  v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z;
}
float rnd() { pcg4d(seed); return float(seed.x) / 4294967296.0; }
vec2 rnd2() { pcg4d(seed); return vec2(seed.xy) / 4294967296.0; }

float hash1(ivec3 p) {
  uvec3 q = uvec3(p) * uvec3(1597334673u, 3812015801u, 2798796415u);
  uint n = (q.x ^ q.y ^ q.z) * 1597334673u;
  n ^= n >> 15u; n *= 2246822519u; n ^= n >> 13u;
  return float(n) / 4294967296.0;
}
vec3 hash3(ivec3 p) {
  uvec3 v = uvec3(p) * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return vec3(v) / 4294967296.0;
}
float noise(vec3 p) {
  ivec3 i = ivec3(floor(p));
  vec3 f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(
    mix(mix(hash1(i), hash1(i + ivec3(1, 0, 0)), f.x), mix(hash1(i + ivec3(0, 1, 0)), hash1(i + ivec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash1(i + ivec3(0, 0, 1)), hash1(i + ivec3(1, 0, 1)), f.x), mix(hash1(i + ivec3(0, 1, 1)), hash1(i + ivec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm(vec3 p) {
  return noise(p) * 0.53 + noise(p * 2.03 + 7.1) * 0.27 + noise(p * 4.1 + 3.7) * 0.13 + noise(p * 8.3 + 1.3) * 0.07;
}
// Einzelne Kügelchen in einem Gitter: gibt (Abstand zur nächsten Kugel) zurück
float grains(vec3 p, float share, float small, float big) {
  ivec3 i = ivec3(floor(p));
  vec3 f = fract(p);
  float d = 1.0;
  for (int k = 0; k < 8; k++) {
    ivec3 o = ivec3(k & 1, (k >> 1) & 1, (k >> 2) & 1);
    o = ivec3(f.x > 0.5 ? o.x : -o.x, f.y > 0.5 ? o.y : -o.y, f.z > 0.5 ? o.z : -o.z);
    vec3 h = hash3(i + o);
    if (fract(h.x * 17.3 + h.y * 5.1) > share) continue;
    float r = mix(small, big, h.z * h.z);
    d = min(d, length(vec3(o) + 0.5 + (h - 0.5) * 0.7 - f) - r);
  }
  return d;
}

float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
float smax(float a, float b, float k) { return -smin(-a, -b, k); }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }

/* ---------- Formen ---------- */

const float L = 2.95;            // Länge des Stücks
const float HALF = 0.405;        // halber Winkel
const float H0 = 0.93;           // Höhe
const float FLOOR = 0.082;       // Oberkante Teller
const float TURN = 0.62;         // Drehung auf dem Teller
const vec3 TIP = vec3(-1.40, 0.0, 0.93);

vec3 toCake(vec3 p) {
  p -= TIP;
  float c = cos(TURN), s = sin(TURN);
  return vec3(p.x * c - p.z * s, p.y, p.x * s + p.z * c);
}
vec3 fromCake(vec3 q) {
  float c = cos(TURN), s = sin(TURN);
  return TIP + vec3(q.x * c + q.z * s, q.y, -q.x * s + q.z * c);
}

// Höhe der gebackenen Oberfläche
float crown(vec2 q) {
  float r = length(q) / L;
  float a = atan(q.y, q.x);
  float h = FLOOR + H0 + 0.075 * smoothstep(0.5, 0.88, r) - 0.02 * smoothstep(0.35, 0.0, r);
  h += 0.035 * (fbm(vec3(q * 1.25, 3.0)) - 0.5);
  float rim = smoothstep(0.72, 0.96, r);
  h += rim * 0.05 * (noise(vec3(a * 9.0, r * 7.0, 1.0)) - 0.5);
  h += rim * 0.022 * (noise(vec3(a * 34.0, r * 16.0, 4.0)) - 0.5);
  h -= (1.0 - rim) * 0.012 * smoothstep(0.62, 0.8, noise(vec3(q * 5.0, 9.0)));
  return h;
}

bool plain = false;   // grobe Form ohne Poren, für den Weg des Lichts im Inneren

float cakeShape(vec3 q, bool fine) {
  float side = abs(q.z);
  float r = length(q.xz);
  float cut = dot(vec2(q.x, side), vec2(-sin(HALF), cos(HALF)));
  float rough = max(max(max(cut, r - L), q.y - FLOOR - H0 - 0.13), FLOOR - q.y);
  if (rough > 0.12) return rough - 0.04;
  if (plain && rough < -0.35) return rough + 0.2;
  float a = atan(q.z, q.x);
  // warmer Kuchen sackt unten leicht aus und ist in der Mitte etwas eingefallen
  cut -= 0.022 * exp(-(q.y - FLOOR) * 5.0) - 0.014 * sin(clamp((q.y - FLOOR) / H0, 0.0, 1.0) * PI);
  float wall = r - L - 0.03 * (noise(vec3(a * 7.0, q.y * 1.5, 2.0)) - 0.5) + 0.06 * smoothstep(0.5, 0.0, q.y - FLOOR) * 0.5;
  float top = q.y - crown(q.xz);
  float bottom = FLOOR - q.y;
  float outer = smax(wall, top, 0.26);
  float d = smax(smax(cut, outer, 0.028), bottom, 0.02);
  if (plain || abs(d) > 0.05) return d;

  // Schnittfläche: cremig, feine Körnung, einzelne Poren, leichte Messerspuren
  float onCut = smoothstep(-0.05, -0.01, cut) * smoothstep(0.0, -0.05, outer);
  float open = smoothstep(-0.07, -0.02, cut);
  vec3 s = vec3(q.x, q.y, side + (q.z > 0.0 ? 0.0 : 20.0));
  float relief = 0.034 * (fbm(s * vec3(2.2, 3.6, 2.2)) - 0.5);
  relief += 0.026 * (fbm(s * vec3(6.5, 10.0, 6.5) + 5.0) - 0.5);
  // Stellen, an denen das Messer den Quark mitgenommen hat
  float crumb = smoothstep(0.50, 0.74, fbm(s * vec3(1.9, 3.4, 1.9) + 11.0) + 0.16 * smoothstep(0.30, 0.0, q.y - FLOOR));
  relief += 0.030 * crumb * (fbm(s * 19.0) - 0.30);
  float tear = abs(fbm(s * vec3(1.7, 6.5, 1.7) + 31.0) - 0.5);
  relief += 0.016 * smoothstep(0.026, 0.0, tear) * crumb;
  float holes = grains(s * 6.2, 0.30, 0.05, 0.24) / 6.2;
  relief += 0.75 * max(0.0, 0.014 - holes);
  d += relief * open;
  if (fine) {
    d += open * (0.0022 + 0.0050 * crumb) * (noise(s * 52.0) - 0.5) + open * 0.0013 * (noise(s * 110.0) - 0.5);
    float pin = grains(s * 17.0, 0.30, 0.04, 0.22) / 17.0;
    d += open * max(0.0, 0.004 - pin) * 0.9;
    // Haut oben: feine Fältchen und Pünktchen
    float skin = smoothstep(-0.03, 0.0, outer) * (1.0 - onCut);
    d += skin * 0.0045 * (noise(vec3(q.xz * 24.0, q.y * 12.0)) - 0.5);
    d += skin * 0.0024 * (noise(vec3(q.xz * 70.0, q.y * 40.0)) - 0.5);
  }
  return d;
}

// Sahne: ein gedrehter Strang aus der Tülle, oben eine Spitze
const vec3 CREAM = vec3(1.40, 1.00, -0.04);
const vec3 CREAM2 = vec3(0.02, 0.078, 1.13);
const float SMALL = 0.62;
float creamShape(vec3 p, bool fine) {
  if (plain && length((p - vec3(0.0, 0.2, 0.0)) / vec3(0.33, 0.20, 0.33)) < 1.0) return -0.05;
  vec3 w = p;
  w.y *= 1.10;
  w.xz += 0.20 * (vec2(noise(p * 2.3), noise(p * 2.3 + 9.0)) - 0.5);
  w.xz += 0.055 * (vec2(noise(p * 6.0 + 2.0), noise(p * 6.0 + 17.0)) - 0.5);
  w.y += 0.13 * (noise(p * 2.7 + 4.0) - 0.5) + 0.045 * (noise(p * 6.5 + 8.0) - 0.5);
  w.xz -= vec2(0.10, -0.05) * smoothstep(0.3, 0.95, w.y);
  float rho = length(w.xz);
  float phi = atan(w.z, w.x);
  float d = 1.0;
  float ends = 3.35;
  float lump = 0.030 * (noise(p * 7.0) - 0.5) + 0.014 * (noise(p * 15.0) - 0.5);
  for (int k = 0; k < 4; k++) {
    float t = phi / (2.0 * PI) + 0.5 + float(k);
    float tt = min(t, ends);
    float g = tt / ends;
    float rc = 0.355 * pow(1.0 - g, 0.72);
    float yc = 0.155 + 0.60 * pow(g, 0.92);
    float rr = mix(0.205, 0.10, g) * (0.25 + 0.75 * smoothstep(-0.02, 0.34, t));
    vec2 v = vec2(rho - rc, w.y - yc);
    float extra = max(0.0, t - ends) * 2.0 * PI * max(rho, 0.02);
    float psi = atan(v.y, v.x);
    float ridge = abs(sin(psi * 4.0 + tt * 5.6));
    float edge = rr * (0.74 + 0.34 * pow(ridge, 0.7)) + lump;
    float piece = length(vec2(length(v), extra)) - edge;
    d = smin(d, piece * 0.62, 0.030);
  }
  // Kern und Spitze
  float body = length((w - vec3(0.0, 0.17, 0.0)) / vec3(0.40, 0.21, 0.40)) - 1.0;
  d = smin(d, body * 0.2, 0.03);
  float tipY = clamp((w.y - 0.66) / 0.30, 0.0, 1.0);
  vec2 bend = vec2(0.09, 0.03) * tipY * tipY;
  float peak = max(length(w.xz - bend) - 0.105 * pow(1.0 - tipY, 0.8), max(0.60 - w.y, w.y - 0.965));
  d = smin(d, peak * 0.7, 0.05);
  if (fine && abs(d) < 0.04) {
    d += 0.008 * (noise(p * 24.0) - 0.5) + 0.0045 * (noise(p * 60.0) - 0.5);
    d += max(0.0, 0.005 - grains(p * 15.0, 0.25, 0.03, 0.20) / 15.0) * 0.8;
  }
  return max(d, -p.y - 0.03);
}

float roundCone(vec3 p, float r1, float r2, float h) {
  vec2 q = vec2(length(p.xz), p.y);
  float b = (r1 - r2) / h;
  float a = sqrt(1.0 - b * b);
  float k = dot(q, vec2(-b, a));
  if (k < 0.0) return length(q) - r1;
  if (k > a * h) return length(q - vec2(0.0, h)) - r2;
  return dot(q, vec2(a, b)) - r1;
}
// Erdbeere: Spitze unten bei y = 0; .x = Form, .y = Kernchen (0..1)
vec2 berryBody(vec3 p, float id) {
  p.xz *= 1.0 + 0.06 * sin(atan(p.z, p.x) * 2.0 + id * 2.0);
  p.x += 0.05 * sin(p.y * 4.0 + id);
  float d = roundCone(p, 0.115, 0.262, 0.31);
  if (d > 0.08 || d < -0.12) return vec2(d, 0.0);
  float rows = p.y / 0.082 + 0.35;
  float row = floor(rows);
  float around = 11.0;
  float cell = atan(p.z, p.x) / (2.0 * PI) * around + 0.5 * mod(row, 2.0) + hash1(ivec3(int(row), int(id), 5)) * 0.25;
  vec2 g = vec2(fract(cell) - 0.5, fract(rows) - 0.5);
  float ring = length(p.xz) * 2.0 * PI / around;
  vec2 m = vec2(g.x * ring, g.y * 0.082);
  float e = length(m * vec2(1.25, 0.85));
  float fade = smoothstep(0.52, 0.42, p.y) * smoothstep(-0.11, -0.03, p.y);
  float pit = exp(-e * e / (2.0 * 0.016 * 0.016));
  float nut = smoothstep(0.0125, 0.0085, length(m * vec2(1.5, 0.95)));
  d += fade * (0.017 * pit - 0.010 * nut);
  d += 0.006 * (noise(p * 11.0 + id) - 0.5);
  return vec2(d, nut * fade);
}
const int BERRIES = 5;
const vec4 BERRY[5] = vec4[5](
  vec4(2.02, 1.12, 0.16, 1.02), vec4(2.10, 1.30, -0.36, 1.00), vec4(1.66, 1.20, 0.47, 0.86),
  vec4(0.46, 0.335, 0.60, 0.94), vec4(0.66, 0.15, 1.02, 0.86));
struct Berry { vec3 pos; vec3 x; vec3 y; vec3 z; float size; float cut; };
Berry berry(int i) {
  // BERRY = Lage in Kuchenkoordinaten und Größe, up = Richtung Kelch, face = Normale der Schnittfläche
  vec3 up; vec3 face; float cut;
  if (i == 0) { up = vec3(0.62, 0.22, 0.50); face = vec3(0.10, -0.93, 0.25); cut = 0.04; }
  else if (i == 1) { up = vec3(0.42, 0.40, -0.66); face = vec3(-0.44, 0.52, 0.62); cut = 0.02; }
  else if (i == 2) { up = vec3(-0.70, 0.02, 0.22); face = vec3(-0.10, 0.70, 0.66); cut = 0.02; }
  else if (i == 3) { up = vec3(-0.80, 0.10, -0.10); face = vec3(-0.12, 0.80, 0.52); cut = 0.02; }
  else { up = vec3(-0.80, 0.12, 0.42); face = vec3(0.05, -0.97, 0.12); cut = 0.05; }
  Berry b;
  b.pos = BERRY[i].xyz; b.size = BERRY[i].w; b.cut = cut;
  b.y = normalize(up);
  b.z = normalize(face - dot(face, b.y) * b.y);
  b.x = cross(b.y, b.z);
  return b;
}
vec3 toBerry(vec3 q, Berry b) {
  q -= b.pos;
  return vec3(dot(q, b.x), dot(q, b.y), dot(q, b.z)) / b.size + vec3(0.0, 0.16, 0.0);
}
float berryShape(vec3 q, int i) {
  float far = length(q - BERRY[i].xyz) - 0.50 * BERRY[i].w;
  if (far > 0.12) return far;
  Berry b = berry(i);
  vec3 l = toBerry(q, b);
  float body = berryBody(l, float(i)).x;
  float cutPlane = l.z - b.cut - 0.012 * (noise(l * 7.0) - 0.5) - 0.004 * (noise(l * vec3(40.0, 12.0, 40.0)) - 0.5);
  return smax(body, cutPlane, 0.02) * b.size;
}

/* Teller */
const float R = 2.2;
float lobes(float a) { return 1.0 - 0.020 * (1.0 - pow(abs(cos(a * 5.0)), 0.55)); }
float dish(float r) {
  float s = smoothstep(1.22, 1.72, r);
  return 0.052 + 0.095 * s + 0.11 * smoothstep(1.45, 2.3, r);
}
float plateShape(vec3 p) {
  if (p.y > 0.55) return p.y - 0.4;
  float a = atan(p.z, p.x);
  float r = length(p.xz) / lobes(a);
  float e = 0.004;
  float slope = (dish(r + e) - dish(r - e)) / (2.0 * e);
  float c = 1.0 / sqrt(1.0 + slope * slope);
  float th = mix(0.030, 0.022, smoothstep(1.4, R, r));
  float d = length(vec2(max(r - R, 0.0), (p.y - dish(min(r, R))) * c)) - th;
  float foot = length(vec2(length(p.xz) - 1.18, p.y - 0.02)) - 0.025;
  return min(d * 0.93, foot);
}

/* Krümel */
float crumbs(vec3 p) {
  float y = p.y - FLOOR;
  if (y > 0.12 || length(p.xz) > 1.5) return max(y - 0.06, 0.05);
  vec3 q = toCake(p);
  float near = dot(vec2(q.x, abs(q.z)), vec2(-sin(HALF), cos(HALF)));
  if (near < 0.0 || near > 0.75) return 0.09;
  vec2 g = q.xz * 4.6;
  ivec2 i = ivec2(floor(g));
  float d = 0.09;
  for (int k = 0; k < 4; k++) {
    ivec2 o = ivec2(k & 1, k >> 1);
    vec2 f = fract(g);
    o = ivec2(f.x > 0.5 ? o.x : -o.x, f.y > 0.5 ? o.y : -o.y);
    vec3 h = hash3(ivec3(i + o, 77));
    if (h.z > 0.30 - near * 0.3) continue;
    float s = 0.012 + 0.026 * h.x * h.x;
    vec3 c = vec3((vec2(i + o) + 0.5 + (h.xy - 0.5) * 0.6) / 4.6, FLOOR + s * 0.55);
    vec3 v = vec3(q.x - c.x, p.y - c.z, q.z - c.y);
    d = min(d, (length(v * vec3(1.0, 1.25, 1.1)) - s * (0.75 + 0.5 * noise(v * 60.0 + h * 50.0))) * 0.7);
  }
  return d;
}

/* ---------- Eierlikör auf dem Kuchen ---------- */

const vec2 POUR = vec2(0.74, 0.04);   // hier trifft der Strahl auf, in Kuchenkoordinaten
// Dicke eines zähen Films: innen gleichmäßig, am Rand rund. e = Abstand zum Rand, innen negativ
float film(float e, float thick, float width) {
  float x = clamp(-e / width, 0.0, 1.0);
  return e > 0.0 ? -e * 0.6 : thick * sqrt(1.0 - (1.0 - x) * (1.0 - x));
}
const int RUNS = 7;
const vec4 RUN[7] = vec4[7](   // Stelle an der Kante, Breite, Länge (1 = bis auf den Teller), Tropfen
  vec4(0.38, 0.044, 0.30, 0.018), vec4(0.60, 0.082, 1.20, 0.0), vec4(0.76, 0.060, 0.70, 0.016), vec4(0.94, 0.150, 1.20, 0.0),
  vec4(1.20, 0.052, 0.56, 0.026), vec4(1.36, 0.040, 0.24, 0.014), vec4(1.50, 0.066, 0.92, 0.024));
float runs(float s, float y) {
  // y = 0 an der oberen Kante, 1 am Teller
  float w = s + 0.11 * (noise(vec3(y * 2.1, s * 1.2, 40.0)) - 0.5) + 0.03 * (noise(vec3(y * 6.0, s * 2.0, 43.0)) - 0.5);
  float d = max(abs(s - 0.94) - 0.60, y * H0 - 0.05 - 0.17 * noise(vec3(s * 4.2, 1.0, 42.0)));
  for (int i = 0; i < RUNS; i++) {
    float down = clamp(y / RUN[i].z, 0.0, 1.0);
    float wide = RUN[i].y * (0.86 + 0.28 * noise(vec3(y * 4.0, float(i) * 3.0, 46.0))) * (1.0 - 0.30 * smoothstep(0.0, 0.7, down)) + RUN[i].w * smoothstep(0.72, 0.96, down) + (RUN[i].z > 1.0 ? 0.05 * smoothstep(0.78, 1.0, y) : 0.0);
    float c = length(vec2(w - RUN[i].x, max(0.0, y - RUN[i].z) * H0)) - wide;
    d = smin(d, c, 0.11);
  }
  return d;
}
float puddle(float s, float away) {
  vec2 v = vec2(s - 0.93, away - 0.10);
  float a = atan(v.y, v.x);
  float d = (length(v / vec2(0.86, 0.40)) - 1.0) * 0.40;
  d += 0.075 * (noise(vec3(cos(a) * 1.6, sin(a) * 1.6, 44.0)) - 0.5) + 0.03 * (noise(vec3(s * 7.0, away * 7.0, 45.0)) - 0.5);
  return d;
}
float likoerShape(vec3 p) {
  vec3 q = toCake(p);
  float far = length(q - vec3(0.95, 0.55, 0.25)) - 1.25;
  if (far > 0.15) return far;
  bool keep = plain;
  plain = true;
  float c = cakeShape(q, false);
  plain = keep;
  float away = dot(q.xz, vec2(-sin(HALF), cos(HALF)));
  float s = dot(q.xz, vec2(cos(HALF), sin(HALF)));
  float d = 1.0;
  if (c < 0.12) {
    // Ein Film auf der Oberfläche: oben ein Fleck, an der Schnittkante läuft er in Bahnen herunter
    float top = crown(q.xz);
    float y = (top - q.y) / (top - FLOOR);
    float e = 1.0;
    float edge = smoothstep(-0.20, -0.03, away);
    if (edge < 1.0) {
      vec2 o = q.xz - vec2(0.84, 0.0);
      float blob = length(o * vec2(1.0, 0.9)) - 0.62 + 0.15 * (noise(vec3(q.xz * 3.1, 41.0)) - 0.5);
      e = max(blob, y * H0 - 0.12);
    }
    if (edge > 0.0) e = mix(e, runs(s, max(y, 0.0)), edge);
    float thick = 0.024 + 0.010 * noise(vec3(q.xz * 3.0, 47.0)) + 0.026 * edge * smoothstep(0.05, 0.8, y);
    d = c - mix(film(e, thick, 0.065), 0.05, smoothstep(0.07, 0.12, c));
  } else {
    d = c - 0.05;
  }
  float flat1 = p.y - FLOOR;
  float pool = flat1 > 0.12 ? flat1 - 0.05 : max(flat1 - film(puddle(s, away), 0.046, 0.10), -0.05 - flat1);
  return smin(d, pool, 0.07) * 0.6;
}
// Wann kommt der Likör hier an? 0 = Auftreffpunkt, 1 = ganz zuletzt
float arrival(vec3 p) {
  vec3 q = toCake(p);
  float away = dot(q.xz, vec2(-sin(HALF), cos(HALF)));
  float s = dot(q.xz, vec2(cos(HALF), sin(HALF)));
  float top = crown(q.xz);
  float y = clamp((top - q.y) / (top - FLOOR), 0.0, 1.0);
  float flat1 = 0.32 * length(q.xz - POUR) / 0.75;
  float slow = 0.38 + 0.22 * noise(vec3(s * 5.0, 3.0, 49.0));
  float pool = 0.10 + slow + 0.32 * length(vec2((s - 0.9) * 0.8, max(away, 0.0) * 1.4));
  float down = flat1 + slow * y;
  return clamp(mix(down, max(down, pool), smoothstep(0.86, 0.97, y)), 0.0, 1.0);
}

/* ---------- Eierbecher ---------- */

const float CUP_LEVEL = 1.27;     // so voll wird eingeschenkt
const vec4 CUP_FIELD = vec4(0.0, -0.1, 0.8, 1.7);   // Ausschnitt des Abstandsfelds: r, y, Breite, Höhe
float cupShape(vec3 p) {
  vec2 q = vec2(length(p.xz), p.y);
  vec2 out1 = max(vec2(q.x - 0.74, max(q.y - 1.54, -0.06 - q.y)), 0.0);
  float far = length(out1);
  if (far > 0.0) return far + 0.08;
  return textureLod(uCupShape, (q - CUP_FIELD.xy) / CUP_FIELD.zw, 0.0).r;
}
// Mitte der Becherwand
float cupWall(float y) {
  float t = clamp((1.2 - y) / 0.68, 0.0, 1.0);
  return 0.553 * sqrt(1.0 - t * t);
}
float cupSurface(vec2 p) {
  float r = length(p);
  float y = CUP_LEVEL + 0.022 * smoothstep(0.45, 0.535, r) * smoothstep(0.45, 0.535, r);
  return y + 0.012 * (noise(vec3(p * 4.0, 51.0)) - 0.5);
}
float cupLikoer(vec3 p, bool fine) {
  float r = length(p.xz);
  float d = max(max(p.y - cupSurface(p.xz), r - cupWall(p.y)), 0.5 - p.y);
  if (fine) {
    // ein paar Bläschen vom Einschenken, meist am Rand
    float edge = smoothstep(0.25, 0.5, r);
    vec3 g = vec3(p.x, 0.0, p.z) * 13.0;
    float b = grains(g + vec3(3.0, 0.5, 7.0), 0.05 + 0.20 * edge, 0.05, 0.24) / 13.0;
    d -= 0.004 * smoothstep(0.004, -0.004, b);
  }
  return d * 0.9;
}

const int PLATE = 1, CAKE = 2, SAHNE = 3, BEERE = 4, KRUEMEL = 5, LIKOER = 6, BECHER = 7;

float part(int id, int sub, vec3 p, bool fine) {
  if (id == PLATE) return plateShape(p);
  if (id == CAKE) return cakeShape(toCake(p), fine);
  if (id == SAHNE) return sub == 0 ? creamShape(toCake(p) - CREAM, fine) : creamShape((p - CREAM2) / SMALL, fine) * SMALL;
  if (id == BEERE) return berryShape(toCake(p), sub);
  if (id == LIKOER) return sub == 0 ? likoerShape(p) : cupLikoer(p, fine);
  if (id == BECHER) return cupShape(p);
  return crumbs(p);
}

float map(vec3 p, bool fine, out int id, out int sub) {
  float d = 1e3;
  id = 0; sub = 0;
  if (uBecher) {
    d = cupShape(p); id = BECHER;
    if (uLikoer) {
      float l = cupLikoer(p, fine);
      if (l < d) { d = l; id = LIKOER; sub = 1; }
    }
    return d;
  }
  d = plateShape(p); id = PLATE;
  vec3 q = toCake(p);
  float room = max(length(q - vec3(1.5, 0.8, 0.2)) - 2.05, -0.02);
  if (room < 0.15) {
    float c = cakeShape(q, fine);
    if (c < d) { d = c; id = CAKE; }
    float far = length(q - CREAM - vec3(0.0, 0.4, 0.0)) - 0.72;
    float s = far > 0.12 ? far : creamShape(q - CREAM, fine);
    if (s < d) { d = s; id = SAHNE; sub = 0; }
    for (int i = 0; i < BERRIES; i++) {
      float b = berryShape(q, i);
      if (b < d) { d = b; id = BEERE; sub = i; }
    }
  } else {
    d = min(d, room);
  }
  float far2 = length(p - CREAM2 - vec3(0.0, 0.25, 0.0)) - 0.47;
  float s2 = far2 > 0.12 ? far2 : creamShape((p - CREAM2) / SMALL, fine) * SMALL;
  if (s2 < d) { d = s2; id = SAHNE; sub = 1; }
  float k = crumbs(p);
  if (k < d) { d = k; id = KRUEMEL; sub = 0; }
  if (uLikoer) {
    float l = likoerShape(p);
    if (l < d) { d = l; id = LIKOER; sub = 0; }
  }
  return d;
}

/* ---------- Strahlen ---------- */

const vec3 BOX = vec3(2.45, 2.15, 2.45);
bool enter(vec3 ro, vec3 rd, out float t0, out float t1) {
  vec3 inv = 1.0 / rd;
  vec3 a = (vec3(-BOX.x, -0.01, -BOX.z) - ro) * inv;
  vec3 b = (BOX - ro) * inv;
  vec3 lo = min(a, b), hi = max(a, b);
  t0 = max(max(max(lo.x, lo.y), lo.z), 0.0);
  t1 = min(min(hi.x, hi.y), hi.z);
  return t1 > t0;
}
// 0 = nichts, sonst Teil; Boden (y = 0) zählt als -1
int march(vec3 ro, vec3 rd, float eps, int steps, out float t, out int sub) {
  float t0, t1;
  float ground = rd.y < -1e-4 ? -ro.y / rd.y : 1e6;
  sub = 0;
  if (enter(ro, rd, t0, t1)) {
    t = t0;
    int id;
    for (int i = 0; i < steps; i++) {
      float d = map(ro + rd * t, false, id, sub);
      if (d < eps) return id;
      t += d * 0.82;
      if (t > t1) break;
    }
  }
  t = ground;
  return ground < 1e5 ? -1 : 0;
}
bool marchPlate(vec3 ro, vec3 rd, out float t) {
  float t1;
  if (!enter(ro, rd, t, t1)) return false;
  for (int i = 0; i < 160; i++) {
    float d = plateShape(ro + rd * t);
    if (d < 0.0005) return true;
    t += d * 0.9;
    if (t > t1) break;
  }
  return false;
}
bool blocked(vec3 ro, vec3 rd) {
  float t0, t1;
  if (!enter(ro, rd, t0, t1)) return false;
  float t = max(t0, 0.004);
  int id, sub;
  for (int i = 0; i < 48; i++) {
    float d = map(ro + rd * t, false, id, sub);
    if (d < 0.0012) return true;
    t += max(d * 0.9, 0.004);
    if (t > t1) return false;
  }
  return false;
}
vec3 normalAt(int id, int sub, vec3 p) {
  float e = id == PLATE ? 0.002 : 0.0016;
  vec2 k = vec2(1.0, -1.0);
  return normalize(
    k.xyy * part(id, sub, p + k.xyy * e, true) + k.yyx * part(id, sub, p + k.yyx * e, true) +
    k.yxy * part(id, sub, p + k.yxy * e, true) + k.xxx * part(id, sub, p + k.xxx * e, true));
}

/* ---------- Licht: dasselbe Studio wie auf der Website ---------- */

vec3 lin(int hex) {
  vec3 c = vec3((hex >> 16) & 255, (hex >> 8) & 255, hex & 255) / 255.0;
  return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
}
const vec3 SUN = vec3(-0.560, 0.700, 0.443);
vec3 room(vec3 rd, bool lamps) {
  vec3 t = vec3(10.0, 6.0, 10.0) / max(abs(rd), 1e-4);
  float m = min(min(t.x, t.y), t.z);
  vec3 p = rd * m;
  vec3 c = vec3(0.30, 0.292, 0.284);
  if (p.y < -5.7) c = vec3(0.36, 0.345, 0.33);
  if (p.z > 9.9 && abs(p.x) < 5.0 && abs(p.y - 1.4) < 2.4) c = vec3(2.3, 2.2, 2.06);
  if (!lamps) return c;
  if (p.y > 5.9 && abs(p.x) < 4.0 && abs(p.z) < 4.0) c = vec3(2.7);
  if (p.x < -9.9 && abs(p.y - 2.2) < 3.0 && abs(p.z - 1.0) < 4.2) {
    // Fenster mit Sprossen
    float bar = min(abs(p.z - 1.0), abs(p.y - 2.9));
    c = bar < 0.16 ? vec3(0.8) : vec3(10.6, 10.8, 11.1);
  }
  if (p.x > 9.9 && abs(p.y - 1.0) < 2.5 && abs(p.z - 3.0) < 1.5) c = vec3(2.4);
  return c;
}
vec3 direct(vec3 p, vec3 n) {
  float pick = rnd();
  vec2 u = rnd2();
  vec3 dir; vec3 power;
  if (pick < 0.34) {              // Sonne, leicht weich
    float a = u.x * 2.0 * PI, r = sqrt(u.y) * 0.13;
    vec3 t = normalize(cross(SUN, vec3(0.0, 1.0, 0.0)));
    dir = normalize(SUN + r * (cos(a) * t + sin(a) * cross(t, SUN)));
    power = vec3(1.95, 1.87, 1.74) / 0.34;
  } else if (pick < 0.60) {       // Decke
    vec3 q = vec3((u.x - 0.5) * 8.0, 6.0, (u.y - 0.5) * 8.0);
    float dd = dot(q, q); dir = q / sqrt(dd);
    power = vec3(2.7) * 64.0 * dir.y / dd / 0.26;
  } else if (pick < 0.93) {       // Fenster links
    vec3 q = vec3(-10.0, 2.2 + (u.x - 0.5) * 6.0, 1.0 + (u.y - 0.5) * 8.4);
    float dd = dot(q, q); dir = q / sqrt(dd);
    float bar = min(abs(q.z - 1.0), abs(q.y - 2.9));
    power = (bar < 0.16 ? vec3(0.8) : vec3(10.6, 10.8, 11.1)) * 50.4 * -dir.x / dd / 0.33;
  } else {                        // Aufheller rechts
    vec3 q = vec3(10.0, 1.0 + (u.x - 0.5) * 5.0, 3.0 + (u.y - 0.5) * 3.0);
    float dd = dot(q, q); dir = q / sqrt(dd);
    power = vec3(2.4) * 15.0 * dir.x / dd / 0.07;
  }
  float c = dot(n, dir);
  if (c <= 0.0 || blocked(p + n * 0.003, dir)) return vec3(0.0);
  return power * c / PI;
}

/* ---------- Oberflächen ---------- */

struct Skin { vec3 color; float gloss; float rough; float depth; float share; vec3 inner; bool metal; };

float specks(vec2 p, float scale, float share, float small, float big, int id) {
  vec2 g = p * scale;
  ivec2 i = ivec2(floor(g));
  vec2 f = fract(g);
  float v = 0.0;
  for (int k = 0; k < 4; k++) {
    ivec2 o = ivec2(k & 1, k >> 1);
    o = ivec2(f.x > 0.5 ? o.x : -o.x, f.y > 0.5 ? o.y : -o.y);
    vec3 h = hash3(ivec3(i + o, id));
    if (h.z > share) continue;
    float r = mix(small, big, fract(h.z * 91.7));
    vec2 w = vec2(o) + 0.5 + (h.xy - 0.5) * 0.8 - f;
    w *= rot(h.x * 6.0); w.x *= 1.0 + h.y;
    v = max(v, smoothstep(r, r * 0.55, length(w)));
  }
  return v;
}

// Bausteine des Musters, gemeinsam für Teller und Eierbecher
vec3 scaleBand(float turn, float rows, float cloud) {
  // turn zählt die Schuppen rundherum, rows die Reihen
  vec3 cobalt = lin(0x4a68b4), sky = lin(0xd3def2);
  vec3 scale = cobalt;
  for (int k = 1; k >= 0; k--) {
    float row = floor(rows) + float(k);
    float u = turn + 0.5 * mod(row, 2.0);
    vec2 w = vec2(fract(u) - 0.5, (rows - row) * 0.62 + 0.0);
    float q = length(w);
    if (q < 0.62) {
      float line = smoothstep(0.40, 0.50, q);
      scale = mix(mix(lin(0x5f7cc4), lin(0x3d5cae), smoothstep(0.0, 0.4, q)), sky, line * 0.9);
      scale = mix(scale, sky, 0.55 * smoothstep(0.13, 0.05, q));
    }
  }
  return mix(scale, sky, 0.22 * cloud);
}
// Kleine Ranke, o = Lage zur Mitte des Bogens
float tendril(vec2 o) {
  float g = 0.0;
  vec2 m = vec2(abs(o.x), o.y);
  for (int k = 0; k < 3; k++) {
    vec2 ctr = vec2(0.035 + 0.048 * float(k), 0.006 * float(k) - 0.004);
    vec2 v = m - ctr;
    float rad = 0.017 - 0.003 * float(k);
    float spiral = abs(length(v) - rad * (0.62 + 0.38 * cos(atan(v.y, v.x) * 0.5 + 0.7)));
    g = max(g, smoothstep(0.0032, 0.0016, spiral) * step(length(v), rad * 1.25));
  }
  return max(g, smoothstep(0.0034, 0.0018, abs(length(o * vec2(1.0, 0.8)) - 0.012)));
}
vec3 flower(vec3 c, vec2 v, int k) {
  float q = length(v), t = atan(v.y, v.x);
  float petal = 0.055 * (0.62 + 0.38 * abs(cos(t * 2.5)));
  vec3 tone = k % 3 == 0 ? lin(0x3558a8) : k % 3 == 1 ? lin(0xc9583a) : lin(0x4a69b5);
  float leaf = length((v - vec2(0.085, 0.03)) * mat2(1.0, 0.5, -0.5, 1.0) * vec2(1.0, 2.6)) - 0.045;
  leaf = min(leaf, length((v - vec2(-0.07, 0.055)) * mat2(1.0, -0.8, 0.8, 1.0) * vec2(1.0, 2.6)) - 0.045);
  c = mix(c, lin(0x5b7a4a), smoothstep(0.006, -0.004, leaf) * 0.85);
  c = mix(c, tone * (0.8 + 0.5 * smoothstep(0.0, 0.05, q)), smoothstep(petal + 0.004, petal - 0.004, q) * 0.9);
  return mix(c, lin(0xd9a53a), smoothstep(0.016, 0.010, q));
}
const vec3 OCHRE = vec3(0.62, 0.40, 0.13), GOLD = vec3(0.86, 0.60, 0.25);

vec3 porcelain(vec3 p, out bool gold) {
  gold = false;
  float a = atan(p.z, p.x);
  float r = length(p.xz) / lobes(a) / R;
  vec3 c = lin(0xf3f1ec);
  if (p.y < dish(r * R) - 0.004) return c;
  // Schuppenband
  float swag = abs(sin(a * 5.0));
  float inner = 0.858 - 0.026 * swag;
  float band = smoothstep(inner - 0.002, inner + 0.002, r) * smoothstep(0.975, 0.971, r);
  if (band > 0.0) c = mix(c, scaleBand(a / (2.0 * PI) * 164.0, (1.0 - r) / 0.0166, fbm(vec3(p.xz * 6.0, 2.0))), band);
  // Goldlinie unter dem Band, kleine Ranken
  float g = smoothstep(0.0055, 0.0035, abs(r - inner));
  float phase = fract(a * 5.0 / PI + 0.5) - 0.5;
  g = max(g, tendril(vec2(phase * 0.42, r - (inner - 0.045 + 0.02 * cos(phase * 6.28)))));
  c = mix(c, OCHRE, g * 0.9);
  if (r > 0.979) { gold = true; c = GOLD; }
  // Streublümchen
  for (int k = 0; k < 7; k++) {
    float fa = float(k) * 0.8976 + 0.35;
    float fr = (k & 1) == 0 ? 1.42 : 1.10;
    vec2 v = p.xz - fr * vec2(cos(fa), sin(fa));
    if (dot(v, v) > 0.05) continue;
    c = flower(c, v * rot(fa * 2.3), k);
  }
  return c;
}

// Der Eierbecher: dasselbe Band unter dem Rand, darunter Blümchen, unten ein Goldstreifen
vec3 cupPaint(vec3 p, vec3 n, out bool gold) {
  gold = p.y > 1.408 || (p.y > 0.050 && p.y < 0.092 && length(p.xz) > 0.44);
  if (gold) return GOLD;
  vec3 c = lin(0xf3f1ec);
  if (p.y < 0.03 || (p.y > 0.53 && dot(n.xz, p.xz) < 0.0)) return c;
  float a = atan(p.z, p.x);
  float ring = 0.572;
  float swag = abs(sin(a * 4.0));
  float low = 1.150 + 0.050 * swag;
  float band = smoothstep(low - 0.004, low + 0.004, p.y) * smoothstep(1.404, 1.398, p.y);
  if (band > 0.0) c = mix(c, scaleBand(a / (2.0 * PI) * 46.0, (1.440 - p.y) / 0.0365, fbm(p * 6.0 + 2.0)), band);
  float g = smoothstep(0.011, 0.007, abs(p.y - low));
  float phase = fract(a * 4.0 / PI + 0.5) - 0.5;
  g = max(g, tendril(vec2(phase * ring * PI / 4.0, low - 0.075 - p.y - 0.035 * cos(phase * 6.28)) * 0.62));
  g = max(g, smoothstep(0.009, 0.006, abs(p.y - 0.445)) * step(length(p.xz), 0.3));
  c = mix(c, OCHRE, g * 0.9);
  for (int k = 0; k < 5; k++) {
    float fa = float(k) * 1.2566 + 1.05;
    float turn = mod(a - fa + PI, 2.0 * PI) - PI;
    vec2 v = vec2(-turn * length(p.xz), p.y - ((k & 1) == 0 ? 0.88 : 0.80)) / 1.15;
    if (dot(v, v) > 0.05) continue;
    c = flower(c, v * rot(float(k) * 1.7 + 0.4), k);
  }
  return c;
}

Skin skinAt(int id, int sub, vec3 p, vec3 n) {
  Skin s;
  s.metal = false; s.depth = 0.0; s.share = 0.0; s.inner = vec3(0.99);
  if (id == -1) { s.color = lin(0xdedbd7); s.gloss = 0.0; s.rough = 1.0; return s; }
  vec3 q = toCake(p);
  float dust = 0.0;
  if (id == PLATE) {
    s.color = porcelain(p, s.metal);
    s.gloss = 0.045; s.rough = s.metal ? 0.16 : 0.035;
    if (n.y > 0.7) {
      float near = max(dot(vec2(q.x, abs(q.z)), vec2(-sin(HALF), cos(HALF))), 0.0);
      float zone = smoothstep(0.75, 0.05, near) * smoothstep(1.7, 1.2, length(p.xz));
      dust = specks(p.xz, 30.0, 0.34 * zone, 0.10, 0.32, 3);
      s.color = mix(s.color, lin(0x7a4a26), dust * 0.85);
      s.gloss *= 1.0 - dust;
    }
    return s;
  }
  if (id == BECHER) {
    s.color = cupPaint(p, n, s.metal);
    s.gloss = 0.045; s.rough = s.metal ? 0.16 : 0.035;
    return s;
  }
  if (id == LIKOER) {
    vec3 m = sub == 0 ? q : p;
    s.color = mix(lin(0xfcde8c), lin(0xf8d06c), fbm(m * 2.6 + 60.0));
    if (sub == 0) s.color = mix(lin(0xffe290), lin(0xffd56a), fbm(m * 2.6 + 60.0));   // dünner Film, durch das Streulicht wird er wieder satter
    s.gloss = 0.048; s.rough = 0.10;
    s.depth = 0.040; s.share = 0.42; s.inner = vec3(0.9998, 0.9984, 0.982);
    return s;
  }
  if (id == CAKE || id == KRUEMEL) {
    float r = length(q.xz) / L;
    float a = atan(q.z, q.x);
    float under = crown(q.xz) - q.y;
    float cut = -dot(vec2(q.x, abs(q.z)), vec2(-sin(HALF), cos(HALF)));
    float wall = (1.0 - r) * L - 0.03 * (noise(vec3(a * 7.0, q.y * 1.5, 2.0)) - 0.5);
    float shell = -smax(-wall, -under, 0.26);
    // Quark: helles Elfenbein, nach oben etwas gelber
    vec3 curd = mix(lin(0xfbf3da), lin(0xf9e9bd), smoothstep(0.5, 0.05, under));
    curd *= 0.965 + 0.07 * fbm(q * vec3(3.0, 6.0, 3.0));
    // Backhaut
    float heat = smoothstep(0.55, 1.0, r + 0.10 * (fbm(vec3(q.xz * 2.4, 1.0)) - 0.5) + 0.05 * (noise(vec3(a * 26.0, r * 9.0, 2.0)) - 0.5));
    float blotch = smoothstep(0.42, 0.78, fbm(vec3(q.xz * 1.9, 6.0)));
    vec3 skin = mix(lin(0xf3dca0), lin(0xe6bd6c), blotch * 0.75);
    skin = mix(skin, lin(0xcb8536), smoothstep(0.30, 0.72, heat));
    skin = mix(skin, lin(0x8c4a1c), smoothstep(0.68, 0.97, heat));
    skin *= 0.90 + 0.2 * noise(vec3(q.xz * 17.0, 3.0));
    skin = mix(skin, lin(0x9a5a26), 0.55 * smoothstep(0.66, 0.80, noise(vec3(q.xz * 8.0, 12.0))) * smoothstep(0.35, 0.8, r));
    vec3 crust = mix(lin(0xc98a42), lin(0x84461c), smoothstep(0.25, 0.8, fbm(vec3(a * 12.0, q.y * 3.2, 7.0)) + 0.25 * smoothstep(0.7, 1.05, q.y)));
    crust = mix(crust, lin(0xe2b56c), 0.6 * smoothstep(0.5, 0.05, q.y - FLOOR) * noise(vec3(a * 9.0, q.y * 5.0, 1.0)));
    float jag = 0.012 * (noise(q * 14.0) - 0.5);
    float topSkin = smoothstep(0.046, 0.014, shell + jag) * smoothstep(0.30, 0.12, under);
    float topGlow = smoothstep(0.14, 0.02, shell + jag);
    float sideSkin = smoothstep(0.052, 0.016, shell + jag);
    float sideGlow = smoothstep(0.17, 0.03, wall + jag);
    vec3 c = curd;
    c = mix(c, lin(0xf0d088), topGlow * 0.55);
    c = mix(c, lin(0xe8bd74), sideGlow * 0.6);
    c = mix(c, skin, topSkin);
    c = mix(c, crust, sideSkin * (1.0 - topSkin));
    // Unterseite: nur ein Hauch Farbe, kein Boden
    c = mix(c, lin(0xeecb8a), 0.35 * smoothstep(0.035, 0.0, q.y - FLOOR));
    // Zimt
    if (n.y > 0.5 && under < 0.03) {
      float cloud = smoothstep(0.32, 0.72, fbm(vec3(q.xz * 2.7, 20.0)));
      dust = specks(q.xz, 34.0, 0.16 + 0.62 * cloud, 0.10, 0.36, 5);
      dust = max(dust, 0.8 * specks(q.xz + 3.0, 62.0, 0.10 + 0.55 * cloud, 0.12, 0.40, 6));
      c = mix(c, lin(0x70401c), dust * 0.80);
    }
    if (id == KRUEMEL) { c = mix(lin(0xf3e0ae), lin(0xc98d48), smoothstep(0.35, 0.7, noise(p * 9.0))); }
    s.color = c;
    bool skinny = max(topSkin, sideSkin) > 0.5;
    s.gloss = skinny ? 0.034 : 0.030;
    s.rough = skinny ? 0.27 + 0.14 * noise(vec3(q.xz * 6.0, 1.0)) : 0.42;
    s.gloss *= 1.0 - 0.8 * dust;
    s.depth = 0.034; s.share = skinny ? 0.30 : 0.58;
    s.inner = vec3(0.9992, 0.9975, 0.988);
    return s;
  }
  if (id == SAHNE) {
    s.color = lin(0xf7f1e4);
    if (sub == 0 && n.y > 0.15) {
      dust = specks(q.xz + q.y * 0.4, 30.0, 0.10, 0.08, 0.26, 8);
      s.color = mix(s.color, lin(0x7d4c28), dust * 0.75);
    }
    s.gloss = 0.03; s.rough = 0.36;
    s.depth = 0.036; s.share = 0.45; s.inner = vec3(0.9993, 0.9986, 0.9962);
    return s;
  }
  // Erdbeere
  Berry b = berry(sub);
  vec3 l = toBerry(q, b);
  vec2 body = berryBody(l, float(sub));
  bool open = dot(n, b.z) > 0.6 && body.x < -0.006;
  s.depth = 0.040; s.share = 0.30; s.inner = vec3(0.985, 0.72, 0.66);
  if (open) {
    float in1 = -body.x;
    float ang = atan(l.y - 0.2, l.x);
    float fibre = noise(vec3(ang * 13.0, in1 * 9.0, float(sub)));
    vec3 c = mix(lin(0xb90d15), lin(0xdc2f2b), smoothstep(0.0, 0.07, in1));
    c = mix(c, lin(0xf4a48c), smoothstep(0.05, 0.17, in1 + 0.05 * (fibre - 0.5)));
    c = mix(c, lin(0xfbe3d3), smoothstep(0.13, 0.24, in1 + 0.05 * (fibre - 0.5)));
    c = mix(c, lin(0xf2745f), 0.55 * smoothstep(0.55, 0.85, fibre) * smoothstep(0.04, 0.10, in1) * smoothstep(0.24, 0.14, in1));
    float slit = abs(l.x + 0.02 * sin(l.y * 18.0)) - 0.016 * smoothstep(0.42, 0.25, l.y) * smoothstep(0.02, 0.12, l.y);
    c = mix(c, lin(0xe98a74), 0.7 * smoothstep(0.012, -0.004, slit) * step(0.03, l.y) * step(l.y, 0.42));
    s.color = c;
    s.gloss = 0.045; s.rough = 0.17;
    s.inner = mix(vec3(0.99, 0.84, 0.80), vec3(0.998, 0.975, 0.955), smoothstep(0.05, 0.2, in1));
  } else {
    vec3 c = mix(lin(0xb20812), lin(0xd4161a), smoothstep(0.3, 0.8, noise(l * 4.0 + float(sub) * 3.0)));
    c = mix(c, lin(0xe88a68), 0.6 * smoothstep(0.44, 0.56, l.y));
    c = mix(c, lin(0xe9c063), body.y * 0.9);
    s.color = c;
    s.gloss = 0.05; s.rough = 0.13;
  }
  return s;
}

/* ---------- Pfad ---------- */

vec3 hemi(vec3 n) {
  vec2 u = rnd2();
  float z = u.x * 2.0 - 1.0, a = u.y * 2.0 * PI, r = sqrt(max(0.0, 1.0 - z * z));
  return normalize(n + vec3(r * cos(a), r * sin(a), z) * 0.9995);
}
vec3 ball() {
  vec2 u = rnd2();
  float z = u.x * 2.0 - 1.0, a = u.y * 2.0 * PI, r = sqrt(max(0.0, 1.0 - z * z));
  return vec3(r * cos(a), r * sin(a), z);
}

uniform bool uPlateOnly;
// plateOnly/cakeOnly/likoerOnly: nur diese Fläche zählt als Bild, der Rest leuchtet nur mit
// inside: der Strahl startet schon auf einer Fläche, gesucht ist nur das Licht aus dieser Richtung
vec4 trace(vec3 ro, vec3 rd, bool plateOnly, bool cakeOnly, bool likoerOnly, bool inside) {
  vec3 sum = vec3(0.0), thr = vec3(1.0);
  bool lamps = !inside;
  float alpha = 0.0;
  for (int bounce = 0; bounce < 5; bounce++) {
    float t; int sub;
    int id;
    if (bounce == 0 && plateOnly) { id = marchPlate(ro, rd, t) ? PLATE : 0; sub = 0; }
    else id = march(ro, rd, bounce == 0 ? 0.0005 : 0.002, bounce == 0 ? 220 : 56, t, sub);
    if (bounce == 0 && !inside) {
      if (id <= 0 || (cakeOnly && id == PLATE) || (likoerOnly && id != LIKOER)) return vec4(0.0);
      alpha = 1.0;
    }
    if (id == 0) { sum += thr * room(rd, lamps); break; }
    vec3 p = ro + rd * t;
    vec3 n = id == -1 ? vec3(0.0, 1.0, 0.0) : normalAt(id, sub, p);
    Skin s = skinAt(id, sub, p, n);
    if (uLayer == 6 && !inside) return vec4(s.color, 1.0);
    if (uLayer == 7 && !inside) return vec4(n, 1.0);
    float cosv = max(dot(n, -rd), 0.02);
    float f = s.gloss + (1.0 - s.gloss) * pow(1.0 - cosv, 5.0) * (1.0 - s.rough) * step(0.001, s.gloss);
    if (s.metal) f = 0.5;
    float chance = s.metal ? 0.5 : clamp(f * 2.5, 0.0, 0.7);
    if (rnd() < chance) {
      thr *= f / chance;
      if (s.metal) thr *= s.color;
      float a2 = s.rough * s.rough; a2 *= a2;
      vec2 u = rnd2();
      float ct = sqrt((1.0 - u.x) / (1.0 + (a2 - 1.0) * u.x)), st = sqrt(1.0 - ct * ct);
      vec3 tx = normalize(cross(n, abs(n.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
      vec3 h = normalize(tx * st * cos(u.y * 2.0 * PI) + cross(n, tx) * st * sin(u.y * 2.0 * PI) + n * ct);
      rd = reflect(rd, h);
      if (dot(rd, n) <= 0.0) break;
      // Sonne als Glanzlicht
      float sunny = smoothstep(0.9900, 0.9925, dot(rd, SUN));
      if (sunny > 0.0 && !blocked(p + n * 0.003, rd)) sum += min(thr * vec3(31.0, 30.0, 28.0) * sunny, 6.0);
      ro = p + n * 0.003;
      lamps = true;
      continue;
    }
    thr *= (1.0 - f) / (1.0 - chance);
    if (s.share > 0.0 && rnd() < s.share && bounce < 3) {
      // Licht wandert ein Stück durch Quark, Sahne oder Fruchtfleisch
      vec3 tint = sqrt(s.color);
      vec3 dir = -hemi(n);
      vec3 x = p - n * 0.002;
      bool out1 = false;
      vec3 w = tint;
      plain = true;
      for (int k = 0; k < 28; k++) {
        float len = -log(max(rnd(), 1e-5)) * s.depth;
        vec3 y = x + dir * len;
        if (part(id, sub, y, false) > 0.0) {
          float lo = 0.0, hi = len;
          for (int j = 0; j < 4; j++) {
            float mid = 0.5 * (lo + hi);
            if (part(id, sub, x + dir * mid, false) > 0.0) hi = mid; else lo = mid;
          }
          x += dir * hi;
          out1 = true;
          break;
        }
        x = y;
        w *= s.inner;
        dir = ball();
      }
      plain = false;
      if (id == LIKOER && sub == 0 && x.y < FLOOR + 0.004) out1 = false;   // unter der Pfütze liegt der Teller
      if (out1) {
        p = x;
        n = normalAt(id, sub, p);
        p -= n * part(id, sub, p, false);
        p -= n * part(id, sub, p, false) * 0.8;
        if (id == CAKE || id == BEERE) {
          Skin e = skinAt(id, sub, p, n);
          w *= sqrt(e.color);
        } else {
          w *= tint;
        }
        thr *= w;
      } else {
        thr *= s.color * 0.94;
      }
    } else {
      thr *= s.color;
    }
    sum += thr * min(direct(p, n), vec3(8.0));
    ro = p + n * 0.003;
    rd = hemi(n);
    lamps = false;
    if (bounce > 1) {
      float keep = clamp(max(thr.x, max(thr.y, thr.z)), 0.1, 0.95);
      if (rnd() > keep) break;
      thr /= keep;
    }
  }
  return vec4(min(sum, vec3(12.0)), alpha);
}

// Mattes Licht an einer Stelle der Oberfläche. Den Glanz rechnet später die Website, er wandert ja mit.
vec4 glow(int id, int sub, vec3 p, vec3 n) {
  Skin s = skinAt(id, sub, p, n);
  if (uLayer == 6) return vec4(s.color, 1.0);
  if (uLayer == 7) return vec4(n, 1.0);
  vec3 light = min(direct(p, n), vec3(8.0));
  light += trace(p + n * 0.003, hemi(n), false, false, false, true).rgb;
  return vec4(s.color * light, 1.0);
}
uniform int uSheet;      // Hilfsbilder 6/7 für: 0 = Szene, 10 = Becher, 11 = Likörspiegel
const float CUP_BACK = 4.468;   // Naht hinten, von der Kamera abgewandt
const vec4 CUP_SHADOW = vec4(-0.9, -2.1, 3.0, 3.0);   // x, z, Breite, Tiefe

void main() {
  seed = uvec4(uvec2(gl_FragCoord.xy), uint(uFrame), 71u);
  pcg4d(seed);
  vec2 j = rnd2() + rnd2() - 1.0;          // weicher Dreiecksfilter
  if (uLayer == 3 || uLayer == 4 || uLayer == 9) j = vec2(0.0);
  vec2 uv = ((gl_FragCoord.xy + j * 0.75) / uSize) * 2.0 - 1.0;
  vec2 sheet = uv * 0.5 + 0.5;
  int what = uLayer == 6 || uLayer == 7 ? uSheet : uLayer;
  if (what == 10) {
    float a = CUP_BACK + sheet.x * 2.0 * PI;
    float at = clamp(sheet.y, 0.0, 1.0) * float(textureSize(uCupPath, 0).x - 1);
    vec4 q = mix(texelFetch(uCupPath, ivec2(int(at), 0), 0), texelFetch(uCupPath, ivec2(min(int(at) + 1, textureSize(uCupPath, 0).x - 1), 0), 0), fract(at));
    vec3 n = normalize(vec3(q.z * cos(a), q.w, q.z * sin(a)));
    outColor = glow(BECHER, 0, vec3(q.x * cos(a), q.y, q.x * sin(a)), n);
    return;
  }
  if (what == 11) {
    vec2 q = uv * 0.56;
    float r = length(q);
    if (r > 0.535) q *= 0.535 / r;
    vec3 p = vec3(q.x, cupSurface(q), q.y);
    outColor = glow(LIKOER, 1, p, normalAt(LIKOER, 1, p));
    return;
  }
  vec3 rd = normalize(uForward + uRight * uv.x * uSpan.x + uUp * uv.y * uSpan.y);
  vec3 ro = uEye;

  if (uLayer == 3 || uLayer == 4) {
    float t; int sub;
    if (uLayer == 3) { if (!marchPlate(ro, rd, t)) t = -1.0; }
    else { int id = march(ro, rd, 0.0006, 260, t, sub); if (id <= 0 || id == PLATE) t = -1.0; }
    outColor = vec4(t, 0.0, 0.0, 1.0);
    return;
  }
  if (uLayer == 9) {
    float t; int sub;
    int id = march(ro, rd, 0.0006, 260, t, sub);
    outColor = id == LIKOER ? vec4(t, arrival(ro + rd * t), 0.0, 1.0) : vec4(-1.0, 0.0, 0.0, 1.0);
    return;
  }
  if (uLayer == 5 || uLayer == 12) {
    // Schatten auf dem Tisch: wie viel Licht fehlt?
    float t = -ro.y / rd.y;
    vec3 p = ro + rd * t;
    if (uLayer == 12) p = vec3(CUP_SHADOW.x + sheet.x * CUP_SHADOW.z, 0.0, CUP_SHADOW.y + sheet.y * CUP_SHADOW.w);
    vec3 n = vec3(0.0, 1.0, 0.0);
    uvec4 keep = seed;
    vec3 lit = direct(p, n);
    vec3 dir = hemi(n);
    vec3 sky = room(dir, false);
    float open = blocked(p + n * 0.003, dir) ? 0.0 : 1.0;
    seed = keep;
    vec3 full = direct(p + vec3(400.0, 0.0, 0.0), n);
    outColor = vec4((lit + sky * open).g, (full + sky).g, 0.0, 1.0);
    return;
  }
  bool aux = uLayer == 6 || uLayer == 7;
  bool likoerOnly = uLayer == 8 || (aux && uLikoer);
  outColor = trace(ro, rd, uLayer == 1 || (aux && uPlateOnly), uLayer == 2 || (aux && !uPlateOnly && !likoerOnly), likoerOnly, false);
}
