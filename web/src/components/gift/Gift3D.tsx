'use client';

/*
 * The gift from /models/gift.glb, drawn like a 2D cartoon: flat fills, ink
 * outlines, and shadows in black-and-white hatching.
 * No interaction: it floats gently and turns about once every 20 seconds.
 * Two looks: `stage` (the big one in /lab/gift) and `icon` (nav-sized: tighter
 * framing, finer lines and hatching, no floor shadow).
 *
 * Each frame is three passes:
 *  1. colour — every surface is one flat colour. Wherever the key light does
 *     not reach (a face turned away, or a cast shadow) is hatched in ink.
 *     The floor shows only the box's cast shadow.
 *  2. lines — the same scene again, writing each pixel's normal, depth and
 *     part (body, lid, ribbon, bow) instead of colour.
 *  3. ink — a full-screen pass draws a line wherever depth jumps (the
 *     outline), the surface turns sharply (box corners, lid rim) or one part
 *     meets another (ribbon on the box), on top of the colour pass.
 */

import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export type GiftLook = 'stage' | 'icon';

/* Everything that changes with display size. Lengths are in CSS pixels. */
const LOOKS: Record<GiftLook, {
  px: number; // render scale (device pixels per CSS pixel)
  outline: number; // outline reach, each side of the edge
  crease: number; // crease/seam line reach
  hatchGap: number;
  hatchHalf: number; // half a hatch line's width
  bowDetail: boolean; // hatch and ink the bow (at icon size its loops turn to solid ink)
  fill: number; // 0 = fixed framing; else fit the turning gift to this share of the box
  floor: boolean; // draw the cast shadow on the floor
  floorSolid: number; // 0 = hatched floor shadow; else one flat shape at this opacity
  floatGap: number; // how far the gift floats over its floor (world units)
  shadowMap: number;
  light: [number, number, number]; // key light position (it points at the origin)
}> = {
  // Light from the upper left: right-hand faces in shade, the cast shadow reaching right.
  stage: { px: 2, outline: 1.3, crease: 0.75, hatchGap: 5, hatchHalf: 0.6, bowDetail: true, fill: 0, floor: true, floorSolid: 0, floatGap: 0.12, shadowMap: 1024, light: [-1.6, 4.0, 1.2] },
  // Icon: light from the upper right, so the shadow falls left, away from the label.
  // The floor shadow is one flat shape (hatching that small reads as scratches),
  // a little longer (lower light), and the gift floats just clear of it.
  icon: { px: 4, outline: 0.4, crease: 0.3, hatchGap: 1.9, hatchHalf: 0.38, bowDetail: false, fill: 0.97, floor: true, floorSolid: 0.4, floatGap: 0.06, shadowMap: 512, light: [2.3, 4.0, 0.2] },
};

const BOX = '#fffdf8';
const RIBBON = '#d8352a';
const INK = '#151515';

/* Seconds per full turn ≈ 2π / SPIN. */
const SPIN = 0.3;
/* How far it floats up and down. */
const BOB = 0.05;

/*
 * The file's nodes by role. Everything else in it (camera, lights, backdrop) is dropped.
 * `flat` snaps every normal to the nearest box axis: the file smooths normals across
 * the box's rounded corners, which shades each face like a pillow and spreads each
 * edge over several pixels, leaving the ink nothing sharp to find. Snapped, each face
 * is one tone and each edge one crisp turn. The bow stays smooth; it really is curved.
 */
type PartSpec = { id: number; colour: string; ribbon?: boolean; flat?: boolean; casts: boolean };
const PARTS: Record<string, PartSpec> = {
  Cube: { id: 1, colour: BOX, flat: true, casts: true }, // body
  Cube001: { id: 4, colour: BOX, flat: true, casts: true }, // lid
  Plane007: { id: 2, colour: RIBBON, ribbon: true, flat: true, casts: false }, // band one way
  Plane008: { id: 2, colour: RIBBON, ribbon: true, flat: true, casts: false }, // band the other way
  NurbsPath011: { id: 3, colour: RIBBON, casts: true }, // bow
};
const keyOf = (name: string) => name.replace(/\./g, '');

