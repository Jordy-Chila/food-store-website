import { noiseGLSL, projectGLSL } from './common'

export const fruitVertex = /* glsl */ `
precision highp float;
precision highp sampler2D;
${projectGLSL}
in vec3 position;   // dirección sobre la esfera
in float aId;
in vec4 aSlot;      // x, y (fracción de pantalla), profundidad z, tamaño
in vec4 aSeed;      // aleatorios, y en w si es de la bebida que sale (0) o de la que entra (1)
uniform sampler2D uShapes;
uniform vec2 uTravel;      // recorrido actual y anterior (0 a 5)
uniform vec2 uClock;       // tiempo actual y anterior
uniform vec2 uPointer;
uniform float uBase;       // tamaño de referencia en píxeles
uniform float uSpread;
uniform float uLift;
out vec3 vDir;
out vec3 vObj;
out vec3 vNormal;
out vec2 vVel;
out float vDepth;
flat out int vVariant;

mat3 turn(vec3 r) {
  vec3 s = sin(r), c = cos(r);
  return mat3(c.y * c.z, c.y * s.z, -s.y,
              s.x * s.y * c.z - c.x * s.z, s.x * s.y * s.z + c.x * c.z, s.x * c.y,
              c.x * s.y * c.z + s.x * s.z, c.x * s.y * s.z - s.x * c.z, c.x * c.y);
}

float hash(float n) { return fract(sin(n * 91.345) * 47453.5453); }

// x = (0.62 + 0.42 z) * ancho * (1 - q). El signo dice si la fruta entra o sale.
vec2 centerAt(float drink, float travel, float time) {
  float z = aSlot.z;
  float flip = mod(drink, 2.0) < 0.5 ? 1.0 : -1.0;
  vec2 home = aSlot.xy + (vec2(hash(drink + aSeed.x * 7.0), hash(drink * 1.7 + aSeed.y * 9.0)) - 0.5) * vec2(0.05, 0.07);
  home.x *= flip * uSpread;
  float falta = drink - travel;
  float q = 1.0 - min(abs(falta), 1.0);
  float x = (0.62 + 0.42 * z) * uView.x * (1.0 - q) * sign(falta);
  vec2 bob = vec2(sin(time * 0.5 + aSeed.x * 6.3), sin(time * 0.8 + aSeed.y * 6.3)) * uBase * vec2(0.008, 0.016);
  return home * uView + vec2(x, uLift) + bob + uPointer * uBase * 0.05 * (0.3 + z);
}

void main() {
  float from = min(floor(uTravel.x), 4.0);
  float blend = uTravel.x - from;
  float drink = from + aSeed.w;
  vec2 now = centerAt(drink, uTravel.x, uClock.x);
  vec2 before = centerAt(drink, uTravel.y, uClock.y);

  vVariant = int(aSeed.z > 0.5);
  int id = int(aId + 0.5);
  int a = (int(from) * 2 + vVariant) * 2, b = a + 4;
  vec3 p = mix(texelFetch(uShapes, ivec2(id, a), 0).xyz, texelFetch(uShapes, ivec2(id, b), 0).xyz, blend);
  vec3 n = normalize(mix(texelFetch(uShapes, ivec2(id, a + 1), 0).xyz, texelFetch(uShapes, ivec2(id, b + 1), 0).xyz, blend) + 1e-5);

  float gone = clamp(abs(drink - uTravel.x), 0.0, 1.0);
  float size = aSlot.w * uBase * (1.0 - smoothstep(0.72, 1.0, gone));
  float roll = (drink - uTravel.x) * 2.4;
  mat3 r = turn(vec3(0.35 + 0.9 * (aSeed.x - 0.5) + 0.22 * sin(uClock.x * 0.45 + aSeed.y * 9.0),
                     (aSeed.y - 0.5) * 1.5 + 0.3 * sin(uClock.x * 0.35 + aSeed.x * 9.0),
                     (hash(drink + aSeed.x) - 0.5) * 2.0 - roll));
  vec3 q = r * p;
  vDir = position;
  vObj = p;
  vNormal = r * n;
  vDepth = aSlot.z;
  vVel = now - before;
  gl_Position = toClip(now + q.xy * size, 0.8 - aSlot.z * 1.4 - q.z * 0.03);
}
`

