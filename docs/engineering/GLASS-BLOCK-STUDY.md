# Glass block study

Source: "Glass Block" by Mihai Adrian Dragan, Games Artist, 21 April 2026
(https://gamesartist.co.uk/glass-block/). Studied 2026-11-23 so the website
can carry a glass-block surface built the same way, with our own look.

The article is an **Unreal Engine 5 material breakdown**, not a web effect.
There is no CSS, no Three.js and no demo. What transfers is the optical
recipe. Every step below is a texture lookup plus arithmetic, so it ports to a
single fragment shader (Three.js ShaderMaterial, or the vgpu renderer already
under `web/src/components/box-led-hero`).

## Why it does not look off

Most web "glass" is one `backdrop-filter: blur()` and a border. It reads as
frosted plastic because nothing moves when you move. The article's block
looks right for four reasons, in order of importance:

1. **Parallax from the view direction.** The block has a room inside it. The
   room is faked with an "interior cubemap" (a box traced from the surface
   along the view vector). Tilt the camera and the back wall slides against
   the front face. That one cue is most of the realism.
2. **The view vector is bent by a normal map before it enters the room.**
   The embossed pattern on the front face (dimples, prisms, grids) is a
   normal map. It is added to the camera vector, scaled by one
   "Distortion Intensity" number, then normalised. So the pattern does not
   just shade the surface, it refracts what is seen through it.
3. **Two depths, not one.** The environment behind the wall is one box at
   half tiling (so it reads as one big room across all blocks). The walls of
   each block are a second box at tiling 6 (one per block). Lerp between them
   with a mask. Glass blocks are hollow bricks, and this is what sells it.
4. **Light through the glass.** The side walls are tinted with a
   heavily blurred copy of the environment (mip 6 of the same cubemap),
   scaled by Brightness, lerped with the plain wall and multiplied by a
   Wall Tint. The walls glow with the colour of whatever is behind.

Smaller things the author did on purpose:

- A thick **border** around each design (the "inner mask"), so the pattern
  only lives in the centre of the block.
- **Edge fix:** bump-offset normals streak along the grout lines. The inner
  mask switches to plain normals there.
- **Height** via Bump Offset (cheap parallax) on the normal map, sampled at
  mip 2 so it is slightly blurred. Sharp normals look like plastic.
- **Imperfection noise** on the glass surface ("no glass ever is" smooth),
  a per-block random slant from a flood-fill gradient, dirt and dust on
  colour and roughness.
- The back layer of the room is itself a distorted texture, so there is a
  second, deeper layer of refraction behind the first.
- A black-and-white **Mask cube** cuts off the padding where the half-tiled
  environment box runs past the plane.

What is *not* in it: no Fresnel, no chromatic aberration, no real
transparency, no mouse logic. The camera moving is the whole interaction.

## Textures the author exported (6×6 blocks)

| Map | Used for |
| --- | --- |
| Grayscale base colour + alpha (inner mask) | Tint; where the design lives |
| Normal | Bend the view vector; shading |
| ORMH (AO, roughness, metallic, height) | Height drives Bump Offset |
| Three texture cubes: Sides, Back, Mask | The inside of one block |

Numbers mentioned: environment box tiling 0.5 with UV offset (0.5, 0.5),
walls box tiling 6, depth `1 - x` where x is a slider, normal sampled at
mip 2, environment blur at mip 6, grout mask multiplied by 6 before the
final lerp, final tint lerp alpha 0.125.

## Our port, in one shader

Target: a plane in the page (hero band, section divider, or a card) that
shows the glass-block effect with a real environment behind it.

1. **Environment behind** = whatever we want seen through the wall. For a
   web page that is not a cubemap but a texture: a render target of the LED
   box, a photo, or an animated gradient. Sample it with a parallax offset
   `uv + viewDir.xy * depth` instead of a cube lookup. For a flat image this
   is enough, since the only cue needed is "it slides when I move".
2. **View vector** = from the camera (or the mouse, mapped to a small tilt
   of ±8°) to the fragment, in tangent space. On a page we drive it from
   pointer position and scroll, and ease it. Reduced motion freezes it.
3. **Normal map** = generated, not painted. A 6×6 grid with a bevelled
   border; inside each cell one of two or three patterns (prism grid,
   diamond, concentric). Add low-frequency noise. Blur one mip level.
   We can author this in a tiny offline script to a PNG, or compute it in
   the shader from SDFs (heavier but no asset).
4. **Bent view** = `normalize(view + normalWS * distortion)`. Distortion
   around 0.15 to 0.35.
5. **Room per block** = interior-mapping of a unit box per cell
   (standard "interior mapping" ray-box in tangent space). Walls get a
   flat colour multiplied by a blurred sample of the environment, times
   Brightness and Wall Tint. The back face samples the environment
   through a second, softer distortion.
6. **Compose** = `lerp(walls, environmentBehind, wallMask)`, then grout
   where the grid mask says grout, then a single tint lerp of about 0.12.
7. **Mask off the padding** where the big environment box overshoots.
8. **Surface** = a soft specular highlight from one fixed light using the
   same normal, roughness from a grunge texture or noise.

Keep it ours by choosing: the pattern designs (ours should be calmer than
the article's two, one pattern plus a plain block reads closer to the LED
box), the tint (App colour family, near-black ground per the phone-page
rule stays off the desktop site), the grout (thin, light, not concrete),
and the environment (the LED box or verse text, not a sunset HDRI).

## Cost

One fragment shader, three or four texture samples per pixel plus a
ray-box intersection. The author's point was that this is far cheaper than
real translucency. On a page it is cheaper than the LED simulation we
already run.

## Open decisions for the owner

- Where it goes: hero backdrop, a band behind the download split, or a
  surface behind a feature card.
- What sits behind the glass: the LED box, the live app screenshot, or a
  verse.
- Interaction: pointer tilt only, scroll tilt only, or both.

## Built: the lab (2026-11-23)

`web/src/app/lab/glass` is the port, at http://localhost:3003/lab/glass.
Raw WebGL2, no library. Files:

- `glass-maps.ts` bakes the relief of one block into a four-layer texture
  array (prism, diamond, plain, wave; RGB normal, A height) with mipmaps.
- `glass-shaders.ts` is the one fragment shader: bump-offset normal, bent
  view, ray-box per block, room behind the wall, walls lit by a blurred
  scene, grout, highlight.
- `glass-renderer.ts` owns the context and draws on demand.
- `GlassBlock.tsx` is the component: pointer and scroll tilt, eased, with
  a render loop that stops when the view settles; reduced motion renders once.
- `glass-scenes.ts` paints what sits behind the glass (verse, soft lights,
  or the app screenshot). `glass-look.ts` holds every knob and the defaults;
  the lil-gui panel on the page is built from it and copies a look as JSON.

Query options for screenshots: `?scene=lights&tilt=0.9,-0.5&panel=0`.
Shoot with `node scripts/shot-web.mjs --url ... --selector .glass-stage`.
Headless Chrome renders it, so contact sheets work.

Gotcha: never call `WEBGL_lose_context.loseContext()` in dispose. React's
dev double-mount reuses the canvas, and a lost context stays lost.

## Stained glass (2026-11-23)

Reference: https://arcade.pirillo.com/stained-glass.html (Chris Pirillo's
generator; its source is inline in the page). Owner wanted a Catholic
church window below the glass block, with random shapes, and asked whether
colour should sit behind it.

