/*
 * GLSL shared by the stained-glass window and the glass-art generator:
 * noise, the five hand-made glass textures, the sky by time of day, ACES.
 * Each shader must declare uHour, uCloud, uSun and uTime before pasting it in.
 */

export const GLSL_GLASS_COMMON = `
const float PI = 3.14159265;
const float TAU = 6.28318531;

float hash1(float n) { return fract(sin(n) * 43758.5453123); }
float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash2(i), b = hash2(i + vec2(1, 0)), c = hash2(i + vec2(0, 1)), d = hash2(i + vec2(1, 1));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + vec2(17.3, 9.1); a *= 0.5; }
  return s;
}
float fbm2(vec2 p) {
  return (0.5 * vnoise(p) + 0.25 * vnoise(p * 2.03 + vec2(17.3, 9.1))) * 1.28;
}

/* Five kinds of hand-made glass, as a brightness field over the piece. */
float glassTex(vec2 w, int t, float seed) {
  vec2 q = w * 7.0 + seed * 61.7;
  if (t == 0) return 0.45 + 0.20 * fbm(q);                       // antique: soft mottle
  if (t == 1) {                                                   // seedy: bubbles
    float n = vnoise(q * 4.5);
    float b = smoothstep(0.80, 0.96, n);
    return 0.42 + 0.16 * fbm(q * 1.2) + b * 0.55;
  }
  if (t == 2) {                                                   // cathedral: ripple
    float n = vnoise(q * 3.2);
    return 0.30 + 0.55 * abs(n * 2.0 - 1.0);
  }
  if (t == 3) {                                                   // reamy: pulled streaks
    float ang = seed * TAU;
    mat2 R = mat2(cos(ang), -sin(ang), sin(ang), cos(ang));
    vec2 s = R * w;
    return 0.32 + 0.55 * fbm(vec2(s.x * 16.0, s.y * 2.6) + seed * 31.0);
  }
  float r = sin(w.x * 26.0 + fbm(w * 4.0 + seed * 9.0) * 7.0)     // hammered
          * sin(w.y * 22.0 + fbm(w * 3.4 + seed * 4.0) * 6.0);
  return 0.5 + 0.30 * r;
}

/* The sky behind the glass by time of day. */
vec3 skyBase(out float inten) {
  float el = sin((uHour - 5.5) / 14.5 * PI);
  float day = smoothstep(-0.10, 0.15, el);
  float horizon = exp(-max(el, 0.0) * 4.0);
  vec3 noonC = vec3(1.18, 1.12, 1.05);
  vec3 dawnC = vec3(1.38, 0.70, 0.36);
  vec3 c = mix(vec3(0.05, 0.07, 0.15), mix(noonC, dawnC, horizon), day);
  inten = uSun * (0.12 + 2.1 * pow(max(el, 0.0), 0.45)) + 0.055;
  return c;
}
vec3 skyRad(vec2 wq) {
  float inten; vec3 c = skyBase(inten);
  float cl = fbm2(wq * 0.85 + vec2(uTime * 0.030, uTime * 0.007));
  float shade = 1.0 - uCloud * smoothstep(0.34, 0.80, cl) * 0.85;
  // The sun side of the window is a touch brighter in the afternoon.
  float side = 1.0 + 0.12 * wq.x * sign(uHour - 12.75);
  return c * inten * shade * side;
}
vec3 skyRadDiffuse() {
  float inten; vec3 c = skyBase(inten);
  return c * inten * (1.0 - uCloud * 0.35);
}

vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

`;
