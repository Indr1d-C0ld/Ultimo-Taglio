import * as THREE from "three";

/**
 * Surfaces of the set, computed on the graphics card when the scene opens instead of being
 * downloaded: one pass for colour, one for relief and roughness. The same height field feeds
 * both, so a groove that looks dark is also a groove to the light.
 */
export interface Surface {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
}

const NOISE = /* glsl */ `
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), u.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 6; i++){ s += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
`;

/** Each surface answers with colour in rgb and height in a; `rough` is asked apart. `p` is in bench units. */
const KINDS = {
  /** An old workbench: planks along X, open grain, scratches, a couple of cup rings. */
  wood: /* glsl */ `
vec4 surface(vec2 p, out float rough){
  float row = p.y * 2.35; float plank = floor(row); float edge = abs(fract(row) - 0.5) * 2.0;
  float seed = hash(vec2(plank, 7.0));
  vec2 g = vec2(p.x * 0.9 + seed * 19.0, p.y * 9.0 + seed * 40.0);
  float warp = fbm(g * vec2(0.8, 0.35)) * 2.2;
  float rings = sin((g.y * 1.7 + warp * 3.4) * 3.0) * 0.5 + 0.5;
  float pores = smoothstep(0.52, 0.9, fbm(vec2(p.x * 6.0 + seed * 9.0, p.y * 190.0)));
  float tone = mix(0.32, 1.0, fbm(g * vec2(0.6, 1.4) + 3.0)) * mix(0.82, 1.12, seed);
  vec3 c = mix(vec3(0.052, 0.026, 0.014), vec3(0.235, 0.118, 0.056), tone * (0.45 + 0.55 * rings));
  c *= 1.0 - pores * 0.5;
  float gap = smoothstep(0.965, 0.995, edge);
  float h = 0.55 + rings * 0.05 - pores * 0.12 - gap * 0.9 - smoothstep(0.9, 1.0, edge) * 0.12;
  float cut = 0.0;
  for (int i = 0; i < 9; i++){ float a = hash(vec2(float(i), 3.0)) * 3.14; vec2 o = (vec2(hash(vec2(float(i), 1.0)), hash(vec2(float(i), 2.0))) - 0.5) * vec2(4.2, 2.4);
    vec2 q = p - o; float along = dot(q, vec2(cos(a), sin(a))); float off = dot(q, vec2(-sin(a), cos(a))) + noise(q * 5.0) * 0.008;
    cut = max(cut, smoothstep(0.0035, 0.0, abs(off)) * step(abs(along), 0.12 + 0.35 * hash(vec2(float(i), 4.0)))); }
  h -= cut * 0.35; c = mix(c, c * 1.9 + 0.012, cut * 0.55);
  float ring = 0.0; ring = max(ring, smoothstep(0.012, 0.0, abs(length(p - vec2(1.62, 0.72)) - 0.135))); ring = max(ring, 0.7 * smoothstep(0.01, 0.0, abs(length(p - vec2(-1.5, -0.86)) - 0.12)));
  ring *= 0.5 + 0.5 * noise(p * 30.0); c *= 1.0 - ring * 0.55;
  float worn = smoothstep(0.45, 0.85, fbm(p * 1.3 + 5.0));
  c *= 1.0 - gap * 0.85; rough = clamp(0.56 - worn * 0.2 + pores * 0.25 + cut * 0.2 + gap * 0.3 - ring * 0.12, 0.2, 1.0);
  return vec4(c, h);
}`,
  /** Studio floor: poured concrete, cracks, damp patches that catch the lamps. */
  concrete: /* glsl */ `
vec4 surface(vec2 p, out float rough){
  float a = fbm(p * 1.1), b = fbm(p * 7.0 + 9.0), d = fbm(p * 34.0);
  vec3 c = mix(vec3(0.045, 0.047, 0.052), vec3(0.12, 0.118, 0.115), a * 0.8 + b * 0.35);
  float crack = smoothstep(0.012, 0.0, abs(fbm(p * 1.6 + 4.0) - 0.5)) * smoothstep(0.45, 0.6, a);
  c *= 1.0 - crack * 0.7; float damp = smoothstep(0.52, 0.66, fbm(p * 0.55 + 30.0));
  c *= 1.0 - damp * 0.45; rough = clamp(mix(0.82, 0.16, damp) + d * 0.1, 0.08, 1.0);
  return vec4(c, 0.5 + d * 0.12 * (1.0 - damp) + b * 0.1 - crack * 0.6);
}`,
  /** The mat under the prop: black hide, fine pebble, scuffed where hands have worked. */
  hide: /* glsl */ `
vec4 surface(vec2 p, out float rough){
  vec2 q = p * 58.0; vec2 i = floor(q); float d = 9.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){ vec2 o = vec2(float(x), float(y)); d = min(d, length(fract(q) - o - vec2(hash(i + o), hash(i + o + 7.0)) )); }
  float cell = smoothstep(0.05, 0.75, d); float scuff = smoothstep(0.5, 0.8, fbm(p * 3.2 + 2.0));
  vec3 c = mix(vec3(0.016, 0.015, 0.015), vec3(0.04, 0.036, 0.033), (1.0 - cell) * 0.6 + scuff * 0.6);
  rough = clamp(0.62 + cell * 0.2 - scuff * 0.12, 0.2, 1.0);
  return vec4(c, 0.5 + (1.0 - cell) * 0.3);
}`,
} as const;
export type SurfaceKind = keyof typeof KINDS;

const VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const TARGETS = new WeakMap<THREE.Texture, THREE.WebGLRenderTarget>();
/** A baked texture belongs to the target it was drawn in: that is what has to go. */
export function release(baked: Surface | THREE.Texture) {
  for (const tex of baked instanceof THREE.Texture ? [baked] : [baked.map, baked.normalMap, baked.roughnessMap]) TARGETS.get(tex)?.dispose();
}

/** `span` is the size, in bench units, of the area one copy of the texture covers. */
export function makeSurface(gl: THREE.WebGLRenderer, kind: SurfaceKind, size: number, span: [number, number], relief = 1): Surface {
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  const scene = new THREE.Scene();
  scene.add(quad);
  const camera = new THREE.Camera();
  const width = size;
  const height = Math.max(64, Math.round((size * span[1]) / span[0] / 2) * 2);
  const pass = (out: string, type: THREE.TextureDataType) => {
    const target = new THREE.WebGLRenderTarget(width, height, { type, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: `varying vec2 vUv; uniform vec2 span; uniform vec2 texel; uniform float relief; ${NOISE} ${KINDS[kind]}
        void main(){ vec2 p = (vUv - 0.5) * span; float r; vec4 s = surface(p, r); ${out} }`,
      uniforms: { span: { value: new THREE.Vector2(...span) }, texel: { value: new THREE.Vector2(span[0] / width, span[1] / height) }, relief: { value: relief } },
      toneMapped: false,
      depthTest: false,
    });
    quad.material = material;
    const before = gl.getRenderTarget();
    gl.setRenderTarget(target);
    gl.render(scene, camera);
    gl.setRenderTarget(before);
    material.dispose();
    const tex = target.texture;
    TARGETS.set(tex, target);
    tex.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
    tex.wrapS = tex.wrapT = THREE.MirroredRepeatWrapping;
    return tex;
  };
  // Half floats for colour: the set is dark, and eight linear bits would band.
  const map = pass("gl_FragColor = vec4(s.rgb, 1.0);", THREE.HalfFloatType);
  const normalMap = pass(
    `float q; float hx = surface(p + vec2(texel.x, 0.0), q).a, hy = surface(p + vec2(0.0, texel.y), q).a;
     vec3 n = normalize(vec3((s.a - hx) * relief * 3.0, (s.a - hy) * relief * 3.0, 1.0)); gl_FragColor = vec4(n * 0.5 + 0.5, 1.0);`,
    THREE.UnsignedByteType,
  );
  const roughnessMap = pass("gl_FragColor = vec4(1.0, r, 0.0, 1.0);", THREE.UnsignedByteType);
  quad.geometry.dispose();
  return { map, normalMap, roughnessMap };
}

/**
 * The studio wall, lighting included: it is far, out of focus and never touched, so its lamps
 * are painted into it once and cost nothing per frame.
 */
export function makeWall(gl: THREE.WebGLRenderer, size: number): THREE.Texture {
  const target = new THREE.WebGLRenderTarget(size * 4, size, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const material = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: `varying vec2 vUv; ${NOISE}
      float pool(vec2 p, vec2 c, vec2 r){ vec2 d = (p - c) / r; return exp(-dot(d, d)); }
      void main(){
        vec2 p = vUv * vec2(44.0, 7.0);
        vec2 b = p * vec2(3.6, 10.5); b.x += step(1.0, mod(b.y, 2.0)) * 0.5; vec2 f = fract(b), id = floor(b);
        float joint = max(smoothstep(0.95, 1.0, abs(f.x - 0.5) * 2.0), smoothstep(0.86, 0.98, abs(f.y - 0.5) * 2.0));
        float tone = 0.65 + 0.5 * hash(id) + 0.3 * (fbm(p * 5.0) - 0.5);
        vec3 brick = vec3(0.30, 0.27, 0.26) * tone * (1.0 - joint * 0.55) * mix(0.55, 1.0, fbm(p * 0.7));
        // Lamps aimed at the wall: cold washes from the floor, tungsten pools from above.
        vec3 light = vec3(0.012, 0.016, 0.024);
        for (int i = 0; i < 8; i++){ float x = (float(i) + 0.5) * 5.5; float s = hash(vec2(float(i), 2.0));
          light += vec3(0.05, 0.13, 0.17) * pool(p, vec2(x, 0.2), vec2(1.9, 2.6)) * (0.5 + s);
          light += vec3(0.62, 0.30, 0.10) * pool(p, vec2(x + 2.4, 5.6), vec2(1.2, 2.4)) * step(0.35, s) * 0.55; }
        light *= smoothstep(-0.4, 0.8, p.y);
        gl_FragColor = vec4(brick * light * 1.15, 1.0);
      }`,
    toneMapped: false,
    depthTest: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  const scene = new THREE.Scene();
  scene.add(quad);
  const before = gl.getRenderTarget();
  gl.setRenderTarget(target);
  gl.render(scene, new THREE.Camera());
  gl.setRenderTarget(before);
  material.dispose();
  quad.geometry.dispose();
  TARGETS.set(target.texture, target);
  target.texture.wrapS = THREE.RepeatWrapping;
  target.texture.anisotropy = 4;
  return target.texture;
}