function snapToAxes(normals: THREE.BufferAttribute) {
  for (let i = 0; i < normals.count; i++) {
    const x = normals.getX(i), y = normals.getY(i), z = normals.getZ(i);
    const ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z);
    if (ax >= ay && ax >= az) normals.setXYZ(i, Math.sign(x), 0, 0);
    else if (ay >= az) normals.setXYZ(i, 0, Math.sign(y), 0);
    else normals.setXYZ(i, 0, 0, Math.sign(z));
  }
  normals.needsUpdate = true;
}

/* Screen-space hatching, shared by the box and the floor shadow. */
const HATCH_GLSL = /* glsl */ `
uniform vec3 uInk;
uniform vec3 uFloorInk;
uniform vec2 uAnchor;
uniform float uGap;
uniform float uHalf;
float hatchLine(vec2 p) {
  float s = (p.x + p.y) * 0.70710678;
  float f = mod(s, uGap);
  float d = min(f, uGap - f);
  return 1.0 - smoothstep(uHalf - 0.6, uHalf + 0.6, d);
}
`;

/** Where the gift itself (not its shadow) sits in the canvas, in CSS px, over its whole turn. */
export type GiftRect = { left: number; top: number; width: number; height: number };

/*
 * Zoom and centre the camera so the gift, at every angle of its turn and both
 * ends of its bob, just fits `fill` of the frame. Fits to a sample of the real
 * vertices: the bow's bounding box is nearly as wide as the whole gift, so box
 * corners would leave the icon far too small. Returns the gift's own extent as
 * fractions of the frame (0–1, top-left origin), so a layout can line it up.
 */
function fitTurning(
  camera: THREE.PerspectiveCamera,
  model: THREE.Object3D,
  fill: number,
  w: number,
  h: number,
  floor?: { y: number; light: THREE.Vector3 },
): GiftRect {
  model.updateMatrixWorld(true); // not parented yet, so this is root space
  const points: THREE.Vector3[] = [];
  model.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    const pos = o.geometry.getAttribute('position');
    const stride = Math.max(1, Math.floor(pos.count / 300));
    for (let i = 0; i < pos.count; i += stride) points.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld));
  });
  camera.zoom = 1;
  camera.clearViewOffset();
  camera.updateProjectionMatrix();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  const gift = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
  const take = (v: THREE.Vector3, own = false) => {
    v.project(camera);
    minX = Math.min(minX, v.x); maxX = Math.max(maxX, v.x);
    minY = Math.min(minY, v.y); maxY = Math.max(maxY, v.y);
    if (own) {
      gift.minX = Math.min(gift.minX, v.x); gift.maxX = Math.max(gift.maxX, v.x);
      gift.minY = Math.min(gift.minY, v.y); gift.maxY = Math.max(gift.maxY, v.y);
    }
  };
  for (let i = 0; i < 36; i++) {
    const turn = new THREE.Matrix4().makeRotationY((i / 36) * Math.PI * 2);
    for (const bob of [-BOB, BOB])
      for (const point of points) {
        p.copy(point).applyMatrix4(turn);
        p.y += bob;
        take(s.copy(p), true);
        // Where this point's shadow lands on the floor, so the shadow fits too.
        if (floor) take(s.copy(p).addScaledVector(floor.light, -(p.y - floor.y) / floor.light.y));
      }
  }
  const zoom = fill / Math.max((maxX - minX) / 2, (maxY - minY) / 2);
  camera.zoom = zoom;
  camera.updateProjectionMatrix();
  // Shift the view so the gift's extent is centred (NDC → pixels, after zoom).
  const dx = ((maxX + minX) / 2) * zoom * (w / 2);
  const dy = ((maxY + minY) / 2) * zoom * (h / 2);
  camera.setViewOffset(w, h, dx, -dy, w, h);
  // The gift's own extent after zoom and centring, NDC → 0–1 with y down.
  const cx = (maxX + minX) / 2, cy = (maxY + minY) / 2;
  const fx = (x: number) => ((x - cx) * zoom) * 0.5 + 0.5;
  const fy = (y: number) => 0.5 - ((y - cy) * zoom) * 0.5;
  return { left: fx(gift.minX), top: fy(gift.maxY), width: fx(gift.maxX) - fx(gift.minX), height: fy(gift.minY) - fy(gift.maxY) };
}