export const fruitFragment = /* glsl */ `
precision highp float;
${noiseGLSL}
in vec3 vDir;
in vec3 vObj;
in vec3 vNormal;
in vec2 vVel;
in float vDepth;
flat in int vVariant;
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outVelocity;
uniform vec2 uTravel;
uniform vec3 uBg, uGlow;

const float PI = 3.14159265;

// Positivo dentro de las hojitas verdes.
float calyx(vec3 d) {
  float phi = atan(d.x, d.z + 1e-4);
  return 0.39 + 0.5 * pow(abs(cos(phi * 3.0)), 1.6) - acos(clamp(d.y, -1.0, 1.0));
}

vec4 strawberrySkin(vec3 d, vec3 p) {
  float phi = atan(d.x, d.z + 1e-4), v = acos(clamp(d.y, -1.0, 1.0));
  float leaf = calyx(d);
  if (leaf > 0.0) return vec4(mix(vec3(0.25, 0.52, 0.12), vec3(0.55, 0.78, 0.26), v / (v + leaf)), 0.25);
  vec3 c = mix(vec3(0.96, 0.17, 0.20), vec3(0.76, 0.03, 0.12), smoothstep(-0.2, 1.0, -d.y));
  c = mix(c, vec3(1.0, 0.55, 0.42), smoothstep(1.15, 0.5, v) * 0.5);
  float row = v * 5.2, r = floor(row);
  float cols = max(floor(15.0 * sin((r + 0.5) / 5.2)), 4.0);
  vec2 g = vec2(fract(phi / (2.0 * PI) * cols + 0.5 * mod(r, 2.0)) - 0.5, fract(row) - 0.5);
  float seed = length(g * vec2(1.7, 1.0) * vec2(sin(v) * 1.1, 1.0));
  c *= 1.0 - 0.38 * smoothstep(0.34, 0.16, seed);
  return vec4(mix(c, vec3(0.99, 0.83, 0.42), smoothstep(0.15, 0.11, seed)), 0.65);
}

// Color de cada forma; w = brillo.
vec4 skin(int kind, vec3 d, vec3 p) {
  if (kind < 2) {
    float x = kind == 0 ? abs(p.x + p.y * 0.05) : abs(d.x) * 0.36;
    float vein = smoothstep(0.86, 1.0, sin((p.y - x * 1.2) * 34.0));
    vec3 c = mix(vec3(0.18, 0.44, 0.13), vec3(0.50, 0.74, 0.24), 0.5 + 0.5 * p.y);
    c = mix(c, vec3(0.72, 0.88, 0.45), max(vein * 0.4, smoothstep(0.035, 0.012, x) * 0.8));
    return vec4(c, 0.4);
  }
  if (kind < 4) {
    float n = perlin(p * 2.6);
    vec3 c = mix(vec3(0.70, 0.31, 0.04), vec3(0.97, 0.66, 0.24), clamp(0.55 + 0.5 * p.y + n * 0.5, 0.0, 1.0));
    return vec4(c, 0.95);
  }
  if (kind == 4) return strawberrySkin(d, p);
  if (kind == 5) {
    if (p.z > -0.036 || calyx(d) > 0.0) return strawberrySkin(d, p);
    vec2 q = vec2(p.x, p.y + 0.12) / vec2(0.78, 0.94);
    float r = length(q);
    float ray = 0.5 + 0.5 * sin(atan(q.x, q.y) * 22.0);
    vec3 c = mix(vec3(1.0, 0.88, 0.84), vec3(0.98, 0.36, 0.36), smoothstep(0.12, 0.72, r + ray * 0.08));
    return vec4(mix(c, vec3(0.82, 0.05, 0.13), smoothstep(0.80, 0.93, r)), 0.5);
  }
  if (kind == 6) {
    float n = perlin(p * 2.0);
    vec3 c = mix(vec3(1.0, 0.76, 0.12), vec3(0.93, 0.27, 0.08), smoothstep(-0.25, 0.95, d.x * 0.75 + d.y * 0.45 + n * 0.7));
    c = mix(c, vec3(0.55, 0.66, 0.16), smoothstep(0.55, 1.1, -d.y - d.x * 0.3 + n * 0.3) * 0.7);
    c = mix(c, vec3(1.0, 0.92, 0.6), smoothstep(0.42, 0.5, perlin(p * 15.0)) * 0.6);
    return vec4(c, 0.5);
  }
  if (kind == 7) {
    if (p.z < 0.094) return vec4(mix(vec3(0.30, 0.07, 0.22), vec3(0.48, 0.14, 0.34), 0.5 + perlin(p * 7.0)), 0.45);
    float r = length(p.xy) / 0.81;
    vec3 c = vec3(0.98, 0.62, 0.08) + 0.12 * perlin(p * 9.0);
    float ang = atan(p.y, p.x) / (2.0 * PI);
    for (int i = 0; i < 2; i++) {
      float count = i == 0 ? 11.0 : 5.0, ring = i == 0 ? 0.56 : 0.25;
      float cell = fract(ang * count + float(i) * 0.3) - 0.5;
      float s = length(vec2(cell * 2.0 * PI * ring / count * 1.55, r - ring));
      c = mix(c, vec3(1.0, 0.78, 0.22), smoothstep(0.17, 0.10, s) * 0.8);
      c = mix(c, vec3(0.09, 0.05, 0.05), smoothstep(0.085, 0.065, s));
    }
    c = mix(c, vec3(0.99, 0.92, 0.80), smoothstep(0.76, 0.80, r));
    return vec4(mix(c, vec3(0.42, 0.10, 0.30), smoothstep(0.92, 0.95, r)), r < 0.78 ? 0.95 : 0.3);
  }
  if (kind == 8) {
    float n = perlin(p * 3.2) + 0.5 * perlin(p * 8.0);
    vec3 c = mix(vec3(0.13, 0.16, 0.45), vec3(0.42, 0.51, 0.88), smoothstep(-0.35, 0.6, n + d.y * 0.25));
    return vec4(c * mix(0.35, 1.0, smoothstep(0.28, 0.46, acos(clamp(d.y, -1.0, 1.0)))), 0.35);
  }
  if (kind == 9) {
    if (p.y < -0.58) return vec4(0.42, 0.60, 0.32, 0.1);
    float r = length(vec2(p.x - 0.08 * d.y * d.y, p.z));
    return vec4(mix(vec3(0.32, 0.20, 0.66), vec3(0.79, 0.68, 1.0), smoothstep(0.10, 0.30, r)), 0.15);
  }
  if (kind == 10) {
    float line = perlin(vec3(p.x * 11.0, p.y * 1.6, p.z * 11.0));
    return vec4(mix(vec3(0.30, 0.12, 0.06), vec3(0.62, 0.32, 0.17), 0.5 + line * 1.1), 0.45);
  }
  float inner = smoothstep(0.50, 0.54, max(abs(p.x), abs(p.y)));
  return vec4(mix(vec3(0.40, 0.19, 0.10), vec3(0.29, 0.13, 0.07), inner), 0.8);
}

void main() {
  int from = int(min(floor(uTravel.x), 4.0));
  float blend = uTravel.x - float(from);
  vec3 d = normalize(vDir);
  vec4 s = skin(from * 2 + vVariant, d, vObj);
  if (blend > 0.001) s = mix(s, skin(from * 2 + 2 + vVariant, d, vObj), blend);

  vec3 N = normalize(vNormal);
  if (N.z < 0.0) N.z *= -0.4;
  vec3 L = normalize(vec3(-0.5, 0.78, 0.5));
  float lit = clamp(dot(N, L) * 0.62 + 0.42, 0.0, 1.0);
  float spec = pow(max(dot(N, normalize(L + vec3(0.0, 0.0, 1.0))), 0.0), mix(12.0, 70.0, s.w)) * s.w;
  float rim = pow(1.0 - clamp(N.z, 0.0, 1.0), 2.6);
  vec3 color = s.rgb * (0.26 + 0.98 * lit) + spec * 0.75;
  color += uGlow * rim * 0.55 * (0.4 + 0.6 * max(-N.x + N.y * 0.2, 0.0));
  // Aire: lo lejano se funde con el fondo.
  color = mix(color, uBg * 1.25, (1.0 - vDepth) * 0.34);
  outColor = vec4(color, 1.0);
  outVelocity = vec4(vVel, vDepth, 1.0);
}
`
