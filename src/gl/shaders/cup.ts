import { noiseGLSL, projectGLSL } from './common'

/** Caja del vaso en unidades de vaso: base en y = 0, borde en y = 1. Deja sitio para la pajita. */
export const CUP_BOX = { left: -0.6, right: 0.6, bottom: -0.1, top: 1.34 }

export const cupVertex = /* glsl */ `
${projectGLSL}
in vec3 position;
uniform vec3 uPose;      // x, y del centro en píxeles; escala (píxeles por unidad)
uniform vec3 uPrevPose;  // la misma pose en el fotograma anterior
uniform vec2 uLean;      // inclinación actual y anterior
out vec2 vP;
out vec2 vBodyVel;

vec2 place(vec2 p, vec3 pose, float lean) {
  p.y -= 0.5;
  float c = cos(lean), s = sin(lean);
  return pose.xy + mat2(c, s, -s, c) * p * pose.z;
}

void main() {
  vP = position.xy;
  vec2 now = place(position.xy, uPose, uLean.x);
  vBodyVel = now - place(position.xy, uPrevPose, uLean.y);
  gl_Position = toClip(now, 0.0);
}
`

export const cupFragment = /* glsl */ `
precision highp float;
precision highp sampler2D;
${noiseGLSL}
in vec2 vP;
in vec2 vBodyVel;
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outVelocity;

uniform sampler2D uLabelMap;
uniform vec3 uPose;
uniform float uTime;
uniform float uSpin;       // giro acumulado (arrastre + recorrido)
uniform float uSpinVel;    // giro desde el fotograma anterior
uniform float uSlosh;      // inclinación del líquido por inercia
uniform float uFade;
uniform vec4 uLayers;      // hielo, arriba, medio, fondo
uniform vec3 uGlass, uLabel, uLabelInk, uSurface, uLiquidTop, uLiquidMid, uLiquidBottom;

const float PI = 3.14159265;
const float TILT_S = 0.19;
const float TILT_C = 0.98178;
const float R_BASE = 0.250;
const float R_RIM = 0.335;
const float LEVEL = 0.80;
const float FLOOR = 0.055;
const float WAVE_A = 0.05;   // A

// ancho(y): radio del vaso a cada altura.
float ancho(float h) {
  float t = clamp(h, 0.0, 1.0);
  return mix(R_BASE, R_RIM, t) - 0.035 * exp(-t * 34.0);
}

// theta = asin(x / ancho(y)). La altura se corrige porque el vaso se ve un poco desde arriba.
vec2 wall(vec2 p, float side) {
  float h = p.y / TILT_C;
  float theta = 0.0;
  for (int i = 0; i < 4; i++) {
    float w = ancho(h);
    theta = asin(clamp(p.x / w, -1.0, 1.0));
    h = (p.y + side * w * cos(theta) * TILT_S) / TILT_C;
  }
  return vec2(theta, h);
}

// borde = radio + A * (0.42 sin(3a + 2.3t) + 0.24 sin(6a - 3.1t) + noise)
float ola(float a) {
  float noise = perlin(vec3(cos(a) * 1.7, sin(a) * 1.7, uTime * 0.6)) * 0.7;
  return WAVE_A * (0.42 * sin(3.0 * a + 2.3 * uTime) + 0.24 * sin(6.0 * a - 3.1 * uTime) + noise);
}

float levelAt(float a) {
  return LEVEL + ola(a) * R_RIM * 1.5 + uSlosh * cos(a) * 0.09;
}

void over(inout vec4 dst, vec3 color, float alpha) {
  alpha = clamp(alpha, 0.0, 1.0);
  dst = vec4(color * alpha, alpha) + dst * (1.0 - alpha);
}

// Rayo contra un cubo girado. Devuelve cercanía a cámara (mayor = más cerca) y normal.
vec4 hitBox(vec3 ro, vec3 rd, vec3 center, float yaw, float pitch, float size) {
  float cy = cos(yaw), sy = sin(yaw), cx = cos(pitch), sx = sin(pitch);
  mat3 m = mat3(cy, sx * sy, -cx * sy, 0.0, cx, sx, sy, -sx * cy, cx * cy);
  vec3 o = m * (ro - center), d = m * rd;
  vec3 inv = 1.0 / (d + vec3(1e-5));
  vec3 n = inv * o;
  vec3 k = abs(inv) * size;
  vec3 t1 = -n - k, t2 = -n + k;
  float tn = max(max(t1.x, t1.y), t1.z), tf = min(min(t2.x, t2.y), t2.z);
  if (tn > tf) return vec4(-9.0, 0.0, 0.0, 0.0);
  vec3 hit = (o + d * tn) / size;
  // Aristas redondeadas: la normal gira hacia fuera cerca del borde.
  vec3 nor = sign(hit) * pow(abs(hit), vec3(7.0));
  return vec4(-tn, normalize(nor * m));
}

vec4 ice(vec3 ro, vec3 rd) {
  vec4 best = vec4(-9.0, 0.0, 1.0, 0.0);
  for (int i = 0; i < 6; i++) {
    float f = float(i);
    float turn = uSpin * 0.55 + f * 2.35;
    float deep = i < 3 ? 0.0 : 0.13 + 0.09 * (f - 3.0);
    float bob = 0.008 * sin(uTime * 1.3 + f * 2.0);
    float r = 0.135 + 0.03 * sin(f * 5.0);
    vec3 c = vec3(sin(turn) * r, LEVEL - 0.012 + 0.018 * sin(f * 3.0) - deep + bob, cos(turn) * r);
    vec4 h = hitBox(ro, rd, c, turn * 1.3 + f, 0.45 * sin(f * 4.0 + 1.0), 0.078 + 0.01 * sin(f * 7.0));
    if (h.x > best.x) best = h;
  }
  return best;
}

vec3 liquid(float theta, float h, float depthLight) {
  float turn = theta + uSpin;
  vec3 q = vec3(sin(turn) * 1.5, h * 2.6 - uTime * 0.045, cos(turn) * 1.5);
  float warp = perlin(q * 1.4 + vec3(0.0, uTime * 0.05, 0.0));
  float curl = perlin(q * vec3(2.1, 1.1, 2.1) + warp * 1.7);
  float fine = perlin(q * vec3(5.0, 2.0, 5.0) + curl * 2.2);
  float y = clamp((h - FLOOR) / (LEVEL - FLOOR), 0.0, 1.0);
  float total = max(1.0 - uLayers.x, 0.001);
  float b1 = uLayers.w / total;
  float b2 = b1 + uLayers.z / total;
  float drift = curl * 0.30 + fine * 0.09;
  vec3 col = mix(uLiquidBottom, uLiquidMid, smoothstep(b1 - 0.09, b1 + 0.10, y + drift));
  col = mix(col, uLiquidTop, smoothstep(b2 - 0.10, b2 + 0.10, y + drift * 0.95));
  return col * depthLight;
}

// Condensación: gotas en una rejilla pegada al vaso, así que giran con él.
vec3 drops(float turn, float h, float cells, float seed) {
  vec2 g = vec2(turn / (2.0 * PI) * cells, h * cells * 0.17);
  vec2 id = floor(g);
  id.x = mod(id.x, cells);
  vec2 f = fract(g) - 0.5;
  float r0 = hash1(dot(id, vec2(12.9, 78.2)) + seed);
  float r1 = hash1(dot(id, vec2(39.3, 11.1)) + seed);
  float r2 = hash1(dot(id, vec2(73.1, 52.7)) + seed);
  if (r2 < 0.42) return vec3(0.0);
  vec2 d = f - (vec2(r0, r1) - 0.5) * 0.5;
  d.y *= mix(0.72, 1.0, r1);
  float radius = mix(0.07, 0.24, r2 * r0);
  float k = length(d) / radius;
  if (k > 1.0) return vec3(0.0);
  return vec3(d / radius, smoothstep(1.0, 0.82, k));
}

void main() {
  float px = 1.0 / uPose.z;
  vec2 p = vP;
  vec4 col = vec4(0.0);
  float spinWeight = 0.0;

  vec2 front = wall(p, 1.0);
  vec2 back = wall(p, -1.0);
  float hSide = p.y / TILT_C;
  float edge = smoothstep(0.0, px * 1.5, ancho(hSide) - abs(p.x));
  vec3 V = vec3(0.0, TILT_S, TILT_C);
  vec3 ro = vec3(p.x, p.y * TILT_C, -p.y * TILT_S) + V * 2.0;

  // Plano del borde superior: decide qué píxeles miran dentro del vaso.
  float rimZ = (TILT_C - p.y) / TILT_S;
  float rimR = length(vec2(p.x, rimZ)) / R_RIM;
  float rimPx = px * length(vec2(p.x / R_RIM, rimZ / R_RIM / TILT_S)) / max(rimR * R_RIM, 1e-4);
  float insideRim = 1.0 - smoothstep(1.0 - rimPx, 1.0 + rimPx, rimR);
  float floorMask = smoothstep(-px, px, front.y);
  float glassMask = max(insideRim, edge * step(hSide, 1.0) * step(front.y, 1.0) * floorMask);

  // Pajita: gira con el vaso.
  float sa = uSpin * 0.55 + 0.95;
  vec3 A = vec3(-sin(sa) * 0.15, 0.1, -cos(sa) * 0.15);
  vec3 B = vec3(sin(sa) * 0.33, 1.25, cos(sa) * 0.33);
  vec2 a2 = vec2(A.x, A.y * TILT_C - A.z * TILT_S), b2 = vec2(B.x, B.y * TILT_C - B.z * TILT_S);
  vec2 ab = b2 - a2;
  float along = dot(p - a2, ab) / dot(ab, ab);
  float strawR = 0.026;
  float across = (p.x - a2.x) * ab.y - (p.y - a2.y) * ab.x;
  across /= length(ab);
  float strawMask = smoothstep(strawR + px, strawR - px, abs(across)) * step(along, 1.0);

  if (glassMask < 0.001 && strawMask < 0.001) discard;

  // 1. Cristal del fondo.
  if (glassMask > 0.0) {
    float far = pow(1.0 - max(cos(back.x), 0.0), 2.0);
    over(col, uGlass, glassMask * (0.10 + 0.22 * far));
    float glint = smoothstep(0.10, 0.0, abs(back.x - 0.5)) * step(back.y, 1.0);
    over(col, vec3(1.0), glassMask * glint * 0.16);
  }

  // 2. Superficie del líquido, con el borde ondulado. Solo se ve cerca del nivel.
  if (glassMask > 0.0 && p.y > 0.66 && p.y < 0.95) {
  float a = 0.0;
  float y = LEVEL;
  vec2 disc = vec2(0.0);
  for (int i = 0; i < 2; i++) {
    float t = (y - p.y * TILT_C) / TILT_S;
    disc = vec2(p.x, -p.y * TILT_S + t * TILT_C);
    a = atan(disc.y, disc.x);
    y = mix(LEVEL, levelAt(a), clamp(length(disc) / ancho(LEVEL), 0.0, 1.0));
  }
  float radio = length(disc) / ancho(LEVEL);
  float borde = 0.985 + ola(a);
  float surfaceMask = smoothstep(borde + 0.02, borde - 0.02, radio) * glassMask;
  if (surfaceMask > 0.0) {
    float swirlA = a + uSpin * 0.8 + (1.0 - radio) * 2.6 + uTime * 0.08;
    float swirl = perlin(vec3(cos(swirlA) * radio * 2.6, sin(swirlA) * radio * 2.6, uTime * 0.12));
    vec3 s = mix(uSurface, uLiquidTop, smoothstep(-0.12, 0.38, swirl) * 0.8);
    s *= 0.80 + 0.26 * smoothstep(-0.9, 0.9, -disc.y / R_RIM - disc.x / R_RIM * 0.4);
    s *= 1.0 - 0.26 * smoothstep(0.80, 1.0, radio);
    s += 0.18 * smoothstep(0.03, 0.0, abs(radio - borde + 0.045));
    over(col, s, surfaceMask);
  }
  }

  // 3. Hielo que asoma.
  vec4 cube = p.y > 0.34 && glassMask > 0.0 ? ice(ro, -V) : vec4(-9.0, 0.0, 1.0, 0.0);
  vec3 L = normalize(vec3(-0.5, 0.8, 0.45));
  if (cube.x > -9.0 && glassMask > 0.0) {
    vec3 at = ro - V * (-cube.x);
    float above = smoothstep(-0.004, 0.006, at.y - levelAt(atan(at.z, at.x)));
    float lit = 0.5 + 0.5 * dot(cube.yzw, L);
    vec3 c = mix(uSurface * 0.9, vec3(1.0), 0.32 + 0.62 * lit);
    c += pow(max(dot(reflect(-L, cube.yzw), V), 0.0), 26.0) * 0.6;
    over(col, c, above * glassMask * 0.86);
  }

  // 4. Pajita por encima del líquido.
  float strawY = mix(A.y, B.y, along);
  float strawOut = strawMask * smoothstep(LEVEL - 0.01, LEVEL + 0.01, strawY);
  if (strawOut > 0.0) {
    float st = asin(clamp(across / strawR, -1.0, 1.0));
    float stripe = smoothstep(0.42, 0.58, abs(fract(along * 9.0 + st * 0.16) * 2.0 - 1.0));
    vec3 c = mix(uLabel, uLabelInk, stripe);
    c *= 0.62 + 0.46 * cos(st + 0.55);
    c += smoothstep(0.22, 0.0, abs(st + 0.62)) * 0.28;
    over(col, c, strawOut);
  }

  // 5. Cuerpo: líquido, etiqueta y cristal delantero.
  float body = edge * floorMask * step(front.y, 1.0 + px);
  if (body > 0.0) {
    float theta = front.x, h = front.y;
    float turn = theta + uSpin;
    float c0 = max(cos(theta), 0.0);
    float light = 0.60 + 0.46 * pow(c0, 0.55) - 0.10 * sin(theta);
    light *= 0.90 + 0.14 * h;

    // Etiqueta: u = theta + giro. Una imagen cada media vuelta.
    float lv = (h - 0.150) / 0.475;
    vec3 ink = texture(uLabelMap, vec2(turn / PI + 0.5, lv)).rgb;
    float label = ink.b * step(0.0, lv) * step(lv, 1.0);

    float aFront = atan(cos(theta), sin(theta));
    float top = h > 0.68 ? levelAt(aFront) : LEVEL;
    float fill = body * smoothstep(top + px * 1.5, top - px * 1.5, h) * smoothstep(FLOOR - px, FLOOR + px, h);
    // Bajo la etiqueta opaca no hace falta calcular el líquido.
    fill *= step(label, 0.999);
    if (fill > 0.0) {
      vec3 c = liquid(theta, h, light);
      float iceDepth = dot(vec3(ancho(h) * sin(theta), h, ancho(h) * cos(theta)) - ro, V) + cube.x;
      if (cube.x > -9.0) {
        float seen = exp(-max(-iceDepth, 0.0) * 15.0) * 0.62;
        c = mix(c, mix(c, vec3(1.0), 0.42) * (0.82 + 0.28 * dot(cube.yzw, L)), seen);
      }
      c += uSurface * 0.30 * smoothstep(0.022, 0.0, top - h);
      over(col, c, fill);
      spinWeight = fill * 0.7;
    }

    if (label > 0.0) {
      vec3 c = mix(uLabel, uLabelInk, smoothstep(0.25, 0.75, ink.r));
      c = mix(c, mix(uLabel, uLabelInk, 0.62), smoothstep(0.25, 0.75, ink.g));
      c *= 0.50 + 0.54 * pow(c0, 0.6) - 0.09 * sin(theta);
      over(col, c, label * body);
      spinWeight = max(spinWeight, label);
    }

    // Gotas de condensación, fuera de la etiqueta.
    float dry = 1.0 - label;
    vec3 d1 = drops(turn, h, 64.0, 1.0);
    vec3 d2 = drops(turn, h, 120.0, 7.0);
    vec3 dr = d1.z > 0.0 ? d1 : d2;
    float wet = dr.z * dry * body * smoothstep(0.98, 0.90, h) * smoothstep(0.02, 0.07, h) * smoothstep(0.12, 0.4, c0);
    if (wet > 0.0) {
      float shade = dr.y * 0.55 - dr.x * 0.25;
      over(col, vec3(0.0), wet * clamp(shade, 0.0, 1.0) * 0.30);
      over(col, vec3(1.0), wet * clamp(-shade, 0.0, 1.0) * 0.34);
      over(col, vec3(1.0), wet * smoothstep(0.34, 0.12, length(dr.xy - vec2(-0.32, 0.38))) * 0.85);
    }

    // Base gruesa de cristal.
    float base = body * smoothstep(FLOOR + 0.004, FLOOR - 0.004, h);
    over(col, mix(uLiquidBottom, uGlass, 0.45 + 0.35 * sin(h * 190.0)) * (0.65 + 0.4 * c0), base * 0.80);

    // Reflejos: fijos respecto a la luz, no giran con el vaso.
    float fres = pow(1.0 - c0, 3.0);
    over(col, uGlass, body * fres * 0.42);
    float span = smoothstep(0.03, 0.10, h) * smoothstep(0.99, 0.93, h);
    float strip = smoothstep(0.115, 0.075, abs(theta + 0.80)) * span;
    float thin = smoothstep(0.030, 0.012, abs(theta + 0.56)) * span * smoothstep(0.35, 0.6, h);
    float right = smoothstep(0.060, 0.030, abs(theta - 1.02)) * span;
    over(col, vec3(1.0), body * (strip * 0.40 + thin * 0.30 + right * 0.24));
  }

  // 6. Aro del borde.
  float ring = smoothstep(0.030 + rimPx, 0.030 - rimPx * 0.5, abs(rimR - 0.985));
  if (ring > 0.0) {
    float ra = atan(rimZ, p.x);
    float shine = 0.30 + 0.55 * pow(0.5 + 0.5 * cos(ra - 2.4), 5.0) + 0.35 * pow(0.5 + 0.5 * cos(ra + 0.9), 9.0);
    over(col, mix(uGlass, vec3(1.0), 0.65), ring * shine);
  }

  float w = ancho(clamp(front.y, 0.0, 1.0));
  vec2 vel = vBodyVel + vec2(-uSpinVel * cos(front.x) * w * uPose.z, 0.0) * spinWeight;
  outColor = col * uFade;
  outVelocity = vec4(vel, 0.5, 1.0) * col.a * uFade;
}
`