type Shared = {
  uInk: { value: THREE.Color };
  uFloorInk: { value: THREE.Color };
  uAnchor: { value: THREE.Vector2 };
  uGap: { value: number };
  uHalf: { value: number };
};

/*
 * Flat colour with a hard light/shade split. The key light has intensity π,
 * so Lambert's outgoing light over the base colour is exactly N·L × shadow.
 * Ribbons get a polygon offset: the file has them only 0.002 units off the
 * lid and body, so without it they flicker and vanish into the box.
 */
function toonMaterial(colour: string, ribbon: boolean, shared: Shared, shaded = true) {
  const material = new THREE.MeshLambertMaterial({ color: colour, side: THREE.DoubleSide });
  // Same onBeforeCompile source for both, so three would share one program without this.
  material.customProgramCacheKey = () => (shaded ? 'gift-toon-shaded' : 'gift-toon-flat');
  if (ribbon) {
    material.polygonOffset = true;
    material.polygonOffsetFactor = -1;
    material.polygonOffsetUnits = -4;
  }
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, shared);
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `${HATCH_GLSL}\nvoid main() {`)
      .replace(
        '#include <opaque_fragment>',
        /* glsl */ `
        vec3 lumaW = vec3(0.2126, 0.7152, 0.0722);
        float lightAmount = dot(outgoingLight, lumaW) / max(dot(diffuseColor.rgb, lumaW), 1e-4);
        float aa = fwidth(lightAmount);
        float inShade = 1.0 - smoothstep(0.22 - aa, 0.22 + aa, lightAmount);
        float ink = ${shaded ? '1.0' : '0.0'} * inShade * hatchLine(gl_FragCoord.xy - uAnchor);
        gl_FragColor = vec4(mix(diffuseColor.rgb, uInk, ink), 1.0);
        `,
      );
  };
  return material;
}

