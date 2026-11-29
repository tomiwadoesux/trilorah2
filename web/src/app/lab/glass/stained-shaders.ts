/*
 * The stained-glass window in one fragment shader.
 *
 * Window space: half-width 1, height 2A, the window's own origin at its
 * bottom centre. The stage shows a dark stone wall with the window set in it.
 *
 * Stages, after the reference's bake + scene passes folded into one:
 *   silhouette (lancet / rose / rectangle), frame moulding, stone wall
 *   -> partition: border band of alternating segments, a medallion motif
 *      (sunburst rings and spokes, or a quatrefoil), and the field: a
 *      Voronoi of jittered points, mirrored and warped (rose: rings + sectors)
 *   -> lead distance, with junctions and solder beads thickening the came
 *   -> glass: palette pick per piece, five glass textures (antique, seedy,
 *      cathedral, reamy, hammered), darker next to the lead, thickness
 *   -> light behind: a sky by time of day with drifting cloud shade
 *   -> ACES, gamma, vignette, grain.
 */

import { GLSL_GLASS_COMMON } from './glass-glsl';

export const STAINED_VERT = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

export const STAINED_FRAG = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 outColor;

uniform vec2 uRes;
uniform float uTime;
uniform float uA;          // window half-height, in half-width units
uniform float uFit;        // window height as a share of the stage height
uniform int uForm;         // 0 lancet, 1 rose, 2 rect, 3 fill (the whole plane is glass)
uniform float uSeed;
uniform float uPieces;
uniform int uSym;          // 0 mirror, 1 free
uniform int uMotif;        // 0 none, 1 sunburst, 2 quatrefoil
uniform float uMotifR;
uniform float uCenterY;
uniform float uBorderW;
uniform float uBorderSegs;
uniform float uLead;
uniform float uWarp;
uniform float uSplit;      // share of field pieces cut again into smaller ones
uniform vec3 uPal[8];
uniform float uPalW[8];
uniform int uPalN;
uniform float uClearBias;
uniform int uType0;
uniform int uType1;
uniform float uTex;
uniform float uHour;
uniform float uCloud;
uniform float uSun;
uniform int uPass;          // 0: linear scene into the bloom buffer, 1: final
uniform sampler2D uBloomTex;
uniform float uBloom;

${GLSL_GLASS_COMMON}

/* Signed distance to the window edge, positive inside. */
float shapeDist(vec2 p) {
  float A = uA;
  if (uForm == 3) return 10.0;
  if (uForm == 1) return (A * 0.95) - length(p - vec2(0.0, A));
  float body = min(0.94 - abs(p.x), p.y - 0.06);
  if (uForm == 2) return min(body, (2.0 * A - 0.06) - p.y);
  // Lancet: a two-centre pointed arch above the springline.
  float ys = 2.0 * A - 1.75;
  if (p.y <= ys) return body;
  float d = 1.88 - length(vec2(abs(p.x) + 0.94, p.y - ys));
  return min(d, 0.94 - abs(p.x));
}

vec3 palettePick(float h, float smallness) {
  float hc = hash1(h * 7.31 + uSeed * 0.7);
  if (hc < uClearBias * (1.0 - smallness * 0.85)) return uPal[0];
  float total = 0.0;
  for (int i = 0; i < 8; i++) { if (i >= uPalN) break; total += uPalW[i]; }
  float r = hash1(h * 3.77 + uSeed) * total;
  float acc = 0.0;
  for (int i = 0; i < 8; i++) {
    if (i >= uPalN) break;
    acc += uPalW[i];
    if (r <= acc) return uPal[i];
  }
  return uPal[0];
}

vec3 wallShade(vec2 p, float sd) {
  float n = fbm(p * 1.6);
  vec3 alb = mix(vec3(0.235, 0.195, 0.150), vec3(0.305, 0.262, 0.205), n);
  vec2 b = vec2(p.x / 0.72, p.y / 0.34);
  b.x += floor(b.y) * 0.5;
  vec2 f = abs(fract(b) - 0.5);
  float mortar = smoothstep(0.455, 0.5, max(f.x, f.y));
  alb *= 1.0 + hash2(floor(b)) * 0.16 - 0.08;
  float height = 1.0 - smoothstep(0.40, 0.5, max(f.x, f.y));
  vec3 nrm = normalize(vec3(-dFdx(height) * 2.4, -dFdy(height) * 2.4, 1.0));
  float key = clamp(dot(nrm, normalize(vec3(-0.45, 0.62, 0.8))), 0.0, 1.0);
  alb *= (1.0 - mortar * 0.42) * (0.72 + 0.55 * key);
  // Light spilling from the window onto the stone around it.
  vec3 avg = vec3(0.0);
  for (int i = 0; i < 8; i++) { if (i >= uPalN) break; avg += uPal[i]; }
  avg /= float(max(uPalN, 1));
  vec3 spill = avg * skyRadDiffuse() * exp(sd * 1.6) * 0.30;
  return alb * 0.028 + spill * alb;
}