How the reference does it, read from its shaders:

- **Shapes are a Voronoi partition.** It scatters 70 to 320 random points
  (modes: uniform, finer at the centre, finer at the crown, coarse plus a
  fine cluster), mirrors them on the axis or folds them 8, 12 or 16 ways,
  warps the lookup with fbm for Art Nouveau, and the lead is the distance
  to the nearest Voronoi edge, `(d2 - d1) * 0.5`. Where three pieces meet
  (`d3 - d1` small) the came thickens, and a noise `pow(n, 6)` adds solder
  beads. On top sit analytic zones: a border band of alternating segments,
  a medallion (sunburst rings and spokes, star, quatrefoil, ringed cross,
  tree of life), rose windows as rings cut into sectors, Prairie as a BSP.
- **Colours are era palettes with weights.** Chartres: cobalt, lighter
  blue, ruby, red, gold, green, cream, weighted 3.0 down to 0.7. A hash of
  the piece id picks from the weighted list; a `clearBias` turns some
  pieces pale. Every window jitters the palette (hue drift, saturation,
  weight power) from its seed. Border segments alternate accent and clear.
- **Behind the glass is light, not a scene.** A sky by time of day (noon
  white, dawn orange, night blue, intensity from sun elevation) with a
  drifting fbm cloud shade. The glass colour times that radiance is the
  picture. Five glass textures (antique mottle, seedy bubbles, cathedral
  ripple, reamy streaks, hammered) vary thickness per piece and bend the
  sky lookup. Glass darkens within 0.045 units of the lead. The came is
  shaded as a round rod. Then bloom over 0.8, ACES, gamma, vignette, grain.
- Its full scene also has dust shafts, floor caustics, a stone wall with
  spill and bounce, a chapel camera, and a day cycle. We skipped those.