/* Normal (view xy), part id and view depth, for the ink pass to find lines in. */
function lineMaterial(id: number, ribbon: boolean) {
  return new THREE.ShaderMaterial({
    uniforms: { uId: { value: id } },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying float vDepth;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uId;
      varying vec3 vNormal;
      varying float vDepth;
      void main() {
        vec3 n = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
        gl_FragColor = vec4(n.xy, uId, vDepth);
      }`,
    side: THREE.DoubleSide,
    blending: THREE.NoBlending,
    polygonOffset: ribbon,
    polygonOffsetFactor: ribbon ? -1 : 0,
    polygonOffsetUnits: ribbon ? -4 : 0,
  });
}

const INK_FRAG = /* glsl */ `
uniform sampler2D tColour;
uniform sampler2D tLines;
uniform vec2 uTexel;
uniform float uOuter;
uniform float uInner;
uniform float uBowDetail;
uniform vec3 uInk;
varying vec2 vUv;

float depthOf(vec4 s) { return s.a > 0.0 ? s.a : 100.0; }
float isBow(vec4 s) { return s.a > 0.0 && abs(s.z - 3.0) < 0.5 ? 1.0 : 0.0; }

void main() {
  vec4 colour = texture2D(tColour, vUv);
  vec4 here = texture2D(tLines, vUv);
  float d = depthOf(here);
  float jump = 0.0;
  float turn = 0.0;
  float seam = 0.0;
  float nearBow = isBow(here);
  vec2 axes[4];
  axes[0] = vec2(1.0, 0.0);
  axes[1] = vec2(0.0, 1.0);
  axes[2] = vec2(0.70710678, 0.70710678);
  axes[3] = vec2(0.70710678, -0.70710678);
  for (int i = 0; i < 4; i++) {
    // Outline: depth that jumps rather than slopes (a + b − 2d is ~0 on a flat face).
    vec2 o = axes[i] * uTexel * uOuter;
    vec4 oa = texture2D(tLines, vUv + o);
    vec4 ob = texture2D(tLines, vUv - o);
    jump = max(jump, abs(depthOf(oa) + depthOf(ob) - 2.0 * d));
    nearBow = max(nearBow, max(isBow(oa), isBow(ob)));
    // Creases and seams: a sharp turn of the normal, or a different part.
    vec2 q = axes[i] * uTexel * uInner;
    vec4 sa = texture2D(tLines, vUv + q);
    vec4 sb = texture2D(tLines, vUv - q);
    nearBow = max(nearBow, max(isBow(sa), isBow(sb)));
    if (here.a > 0.0) {
      if (sa.a > 0.0) { turn = max(turn, length(sa.xy - here.xy)); seam = max(seam, abs(sa.z - here.z)); }
      if (sb.a > 0.0) { turn = max(turn, length(sb.xy - here.xy)); seam = max(seam, abs(sb.z - here.z)); }
      if (sa.a > 0.0 && sb.a > 0.0) turn = max(turn, length(sa.xy - sb.xy));
    }
  }
  float line = max(smoothstep(0.03, 0.06, jump), max(smoothstep(0.32, 0.5, turn), step(0.5, seam)));
  // At icon size the bow's loops are thinner than a line, so the bow gets no ink at
  // all and reads as a red shape on the box.
  line *= 1.0 - (1.0 - uBowDetail) * nearBow;
  gl_FragColor = vec4(colour.rgb * (1.0 - line) + uInk * line, colour.a * (1.0 - line) + line);
  #include <colorspace_fragment>
}
`;

export function Gift3D({
  size = 420,
  look = 'stage',
  shadowInk = INK,
  onReady,
  onLayout,
}: {
  size?: number;
  look?: GiftLook;
  /** Colour of the cast shadow. On a dark ground, pass a light one. */
  shadowInk?: string;
  /** Called once the first frame with the gift in it is on screen. */
  onReady?: () => void;
  /** Icon look: where the gift itself sits in the canvas (CSS px), before onReady. */
  onLayout?: (rect: GiftRect) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const readyRef = useRef(onReady);
  const layoutRef = useRef(onLayout);
  const inkRef = useRef(shadowInk);
  const live = useRef<{ floorInk: THREE.Color; draw: () => void } | null>(null);
  useEffect(() => {
    readyRef.current = onReady;
    layoutRef.current = onLayout;
  }, [onReady, onLayout]);
  // A new shadow colour (theme switch, hover) only updates a uniform.
  useEffect(() => {
    inkRef.current = shadowInk;
    if (!live.current) return;
    live.current.floorInk.set(shadowInk);
    live.current.draw();
  }, [shadowInk]);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // A fixed scale: smooth ink lines on 1× screens (the browser scales it down),
    // and 3× phones don't pay for pixels they can barely tell apart.
    const L = LOOKS[look];
    const px = L.px;
    const w = Math.round(size * px);
    const h = w;

    const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true });
    renderer.setPixelRatio(1);
    renderer.setSize(w, h, false);
    renderer.setClearColor(0x000000, 0);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    el.appendChild(renderer.domElement);

    const uniforms: Shared = {
      uInk: { value: new THREE.Color(INK) },
      uFloorInk: { value: new THREE.Color(inkRef.current) },
      uAnchor: { value: new THREE.Vector2() },
      uGap: { value: L.hatchGap * px },
      uHalf: { value: L.hatchHalf * px },
    };

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 50);
    camera.position.set(2.5, 2.6, 3.5);
    camera.lookAt(0, 0.05, 0);
    camera.updateMatrixWorld(); // project() below runs before the first render

    const key = new THREE.DirectionalLight(0xffffff, Math.PI);
    key.position.set(...L.light);
    key.castShadow = true;
    key.shadow.mapSize.set(L.shadowMap, L.shadowMap);
    Object.assign(key.shadow.camera, { left: -2.5, right: 2.5, top: 2.5, bottom: -2.5, near: 0.5, far: 12 });
    key.shadow.camera.updateProjectionMatrix();
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    scene.add(key);

    // The floor draws nothing but the cast shadow, hatched in `shadowInk`.
    const groundMaterial = new THREE.ShadowMaterial();
    groundMaterial.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms, {
        uView: { value: new THREE.Vector2(w, h) },
        uFade: { value: 3 * px },
        uFloorSolid: { value: L.floorSolid },
      });
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', `${HATCH_GLSL}\nuniform vec2 uView;\nuniform float uFade;\nuniform float uFloorSolid;\nvoid main() {`)
        .replace(
          'gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );',
          /* glsl */ `
          float shadowed = 1.0 - smoothstep(0.4, 0.6, getShadowMask());
          float ink = shadowed * (uFloorSolid > 0.0 ? uFloorSolid : hatchLine(gl_FragCoord.xy));
          // Fade out at the canvas edge rather than end on a hard cut.
          float edge = min(min(gl_FragCoord.x, uView.x - gl_FragCoord.x), min(gl_FragCoord.y, uView.y - gl_FragCoord.y));
          ink *= smoothstep(0.0, uFade, edge);
          gl_FragColor = vec4(uFloorInk, ink);
          `,
        );
    };
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), groundMaterial);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    ground.visible = false;
    if (L.floor) scene.add(ground);

    const root = new THREE.Group();
    scene.add(root);

    // Off-screen targets: flat colour (multisampled) and the line data (exact values).
    const colourTarget = new THREE.WebGLRenderTarget(w, h, { samples: 4 });
    const lineTarget = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
    });

    const inkMaterial = new THREE.ShaderMaterial({
      uniforms: {
        tColour: { value: colourTarget.texture },
        tLines: { value: lineTarget.texture },
        uTexel: { value: new THREE.Vector2(1 / w, 1 / h) },
        uOuter: { value: L.outline * px },
        uInner: { value: L.crease * px },
        uBowDetail: { value: L.bowDetail ? 1 : 0 },
        uInk: uniforms.uInk,
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: INK_FRAG,
      depthTest: false,
      depthWrite: false,
      blending: THREE.NoBlending,
    });
    const inkScene = new THREE.Scene();
    const inkQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), inkMaterial);
    inkQuad.frustumCulled = false;
    inkScene.add(inkQuad);
    const inkCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    type Part = { mesh: THREE.Mesh; toon: THREE.Material; line: THREE.Material };
    const parts: Part[] = [];
    let loaded = false;
    let disposed = false;
    const anchor = new THREE.Vector3();

    const draw = () => {
      if (!loaded) return;
      // Hatching follows the box as it bobs, so the lines don't slide across it.
      root.getWorldPosition(anchor).project(camera);
      uniforms.uAnchor.value.set((anchor.x * 0.5 + 0.5) * w, (anchor.y * 0.5 + 0.5) * h);

      for (const p of parts) p.mesh.material = p.toon;
      ground.visible = true;
      renderer.shadowMap.needsUpdate = true;
      renderer.setRenderTarget(colourTarget);
      renderer.render(scene, camera);

      for (const p of parts) p.mesh.material = p.line;
      ground.visible = false;
      renderer.setRenderTarget(lineTarget);
      renderer.render(scene, camera);

      renderer.setRenderTarget(null);
      renderer.render(inkScene, inkCamera);
    };
    live.current = { floorInk: uniforms.uFloorInk.value, draw };

    // gift.glb (181 KB) is a slim copy of the original 407 KB export: only the gift's
    // own meshes, one ribbon mesh shared by both bands, no UVs, normals only on the bow.
    new GLTFLoader().load('/models/gift.glb', gltf => {
      if (disposed) return;
      const model = gltf.scene;

      // Anything that isn't a gift part (the original export carried a whole
      // Blender studio set) is dropped.
      const extras = model.children.filter(o => !PARTS[keyOf(o.name)]);
      for (const extra of extras) model.remove(extra);
      const flattened = new Map<THREE.BufferGeometry, THREE.BufferGeometry>();

      model.traverse(o => {
        if (!(o instanceof THREE.Mesh)) return;
        const part = PARTS[keyOf(o.name)] ?? PARTS[keyOf(o.parent?.name ?? '')];
        if (!part) return;
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.dispose();
        if (part.flat) {
          // Both ribbon bands share one geometry; flatten it once.
          const source = o.geometry;
          const done = flattened.get(source);
          if (done) {
            o.geometry = done;
          } else {
            const flat = source.toNonIndexed();
            flat.computeVertexNormals();
            snapToAxes(flat.getAttribute('normal') as THREE.BufferAttribute);
            flattened.set(source, flat);
            source.dispose();
            o.geometry = flat;
          }
        }
        const toon = toonMaterial(part.colour, !!part.ribbon, uniforms, part.id !== 3 || L.bowDetail);
        const line = lineMaterial(part.id, !!part.ribbon);
        o.material = toon;
        o.castShadow = part.casts;
        o.receiveShadow = true;
        parts.push({ mesh: o, toon, line });
      });

      // Fit: centre the model and scale it to about 1.6 units at its largest.
      const bounds = new THREE.Box3().setFromObject(model);
      const sizeVec = bounds.getSize(new THREE.Vector3());
      const scale = 1.6 / Math.max(sizeVec.x, sizeVec.y, sizeVec.z);
      model.scale.setScalar(scale);
      const centre = bounds.getCenter(new THREE.Vector3()).multiplyScalar(scale);
      model.position.sub(centre);
      // The floor sits a little under the box, so it floats over its shadow.
      ground.position.y = (bounds.min.y * scale - centre.y) - L.floatGap;
      if (L.fill) {
        const floor = L.floor ? { y: ground.position.y, light: key.position.clone().normalize() } : undefined;
        const rect = fitTurning(camera, model, L.fill, w, h, floor);
        layoutRef.current?.({ left: rect.left * size, top: rect.top * size, width: rect.width * size, height: rect.height * size });
      }

      root.add(model);
      loaded = true;
      draw();
      readyRef.current?.();
    });

    // At most 30 frames a second (plenty for a turn this slow), and only while the
    // gift is on screen. Background tabs already get no frames at all.
    const FRAME = 1 / 30;
    let t = 0;
    let last = 0;
    let owed = 0;
    let frame = 0;

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      owed += last ? Math.min(0.1, (now - last) / 1000) : 0;
      last = now;
      if (owed < FRAME - 0.004) return;
      t += owed;
      owed = 0;
      root.position.y = BOB * Math.sin(t * 1.4);
      root.rotation.y = t * SPIN;
      draw();
    };
    const start = () => {
      if (frame || reduced) return;
      last = 0;
      frame = requestAnimationFrame(tick);
    };
    const stop = () => {
      cancelAnimationFrame(frame);
      frame = 0;
    };
    const watcher = new IntersectionObserver(([entry]) => (entry.isIntersecting ? start() : stop()));
    watcher.observe(el);

    return () => {
      disposed = true;
      live.current = null;
      watcher.disconnect();
      stop();
      for (const p of parts) {
        p.toon.dispose();
        p.line.dispose();
      }
      scene.traverse(o => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
      ground.geometry.dispose();
      groundMaterial.dispose();
      inkQuad.geometry.dispose();
      inkMaterial.dispose();
      colourTarget.dispose();
      lineTarget.dispose();
      key.shadow.map?.dispose();
      renderer.dispose();
      el.removeChild(renderer.domElement);
    };
  }, [size, look]);

  return (
    <div
      ref={host}
      style={{ width: size, maxWidth: '100%', aspectRatio: '1' }}
      aria-hidden="true"
    />
  );
}
