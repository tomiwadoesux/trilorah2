/*
 * The glass block shader. One quad, tangent space, +Z toward the viewer.
 *
 * Follows the article's stages:
 *   relief normal (bump-offset, softened by a mip bias, plain at the edges)
 *   -> bend the view vector with it
 *   -> trace a hollow box per block (the "walls" cubemap)
 *   -> trace a big room behind the whole wall (the "environment" cubemap),
 *      with a second, softer refraction through the block's back face
 *   -> walls lit by a blurred copy of the scene
 *   -> compose by which face the ray hit, add grout, tint, one highlight.
 */

export const VERT = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  // One triangle that covers the clip square.
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

export const FRAG = `#version 300 es
precision highp float;
precision highp sampler2DArray;

in vec2 vUv;
out vec4 outColor;

uniform sampler2DArray uRelief;
uniform sampler2D uEnv;
uniform vec2 uCells;
uniform vec2 uTilt;
uniform float uPersp;
uniform float uDistortion;
uniform float uParallax;
uniform float uNormalBlur;
uniform float uBlockDepth;
uniform float uRoomDepth;
uniform float uBackDistortion;
uniform float uGrout;
uniform float uBorder;
uniform float uPlainShare;
uniform float uSeed;
uniform vec3 uWallTint;
uniform float uBrightness;
uniform float uLightThrough;
uniform float uEnvBlur;
uniform vec3 uGlassTint;
uniform float uTintAmount;
uniform vec3 uGroutColor;
uniform float uSpec;
uniform float uShininess;
uniform float uFresnel;
uniform vec3 uLightDir;
uniform float uSlant;
uniform float uNoise;
uniform vec2 uEnvScale;   // cover-fit of the scene texture onto the plane
uniform vec2 uEnvOffset;
uniform vec3 uBlockPal[8];  // coloured glass per block
uniform int uBlockPalN;
uniform float uBlockTint;   // 0 clear glass .. 1 fully coloured

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x),
             mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y);
}
mat2 rot90(float k) {
  // k in {0,1,2,3}: rotation by k quarter turns.
  float c = cos(k * 1.5707963), s = sin(k * 1.5707963);
  return mat2(c, s, -s, c);
}
vec2 envUv(vec2 planeUv) { return planeUv * uEnvScale + uEnvOffset; }

void main() {
  vec2 uv = vUv;
  vec2 cellF = uv * uCells;
  vec2 id = floor(cellF);
  vec2 p = fract(cellF);

  // Per-block choices: which design, which rotation, a touch of slant.
  float r1 = hash12(id + uSeed * 7.13);
  float r2 = hash12(id * 1.7 + uSeed * 3.31 + 11.0);
  float r3 = hash12(id * 2.3 + uSeed * 5.77 + 29.0);
  float layer = r1 < uPlainShare ? 2.0 : (r2 < 0.5 ? 0.0 : (r2 < 0.8 ? 1.0 : 3.0));
  float quarter = floor(r3 * 4.0);
  mat2 R = rot90(quarter);
  vec2 pr = R * (p - 0.5) + 0.5;

  // View direction from this point toward the eye, in tangent space.
  vec3 V = normalize(vec3(uTilt + (uv - 0.5) * uPersp, 1.0));

  // Relief: bump offset the UVs by the height, then read a softened normal.
  float h0 = texture(uRelief, vec3(pr, layer)).a;
  vec2 po = pr + (V.xy / V.z) * (h0 - 0.5) * uParallax;
  vec3 nb = texture(uRelief, vec3(po, layer), uNormalBlur).xyz * 2.0 - 1.0;
  vec3 ns = texture(uRelief, vec3(pr, layer)).xyz * 2.0 - 1.0;

  // Masks, from the cell geometry: grout at the edge, border, inner design.
  float e = min(min(p.x, 1.0 - p.x), min(p.y, 1.0 - p.y));
  float aa = fwidth(e) * 0.75;
  float grout = 1.0 - smoothstep(uGrout - aa, uGrout + aa, e);
  float bw = uGrout + uBorder;
  float inner = smoothstep(bw - 0.02, bw + 0.02, e);

  // The bump-offset normal only inside the design; plain normals at the edges
  // (the article's inner-mask fix for streaks along the grout).
  vec3 n = mix(ns, nb, inner);
  n.xy = transpose(R) * n.xy;
  n.xy += (vec2(r2, r3) - 0.5) * uSlant;
  n.xy += (vnoise(uv * uCells * 13.0 + id) - 0.5) * 0.03 * uNoise;
  n = normalize(n);

  // Bend the view with the relief. This is the whole trick.
  vec3 Vb = normalize(V + vec3(n.xy, 0.0) * uDistortion);
  vec3 d = -Vb;                      // into the wall
  d.z = min(d.z, -0.05);
  vec2 dxy = sign(d.xy) * max(abs(d.xy), vec2(1e-4));

  // The hollow block: a box one cell wide, uBlockDepth deep.
  float tBack = -uBlockDepth / d.z;
  float tx = ((dxy.x > 0.0 ? 1.0 - p.x : -p.x)) / dxy.x;
  float ty = ((dxy.y > 0.0 ? 1.0 - p.y : -p.y)) / dxy.y;
  float tSide = min(tx, ty);
  float t = min(tBack, tSide);
  vec3 q = vec3(p, 0.0) + d * t;
  float hitBack = step(tBack, tSide);

  // The room behind the whole wall, seen through the block's back face.
  vec2 shift = (d.xy / -d.z) * uRoomDepth / uCells;
  vec3 nBack = texture(uRelief, vec3(fract(q.xy), 3.0), 1.0).xyz * 2.0 - 1.0;
  vec2 sceneUv = uv + shift + nBack.xy * uBackDistortion / uCells;
  vec3 scene = texture(uEnv, envUv(sceneUv)).rgb;
  // Light streaks from the back relief, as the article's "Back" cube gives.
  scene *= 1.0 + 0.25 * (nBack.x + nBack.y) * uBackDistortion * 4.0;

  // The inside walls, lit through the glass by a blurred copy of the scene.
  vec3 glow = textureLod(uEnv, envUv(uv + shift * 0.5), uEnvBlur).rgb;
  float depthFrac = clamp(-q.z / uBlockDepth, 0.0, 1.0);
  vec3 faceN = (tx < ty) ? vec3(-sign(d.x), 0.0, 0.0) : vec3(0.0, -sign(d.y), 0.0);
  float faceLight = 0.5 + 0.5 * max(dot(faceN, normalize(uLightDir)), 0.0);
  float wallGrain = 0.92 + 0.16 * vnoise(q.xy * 24.0 + id * 5.0 + q.z * 9.0) * uNoise;
  vec3 walls = uWallTint * mix(0.55, 1.0, depthFrac) * faceLight * wallGrain;
  walls *= mix(vec3(1.0), glow * uBrightness, uLightThrough);

  vec3 inside = mix(walls, scene, hitBack);
  inside = mix(inside, inside * uGlassTint, uTintAmount);
  // Coloured glass: each block is one pane of a palette, like a stained
  // wall of glass bricks. Linearised so cobalt stays cobalt.
  if (uBlockPalN > 0 && uBlockTint > 0.0) {
    int pick = int(floor(hash12(id * 3.1 + uSeed * 2.7 + 17.0) * float(uBlockPalN)));
    vec3 pane = uBlockPal[0];
    for (int i = 0; i < 8; i++) { if (i == pick) pane = uBlockPal[i]; }
    vec3 lin = pow(pane, vec3(2.2)) * 1.4;
    inside *= mix(vec3(1.0), lin, uBlockTint);
  }

  // The front surface: one highlight and a thin edge sheen.
  vec3 L = normalize(uLightDir);
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(n, H), 0.0), uShininess) * uSpec;
  float fr = pow(1.0 - max(dot(n, V), 0.0), 5.0) * uFresnel;
  vec3 col = inside + spec + fr;

  // Grout, with its own grain and a shade near the block edge.
  float gg = 0.85 + 0.3 * vnoise(cellF * 28.0) * uNoise;
  vec3 groutCol = uGroutColor * gg;
  col = mix(col, groutCol, grout);

  // A little dither against banding on the flat walls.
  col += (hash12(gl_FragCoord.xy) - 0.5) / 255.0;
  outColor = vec4(col, 1.0);
}`;
