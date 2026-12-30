import { projectGLSL } from './common'

export const splashVertex = /* glsl */ `
${projectGLSL}
in vec3 position;
uniform vec4 uPose;      // centro, escala, giro
uniform vec4 uPrevPose;
out vec2 vUv;
out vec2 vVel;
vec2 place(vec4 pose) {
  float c = cos(pose.w), s = sin(pose.w);
  return pose.xy + mat2(c, s, -s, c) * position.xy * pose.z;
}
void main() {
  vUv = position.xy * 0.5 + 0.5;
  vec2 now = place(uPose);
  vVel = now - place(uPrevPose);
  gl_Position = toClip(now, 0.0);
}
`

/** Una sola textura en grises: el brillo de cada píxel elige entre los tres tonos del sabor actual. */
export const splashFragment = /* glsl */ `
precision highp float;
precision highp sampler2D;
in vec2 vUv;
in vec2 vVel;
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outVelocity;
uniform sampler2D uMap;
uniform float uTime;
uniform float uReach;   // hasta dónde llegan los brazos
uniform vec3 uDark, uMid, uLight;

void main() {
  vec2 c = vUv - 0.5;
  float r = length(c) * 2.0;
  float a = atan(c.y, c.x);
  // Los brazos se estiran desde el centro sin tocar la textura.
  float pull = mix(1.75, 1.0, uReach);
  vec2 uv = 0.5 + c * mix(1.0, pull, smoothstep(0.25, 0.9, r));
  uv += 0.006 * vec2(sin(a * 4.0 + uTime * 1.1), cos(a * 3.0 - uTime * 0.9)) * r;
  vec4 tex = texture(uMap, uv);
  float inside = step(max(abs(uv.x - 0.5), abs(uv.y - 0.5)), 0.5);
  float alpha = tex.a * inside;
  if (alpha < 0.004) discard;
  float brillo = tex.r;
  vec3 color = mix(uDark, uMid, smoothstep(0.24, 0.45, brillo));
  color = mix(color, uLight, smoothstep(0.52, 0.76, brillo));
  color += smoothstep(0.90, 1.0, brillo) * 0.25;
  outColor = vec4(color * alpha, alpha);
  outVelocity = vec4(vVel, 0.0, 1.0) * alpha;
}
`
