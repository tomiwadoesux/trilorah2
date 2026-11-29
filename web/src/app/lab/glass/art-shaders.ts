/*
 * The glass-art shader: a poster's shapes rendered as panes of hand-made
 * glass on pale paper glass, lit from behind by the sky, with hairlines in
 * ink. Shapes arrive in a float data texture, four texels each:
 *   0: kind, fill, texture, seed      kinds: 0 rect 1 circle 2 ring 3 tri 4 line
 *   1: p0.xy, p1.xy                    fills: 0 glass 1 ink 2 stripes
 *   2: p2.xy, extra.xy                 rect: centre, half size, rot in extra.x
 *   3: colour rgb                      ring: centre, r, t   line: a, b, t in extra.x
 * Overlapping panes multiply, which is how two colours of glass stack.
 */

import { GLSL_GLASS_COMMON } from './glass-glsl';

export const ART_VERT = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

export const ART_FRAG = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 outColor;

uniform vec2 uRes;
uniform float uTime;
uniform float uAspect;
uniform sampler2D uShapes;
uniform sampler2D uPhoto;
uniform float uPhotoAmt;  // 0 = no photo; low values wash it in behind the art
uniform vec2 uPhotoScale; // cover-fit of the photo onto the canvas
uniform vec2 uPhotoOffset;
uniform int uN;
uniform vec3 uPaper;
uniform vec3 uInk;
uniform float uLead;      // came around every pane; 0 for the clean poster look
uniform float uTex;       // glass texture amount
uniform float uEdge;      // darkening toward a pane's edge
uniform float uDensity;   // how much of its colour a pane keeps; lower = thinner glass, softer overlaps
uniform float uGrain;     // paper grain
uniform float uVignette;
uniform float uHour;
uniform float uCloud;
uniform float uSun;

${GLSL_GLASS_COMMON}

vec4 S(int i, int k) { return texelFetch(uShapes, ivec2(i * 4 + k, 0), 0); }

float sdBox(vec2 p, vec2 b) {
  vec2 d = abs(p) - b;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
}
float sdSeg(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h);
}
float sdTri(vec2 p, vec2 p0, vec2 p1, vec2 p2) {
  vec2 e0 = p1 - p0, e1 = p2 - p1, e2 = p0 - p2;
  vec2 v0 = p - p0, v1 = p - p1, v2 = p - p2;
  vec2 pq0 = v0 - e0 * clamp(dot(v0, e0) / dot(e0, e0), 0.0, 1.0);
  vec2 pq1 = v1 - e1 * clamp(dot(v1, e1) / dot(e1, e1), 0.0, 1.0);
  vec2 pq2 = v2 - e2 * clamp(dot(v2, e2) / dot(e2, e2), 0.0, 1.0);
  float s = sign(e0.x * e2.y - e0.y * e2.x);
  vec2 d = min(min(vec2(dot(pq0, pq0), s * (v0.x * e0.y - v0.y * e0.x)),
                   vec2(dot(pq1, pq1), s * (v1.x * e1.y - v1.y * e1.x))),
                   vec2(dot(pq2, pq2), s * (v2.x * e2.y - v2.y * e2.x)));
  return -sqrt(d.x) * sign(d.y);
}

void main() {
  vec2 p = vec2(vUv.x * uAspect, vUv.y);
  float aa = fwidth(p.y) * 0.8;

  vec3 T = pow(uPaper, vec3(2.2));     // what the paper glass lets through
  if (uPhotoAmt > 0.001) {
    // The photo sits behind everything, faint, like a print under the glass.
    vec3 ph = texture(uPhoto, vUv * uPhotoScale + uPhotoOffset).rgb;
    ph = pow(ph, vec3(2.2));
    float l = dot(ph, vec3(0.299, 0.587, 0.114));
    ph = mix(vec3(l), ph, 0.7);        // slightly muted so it never fights the panes
    T = mix(T, ph, uPhotoAmt);
  }
  float ink = 0.0;
  float leadDist = 1e9;

  for (int i = 0; i < 96; i++) {
    if (i >= uN) break;
    vec4 a = S(i, 0), b = S(i, 1), c = S(i, 2), col = S(i, 3);
    int kind = int(a.x + 0.5);
    int fill = int(a.y + 0.5);
    float d;
    vec2 q = p - b.xy;
    if (kind == 0) {
      float cr = cos(c.z), sr = sin(c.z);
      q = mat2(cr, -sr, sr, cr) * q;
      d = sdBox(q, b.zw);
    } else if (kind == 1) {
      d = length(q) - b.z;
    } else if (kind == 2) {
      d = abs(length(q) - b.z) - b.w;
    } else if (kind == 3) {
      d = sdTri(p, b.xy, b.zw, c.xy);
    } else {
      d = sdSeg(p, b.xy, b.zw) - c.z;
    }
    float cov = 1.0 - smoothstep(-aa, aa, d);
    if (cov <= 0.0) continue;

    if (fill == 0) {
      // A pane of glass: its colour as transmittance, thicker and thinner
      // with the hand-made texture, darker toward its edge.
      float n = glassTex(p * 2.5 + a.w * 7.0, int(a.z + 0.5), a.w);
      vec3 lin = pow(col.rgb, vec3(2.2));
      float thick = mix(1.0, 0.55 + 0.9 * n, uTex);
      vec3 pane = pow(max(lin, vec3(0.002)), vec3(thick * uDensity));
      float rim = 1.0 - uEdge * (1.0 - smoothstep(0.0, 0.03, -d));
      T = mix(T, T * pane * rim, cov);
      leadDist = min(leadDist, abs(d));
    } else if (fill == 1) {
      ink = max(ink, cov);
    } else {
      // Stripes: fine upright ink lines inside the panel.
      float s = abs(fract(q.x * 70.0) - 0.5);
      float stripe = 1.0 - smoothstep(0.16, 0.16 + aa * 70.0, s);
      ink = max(ink, cov * stripe);
    }
  }

  // Light from behind: the sky, with cloud drifting across it.
  vec3 rad = skyRad(p * 0.6);
  vec3 col = T * rad;

  vec3 inkLin = pow(uInk, vec3(2.2)) * 0.25 * rad;
  if (uLead > 0.0) {
    float lw = 0.0045 * uLead;
    float inLead = 1.0 - smoothstep(lw - aa, lw + aa, leadDist);
    col = mix(col, inkLin * 0.5, inLead);
  }
  col = mix(col, inkLin, ink);

  // Paper grain, then the usual finish.
  float g = fbm(p * 38.0);
  col *= 1.0 + (g - 0.5) * 0.16 * uGrain;
  col = aces(col * 1.05);
  col = pow(col, vec3(1.0 / 2.2));
  vec2 v = vUv * 2.0 - 1.0;
  col *= 1.0 - dot(v, v) * uVignette;
  col += (hash2(gl_FragCoord.xy + fract(uTime)) - 0.5) * 0.012;
  outColor = vec4(col, 1.0);
}`;
