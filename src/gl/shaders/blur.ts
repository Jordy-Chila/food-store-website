/** Desenfoque de movimiento en tres pases: máximo por bloque, máximo entre vecinos y reconstrucción. */
export const TILE = 32

export const passVertex = /* glsl */ `
in vec3 position;
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }
`

const decode = /* glsl */ `
vec4 decodeVel(vec4 v) { return v.a > 0.004 ? vec4(v.xyz / v.a, v.a) : vec4(0.0); }
`

export const tileFragment = /* glsl */ `
precision highp float;
precision highp sampler2D;
uniform sampler2D uVelocity;
uniform float uGain;
layout(location = 0) out vec4 outMax;
${decode}
void main() {
  ivec2 origin = ivec2(gl_FragCoord.xy) * ${TILE};
  ivec2 limit = textureSize(uVelocity, 0) - 1;
  vec2 best = vec2(0.0);
  for (int y = 0; y < 8; y++) for (int x = 0; x < 8; x++) {
    vec2 v = decodeVel(texelFetch(uVelocity, min(origin + ivec2(x, y) * 4 + 2, limit), 0)).xy;
    if (dot(v, v) > dot(best, best)) best = v;
  }
  best *= uGain;
  float len = length(best);
  outMax = vec4(len > ${TILE}.0 ? best * ${TILE}.0 / len : best, 0.0, 1.0);
}
`

export const neighborFragment = /* glsl */ `
precision highp float;
precision highp sampler2D;
uniform sampler2D uTiles;
layout(location = 0) out vec4 outMax;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy), limit = textureSize(uTiles, 0) - 1;
  vec2 best = vec2(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 v = texelFetch(uTiles, clamp(at + ivec2(x, y), ivec2(0), limit), 0).xy;
    if (dot(v, v) > dot(best, best)) best = v;
  }
  outMax = vec4(best, 0.0, 1.0);
}
`

export const blurFragment = /* glsl */ `
precision highp float;
precision highp sampler2D;
uniform sampler2D uColor;
uniform sampler2D uVelocity;
uniform sampler2D uNeighbors;
uniform float uGain;
uniform vec2 uSize;
layout(location = 0) out vec4 outColor;
${decode}
const int SAMPLES = 14;

void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  vec4 center = texelFetch(uColor, at, 0);
  vec2 dir = texelFetch(uNeighbors, at / ${TILE}, 0).xy;
  float reach = length(dir);
  if (reach < 1.0) { outColor = center; return; }

  vec4 cv = decodeVel(texelFetch(uVelocity, at, 0));
  float cSpeed = length(cv.xy) * uGain;
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
  vec4 sum = vec4(0.0);
  for (int i = 0; i < SAMPLES; i++) {
    float t = ((float(i) + 0.5 + jitter) / float(SAMPLES)) * 2.0 - 1.0;
    vec2 uv = (gl_FragCoord.xy + dir * t) / uSize;
    float dist = reach * abs(t);
    vec4 color = textureLod(uColor, uv, 0.0);
    vec4 sv = decodeVel(textureLod(uVelocity, uv, 0.0));
    // Lo que se mueve llega hasta aquí, salvo que lo tape algo que está delante.
    float arrives = clamp(length(sv.xy) * uGain - dist + 1.0, 0.0, 1.0);
    arrives *= sv.z >= cv.z - 0.01 ? 1.0 : 1.0 - center.a;
    // Si este píxel se mueve, deja ver lo que tiene detrás.
    float leaves = clamp(cSpeed - dist + 1.0, 0.0, 1.0) * (sv.z <= cv.z + 0.01 ? 1.0 : 0.0);
    sum += mix(center, color, max(arrives, leaves));
  }
  outColor = sum / float(SAMPLES);
}
`