void main() {
  float A = uA;
  float ar = uRes.x / uRes.y;
  float H = 2.0 * A / uFit;
  vec2 p = vec2((vUv.x - 0.5) * H * ar, (vUv.y - 0.5) * H + A);

  float sd = shapeDist(p);
  vec3 col;

  if (sd <= 0.0) {
    float frameW = 0.11;
    vec3 wall = wallShade(p, sd);
    if (sd > -frameW) {
      float across = -sd / frameW;
      float prof = sin(across * PI);
      vec3 wood = vec3(0.035, 0.024, 0.014);
      vec3 rad = skyRadDiffuse();
      vec3 frameCol = wood * (0.55 + 0.35 * prof) + rad * wood * 0.9 * prof;
      col = mix(wall, frameCol, smoothstep(0.0, 0.02, -sd) * 0.9 + 0.1);
    } else {
      col = wall;
    }
  } else {
    float leadDist = sd;
    float junction = 0.0;
    float pieceH = 0.0;
    float smallness = 0.0;
    bool colored = false;
    vec3 colOverride = vec3(0.0);
    vec2 center = vec2(0.0, uCenterY);
    vec2 qc = p - center;
    float rc = length(qc);

    if (uBorderW > 0.001 && sd < uBorderW) {
      // Border band: alternating segments around the edge.
      float t = atan(qc.y, qc.x) / TAU + 0.5;
      float seg = floor(t * uBorderSegs);
      float ft = fract(t * uBorderSegs);
      float angW = min(ft, 1.0 - ft) * (TAU / uBorderSegs) * rc;
      leadDist = min(leadDist, min(angW, uBorderW - sd));
      junction = (1.0 - clamp(angW / 0.05, 0.0, 1.0)) * (1.0 - clamp(min(sd, uBorderW - sd) / 0.05, 0.0, 1.0));
      pieceH = seg * 13.7 + 99.0;
      colored = true;
      colOverride = (mod(seg, 2.0) < 0.5) ? uPal[uPalN - 1] : uPal[0];
    } else {
      bool inMotif = uMotif != 0 && rc < uMotifR;
      if (uMotif != 0) leadDist = min(leadDist, abs(rc - uMotifR) * 0.8);

      if (inMotif && uMotif == 1) {
        // Sunburst medallion: a gold heart, two rings, sixteen spokes.
        float spokeW = PI / 16.0;
        float a = atan(qc.y, qc.x);
        float sa = mod(a, spokeW); sa = min(sa, spokeW - sa);
        float spokeD = rc * sa;
        float rings0 = uMotifR * 0.30, rings1 = uMotifR * 0.62;
        float rd = min(abs(rc - rings0), abs(rc - rings1));
        if (rc < rings0) {
          leadDist = min(leadDist, abs(rc - rings0));
          pieceH = 500.0; colored = true; colOverride = uPal[uPalN - 1];
        } else {
          leadDist = min(leadDist, min(rd * 0.8, spokeD));
          junction = (1.0 - clamp(rd / 0.05, 0.0, 1.0)) * (1.0 - clamp(spokeD / 0.05, 0.0, 1.0));
          float ringI = (rc < rings1) ? 1.0 : 2.0;
          float spokeI = floor((a + PI) / spokeW);
          pieceH = 600.0 + ringI * 31.0 + spokeI;
          colored = true;
          colOverride = (mod(ringI + spokeI, 2.0) < 0.5) ? uPal[uPalN - 1] : uPal[1];
        }
      } else if (inMotif && uMotif == 2) {
        // Quatrefoil: four tangent lobes on the axes, a gold boss at the heart.
        float c = uMotifR / 1.74;
        float r = c * 0.7071 * 1.06;
        float dU = 1e9; float ci = 0.0;
        for (int i = 0; i < 4; i++) {
          float aa = float(i) * 1.5707963;
          float dd = length(qc - vec2(cos(aa), sin(aa)) * c) - r;
          if (dd < dU) { dU = dd; ci = float(i); }
        }
        leadDist = min(leadDist, abs(dU));
        float boss = rc - c * 0.42;
        leadDist = min(leadDist, abs(boss));
        if (boss < 0.0) {
          pieceH = 820.0; colored = true; colOverride = uPal[uPalN - 1];
        } else if (dU < 0.0) {
          pieceH = 800.0 + ci * 13.0; colored = true;
          colOverride = (mod(ci, 2.0) < 0.5) ? uPal[1] : uPal[2 < uPalN ? 2 : 0];
        } else {
          pieceH = 860.0 + floor(rc * 30.0); colored = true;
          colOverride = uPal[uPalN > 3 ? 3 : 0] * 0.6;
        }
      } else if (uForm == 1) {
        // Rose: concentric rings cut into sectors, twelvefold.
        float w = TAU / 12.0;
        float a0 = atan(qc.y, qc.x);
        float aF = abs(mod(a0, w) - w * 0.5);
        float R = A * 0.95;
        float rin = (uMotif != 0) ? uMotifR : R * 0.18;
        if (rc < rin && uMotif == 0) {
          leadDist = min(leadDist, abs(rc - rin) * 0.7);
          pieceH = 400.0; colored = true; colOverride = uPal[uPalN - 1];
        } else {
          float rr = rin;
          for (int k = 0; k < 6; k++) {
            float rw = mix(0.10, 0.24, hash1(uSeed * 1.3 + float(k) * 7.7)) * R;
            float nrr = min(rr + rw, R - uBorderW);
            if (rc <= nrr || k == 5) {
              float ringDist = min(abs(rc - rr), abs(rc - nrr)) * 0.7;
              float ringI = float(k) + 1.0;
              float mCount = 1.0 + floor(hash1(uSeed * 2.9 + float(k) * 3.3) * 2.999);
              float secW = (w * 0.5) / mCount;
              float sa = mod(aF, secW);
              float secDist = rc * min(sa, secW - sa);
              leadDist = min(leadDist, min(ringDist, secDist));
              junction = (1.0 - clamp(ringDist / 0.05, 0.0, 1.0)) * (1.0 - clamp(secDist / 0.05, 0.0, 1.0));
              pieceH = ringI * 37.0 + floor(aF / secW) + floor(hash1(uSeed + ringI) * 9.0);
              break;
            }
            rr = nrr;
          }
        }
      } else {
        // The field: a Voronoi of jittered points, mirrored and warped.
        vec2 q = p;
        if (uSym == 0) q.x = abs(q.x);
        if (uWarp > 0.0) {
          float n1 = fbm(q * 1.6 + uSeed * 3.1);
          float n2 = fbm(q * 1.6 + uSeed * 3.1 + 31.7);
          q += uWarp * (vec2(n1, n2) - 0.5) * 2.0;
        }
        float cs = 2.0 / uPieces;
        vec2 g = q / cs;
        vec2 cell = floor(g), f = fract(g);
        float d1 = 1e9, d2 = 1e9, d3 = 1e9;
        vec2 best = cell;
        for (int j = -1; j <= 1; j++) {
          for (int i = -1; i <= 1; i++) {
            vec2 nb = vec2(float(i), float(j));
            vec2 id = cell + nb;
            vec2 jit = vec2(hash2(id + uSeed * 0.37), hash2(id * 1.7 + uSeed * 0.91 + 5.0));
            float d = length(f - (nb + jit));
            if (d < d1) { d3 = d2; d2 = d1; d1 = d; best = id; }
            else if (d < d2) { d3 = d2; d2 = d; }
            else if (d < d3) { d3 = d; }
          }
        }
        leadDist = min(leadDist, (d2 - d1) * 0.5 * cs);
        junction = 1.0 - clamp((d3 - d1) * cs / 0.10, 0.0, 1.0);
        pieceH = hash2(best * 1.3 + uSeed) * 997.0;
        // Some pieces are cut again: a finer Voronoi inside the coarse cell,
        // whose lines stop at the coarse lead. That gives the mix of big and
        // small pieces a real window has.
        if (hash2(best * 2.7 + uSeed * 1.9) < uSplit) {
          float cs2 = cs * 0.5;
          vec2 g2 = q / cs2;
          vec2 cell2 = floor(g2), f2 = fract(g2);
          float e1 = 1e9, e2 = 1e9, e3 = 1e9;
          vec2 best2 = cell2;
          for (int j = -1; j <= 1; j++) {
            for (int i = -1; i <= 1; i++) {
              vec2 nb = vec2(float(i), float(j));
              vec2 id = cell2 + nb;
              vec2 jit = vec2(hash2(id + uSeed * 0.53 + 9.0), hash2(id * 1.3 + uSeed * 0.77 + 2.0));
              float d = length(f2 - (nb + jit));
              if (d < e1) { e3 = e2; e2 = e1; e1 = d; best2 = id; }
              else if (d < e2) { e3 = e2; e2 = d; }
              else if (d < e3) { e3 = d; }
            }
          }
          leadDist = min(leadDist, (e2 - e1) * 0.5 * cs2);
          junction = max(junction, 1.0 - clamp((e3 - e1) * cs2 / 0.10, 0.0, 1.0));
          pieceH = hash2(best2 * 1.7 + best + uSeed) * 991.0;
          smallness = 0.6;
        }
      }
    }

    // Solder beads along the came.
    if (junction < 0.05 && leadDist < 0.05) {
      float bead = pow(vnoise(p * 22.0 + uSeed * 7.0), 6.0);
      junction = max(junction, bead * 0.8);
    }

    vec3 glass = colored ? colOverride : palettePick(pieceH, smallness);
    float typeH = hash1(pieceH * 5.13 + uSeed * 2.2);
    int type = (typeH < 0.42) ? uType0 : (typeH < 0.78) ? uType1 : int(floor(hash1(pieceH * 9.7) * 4.999));
    float seed = hash1(pieceH * 1.618 + uSeed);
    float n = glassTex(p, type, seed);
    float n2 = glassTex(p + 13.1, type, seed);

    // Light through the glass: the texture bends where we look into the sky,
    // the glass is darker beside the lead, and thickness varies piece by piece.
    vec2 off = (vec2(n, n2) - 0.5) * 0.06 * uTex;
    vec3 rad = skyRad(p * 0.5 + off);
    float edgeBand = mix(0.045, 0.022, smallness);
    float edge = 0.48 + 0.52 * smoothstep(0.0, edgeBand, leadDist);
    float thick = mix(1.0, 0.45 + 1.10 * n, uTex * 0.85);
    vec3 tc = mix(pow(glass, vec3(2.2)), glass, 0.10);
    vec3 g = tc * rad * edge * thick;
    if (type == 1) g += rad * pow(n, 8.0) * 0.35;

    // The lead came, shaded as a round rod, thicker at junctions.
    float leadW = 0.011 * uLead * (1.0 + junction * 0.95) * mix(1.0, 0.75, smallness);
    float aa = fwidth(leadDist) * 0.5;
    float inLead = 1.0 - smoothstep(leadW * 0.8 - aa, leadW + aa, leadDist);
    if (inLead > 0.001) {
      float h = sqrt(max(0.0, 1.0 - pow(leadDist / max(leadW, 1e-4), 2.0)));
      vec3 leadC = vec3(0.022, 0.022, 0.027) * (0.30 + 0.9 * h) + vec3(0.004);
      leadC += vec3(0.10) * pow(h, 40.0);          // a thin ridge catches the light
      leadC += tc * rad * 0.03 * (1.0 - h);
      g = mix(g, leadC, inLead);
    }
    col = g;
  }

  if (uPass == 0) {
    outColor = vec4(clamp(col * 0.25, 0.0, 1.0), 1.0);
    return;
  }
  // Bloom from the quarter-size buffer: its mip levels are the blur.
  vec3 bl = vec3(0.0);
  for (int i = 2; i <= 5; i++) {
    bl += max(textureLod(uBloomTex, vUv, float(i)).rgb * 4.0 - 0.8, 0.0);
  }
  // Full halo on the stone, a light veil over the glass itself.
  col += bl * 0.25 * uBloom * (sd <= 0.0 ? 1.0 : 0.08);

  col = aces(col * 1.05);
  col = pow(col, vec3(1.0 / 2.2));
  vec2 v = vUv * 2.0 - 1.0;
  col *= 1.0 - dot(v, v) * 0.16;
  col += (hash2(gl_FragCoord.xy + fract(uTime)) - 0.5) * 0.014;
  outColor = vec4(col, 1.0);
}`;
