import { BlendFunction, Effect, EffectAttribute } from "postprocessing";
import * as THREE from "three";

/**
 * The colourist's desk, last pass before the screen. Cool shadows against warm lights, a
 * shoulder on the whites, a vignette shaped like a lens, grain that lives in the mid-tones,
 * fringes at the edge of the frame; plus the two lamps that change the whole look (UV and
 * X-ray) and the ripple of an explosion.
 */
const FRAGMENT = /* glsl */ `
uniform float clock; uniform float grain; uniform float fringe; uniform float uvLamp; uniform float xray; uniform float danger; uniform vec3 blast;
float rnd(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 look(vec2 p){ return pow(clamp(texture2D(inputBuffer, p).rgb, 0.0, 1.0), vec3(0.4545)); }
void mainImage(const in vec4 inputColor, const in vec2 uvIn, out vec4 outputColor){
  vec2 uv = uvIn;
  // Shock front: a ring that pushes the picture outwards as it passes.
  if (blast.z > 0.0) { vec2 d = (uv - blast.xy) * vec2(aspect, 1.0); float r = length(d); float front = blast.z * 1.5;
    float w = exp(-pow((r - front) * 9.0, 2.0)) * max(0.0, 1.0 - blast.z); uv -= normalize(d + 1e-5) * w * 0.055 / vec2(aspect, 1.0); }
  vec2 c = uv - 0.5; float r2 = dot(c, c);
  // Graded in display values, the way an eye judges them.
  vec3 col = look(uv);
  if (fringe > 0.0) { vec2 o = c * r2 * fringe; col.r = look(uv + o).r; col.b = look(uv - o).b; }
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  vec3 cool = vec3(0.90, 0.99, 1.10), warm = vec3(1.045, 1.0, 0.94);
  col *= mix(cool, warm, smoothstep(0.02, 0.55, l));
  col = clamp(mix(vec3(l), col, 1.04), 0.0, 1.0);
  col = mix(col, col * col * (3.0 - 2.0 * col), 0.12);
  // Highlights let go of their colour, as film does, instead of clipping one channel at a time.
  col = mix(col, vec3(max(col.r, max(col.g, col.b))), smoothstep(0.8, 1.0, l) * 0.6);
  float violet = dot(col, vec3(0.3, 0.3, 0.4)); col = mix(col, col * vec3(0.9, 0.84, 1.2) + vec3(0.012, 0.0, 0.035) * (1.0 - violet), uvLamp);
  col = mix(col, vec3(l) * vec3(0.55, 0.95, 1.15) + vec3(0.0, 0.012, 0.022), xray * 0.72);
  float v = smoothstep(0.98, 0.28, length(c * vec2(1.0, 0.86)) * 1.32); col *= mix(0.42, 1.0, v);
  col += vec3(0.16, 0.012, 0.0) * danger * (1.0 - v);
  float n = rnd(uv * resolution + fract(clock * 7.13) * 977.0) - 0.5; col += n * grain * (0.35 + 0.65 * smoothstep(0.0, 0.25, l) * smoothstep(1.0, 0.45, l));
  outputColor = vec4(pow(clamp(col, 0.0, 1.0), vec3(2.2)), inputColor.a);
}`;

export class GradeEffect extends Effect {
  constructor({ grain = 0.05, fringe = 0.018 } = {}) {
    super("GradeEffect", FRAGMENT, {
      blendFunction: BlendFunction.SRC,
      attributes: EffectAttribute.CONVOLUTION,
      uniforms: new Map<string, THREE.Uniform>([
        ["clock", new THREE.Uniform(0)],
        ["grain", new THREE.Uniform(grain)],
        ["fringe", new THREE.Uniform(fringe)],
        ["uvLamp", new THREE.Uniform(0)],
        ["xray", new THREE.Uniform(0)],
        ["danger", new THREE.Uniform(0)],
        ["blast", new THREE.Uniform(new THREE.Vector3(0.5, 0.5, 0))],
      ]),
    });
  }
  set(name: string, value: number) {
    this.uniforms.get(name)!.value = value;
  }
}