Our port lives next to the glass block: `stained-shaders.ts` (one pass
plus a quarter-size bloom buffer), `stained-look.ts` (knobs, palettes incl.
a Trilorah green-and-gold one, a Randomize roll), `stained-renderer.ts`,
`StainedGlass.tsx`. Differences from the reference: the field is a
jittered-grid Voronoi (9 taps) with a share of cells cut again for size
variety, instead of a 1000-site loop; palette hex is properly linearised
(`pow 2.2`), which is what gives deep cobalt and ruby instead of pastel;
bloom is full on the stone and nearly off over the glass so the came stays
dark. Clouds drift only while on screen; reduced motion holds one frame.

URL hooks for screenshots: `?panel=0&still=1&stained={"form":"rose",
"palette":"vespers","hour":19.2,"seed":42}`; forms lancet, rose, rect;
motifs none, sunburst, quatrefoil.

What we would still add for "actual": dust shafts and a floor pool need a
3D room, so they belong to a page that commits to a chapel scene; the day
cycle is one slider animation; a photo or verse "behind" the glass does not
read, light does.

## Merged: colour in the blocks (2026-11-23, later)

The owner wanted the glass-block wall carrying the stained-glass colour,
and then asked to keep the originals too. The lab now has three benches:
1) the clear glass block, 2) the stained-glass window, 3) "Stained glass
block", the merge (defaults in COLOURED_LOOK). Two hooks join them:

- **Scene "Stained glass light"** (now the default): the stained shader
  renders once with `form: 'fill'` (whole plane is glass, a new form), big
  pieces, thin lead, bright early-afternoon sky, onto a canvas that becomes
  the environment behind the blocks.
- **"Coloured glass" panel folder**: `colour` picks an era palette
  (chartres, vespers, tiffany, grisaille, trilorah, or clear) and each
  block multiplies its interior by one linearised pane colour;
  `colourAmount` fades it in.

Backdrop tuning that mattered: pieces 4, lead 0.7, texture 0.3, hour 13.5,
cloud 0.15 — a heavier backdrop window reads as black smears through the
blocks' refraction. Block defaults eased to distortion 0.22,
backDistortion 0.07 for the same reason.

## Glass art generator (2026-11-23, third bench)

The owner replaced the coloured-blocks merge with a poster generator in
the stained-glass material: long bars, exactly one triangle, circles, a box
or two, hairlines, sometimes a striped panel, after Bauhaus and mid-century
prints and Prairie leaded glass. The brief: random, reusable for blog
covers, copy as JSON, download as PNG. No model: it is maths.

- `art-compose.ts`: any text hashes to a seed, a reproducible stream places
  the shapes around an anchor a little off centre; mirror mode twins the
  off-axis shapes and keeps the triangle and the big circle on the axis.
  Eight drafts per seed are scored (coverage near 46 percent, some overlap,
  painted mass near the centre, triangle not buried) and the best wins.
  The output is a plain shape list, so a saved JSON renders exactly later.
- `art-shaders.ts`: shapes arrive in a float data texture; each glass shape
  multiplies its linearised colour into the transmittance (overlaps mix like
  stacked glass), thickness varies with the five glass textures, edges
  darken a little, hairlines and dots are ink, a striped panel is fine ink
  lines. Light behind is the shared sky (uSun 0.5 keeps the paper cream).
- `GlassArt.tsx`: `<GlassArt seed={slug} aspect={16/9} palette="bauhaus" />`
  or `piece={savedPiece}`. `art-look.ts` has the material knobs and the
  aspect presets.
- Shared GLSL moved to `glass-glsl.ts` (noise, glass textures, sky, ACES);
  the stained window imports it too.

Screenshots: `?panel=0&still=1&art=<seed>&aspect=3:4&palette=bauhaus`,
selector `#art .glass-stage`.

Owner's second pass ("less clumsy, take the edges, breathe"): fewer shapes
(2 to 4 bars, usually one box, 1 to 3 lines), positions snap to thirds,
most bars run off an edge or straight through, half the boxes sit flush to
an edge, the triangle takes a corner half the time, the big circle may be
cut by an edge, hairlines go edge to edge, dots string along a line. The
scorer now targets 40 percent coverage, punishes triple stacks hard, and
wants the painted spread to reach 90 percent of both axes and touch three
edges. Default texture eased to 0.5.

Third pass: formats cut to 3:2 landscape and 2:3 portrait only. A seeded
photo can wash in behind the panes (`photoSeed`, `photoAmount` on GlassArt;
"Image behind" folder in the panel, default presence 0.2). The photo is an
800px WebP from picsum.photos, cover-fitted, desaturated a little and mixed
into the paper's transmittance before any pane, so the panes still read as
glass over it. Shuffle rolls a new photo with the composition; "New image"
rolls only the photo. Only the seed text leaves the browser. The panel
keeps the last four applied states, so Undo steps back four times.
