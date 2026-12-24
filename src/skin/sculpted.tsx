import { useLayoutEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import './sculpted.css';

/*
 * The sculpted chassis: the whole main window as one moulded piece of satin
 * metal with glass set into it. The "jewelry" chassis for the main window
 * only; inner panels keep the machined title strips.
 *
 * Geometry is traced from the owner's reference (a 2000s media player
 * header) at its own size: a window 374px wide. Every number below is in
 * that window's pixels. The two ends (horns, ears, status glass, keys) keep
 * that size for any width; only the low middle of the top edge, the visor,
 * the title plate and the screen get longer. In effect a 9-slice, but drawn
 * as SVG from the measured width and height so no curve ever stretches.
 *
 * Light comes from the top left: the top and left edges roll into a near
 * white band, the right and bottom edges into a darker one. Glass is cut into
 * the body: a dark sage rim, shade under the top-left lip, a lit body lip on
 * the bottom-right. Colours are tokens in sculpted.css (satin / onyx).
 */

export type SculptedState = 'off' | 'listening' | 'catch' | 'live';

const REF_W = 374; // the reference window's width; d = W - REF_W is the stretch
const SCREEN_TOP = 64; // top of the screen opening
const RAIL = 14; // side and bottom rails below the ears
const MIN_H = 210;

function useSize<T extends HTMLElement>(fallback: [number, number]) {
  const ref = useRef<T>(null);
  const [size, setSize] = useState(fallback);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => {
      const r = el.getBoundingClientRect();
      setSize(s => (s[0] === Math.round(r.width) && s[1] === Math.round(r.height) ? s : [Math.round(r.width), Math.round(r.height)]));
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

/* every shape, from the window's width and height */
function shapes(W: number, H: number) {
  const d = W - REF_W;
  const r = (x: number) => W - x; // a point anchored to the right edge
  const topEdge =
    `M 0 ${H - 16} L 0 68 C 0 32 26 10 48 10 L 68 10 C 86 10 108 23 158 23 L ${158 + d} 23 ` +
    `C ${209 + d} 23 ${261 + d} 2 ${312 + d} 2 L ${320 + d} 2 C ${342 + d} 2 ${W} 16 ${W} 38 L ${W} ${H - 16}`;
  const outline = `${topEdge} Q ${W} ${H} ${W - 16} ${H} L 16 ${H} Q 0 ${H} 0 ${H - 16} Z`;
  const opening =
    `M 81 ${SCREEN_TOP} L ${r(69)} ${SCREEN_TOP} C ${r(58)} ${SCREEN_TOP} ${r(49)} 70 ${r(49)} 82 ` +
    `C ${r(49)} 98 ${r(RAIL)} 100 ${r(RAIL)} 122 L ${r(RAIL)} ${H - RAIL - 10} Q ${r(RAIL)} ${H - RAIL} ${r(RAIL + 10)} ${H - RAIL} ` +
    `L ${RAIL + 10} ${H - RAIL} Q ${RAIL} ${H - RAIL} ${RAIL} ${H - RAIL - 10} L ${RAIL} 122 C ${RAIL} 100 50 98 50 82 C 50 70 60 ${SCREEN_TOP} 81 ${SCREEN_TOP} Z`;
  // the visor is cut through the top edge: drawn past it, then clipped to the outline
  const visor = `M 74 -6 L ${r(114)} -6 L ${r(117)} 6 C ${r(125)} 20 ${r(131)} 31 ${r(152)} 38 L 95 37.5 C 89 37 84 30.5 81.5 22 C 80 17 78.5 10 77 -6 Z`;
  const plate = `M 74 39 L ${r(158)} 39 L ${r(172)} 56 Q ${r(173)} 57 ${r(175)} 57 L 77 57 Q 70 57 70 51 L 70 44 Q 70 39 74 39 Z`;
  const status =
    'M 43 22 C 54 22 65 25 64 34 C 64 40 62 43 57 46 C 51 49 44 51 41 56 C 38 61 36 68 35 74 ' +
    'C 34 78 31 80 26 80 C 20 80 15 77 14 71 C 13 58 14 46 20 38 C 26 30 33 22 43 22 Z';
  return { d, topEdge, outline, opening, visor, plate, status, screw: [r(146), 28] as const };
}

/* gradients that read the material tokens, and the blurs */
function Defs({ uid, h = 60, w = 60 }: { uid: string; h?: number; w?: number }) {
  const stop = (offset: string, v: string) => <stop offset={offset} style={{ stopColor: `var(${v})` }} />;
  const glassGrad = (name: string, p: string) => (
    <linearGradient id={`${uid}-${name}`} x1="0" y1="0" x2="0.35" y2="1">
      {stop('0', `${p}-top`)}
      {stop('0.35', `${p}-mid`)}
      {stop('0.75', `${p}-bright`)}
      {stop('1', `${p}-low`)}
    </linearGradient>
  );
  return (
    <defs>
      <linearGradient id={`${uid}-bodyfill`} x1="0" y1="0" x2="0" y2={h} gradientUnits="userSpaceOnUse">
        {stop('0', '--sc-body-hi')}
        {stop(String(Math.min(0.6, 70 / h)), '--sc-body')}
        {stop('1', '--sc-body-low')}
      </linearGradient>
      {/* the top highlight fades out where the edge turns down the sides; the flank light lives only on the left */}
      <linearGradient id={`${uid}-crown`} x1="0" y1="0" x2={w} y2="0" gradientUnits="userSpaceOnUse">
        <stop offset="0" style={{ stopColor: 'var(--sc-roll-light)', stopOpacity: 0 }} />
        <stop offset={String(12 / w)} style={{ stopColor: 'var(--sc-roll-light)', stopOpacity: 1 }} />
        <stop offset={String(1 - 18 / w)} style={{ stopColor: 'var(--sc-roll-light)', stopOpacity: 1 }} />
        <stop offset={String(1 - 6 / w)} style={{ stopColor: 'var(--sc-roll-light)', stopOpacity: 0 }} />
      </linearGradient>
      <linearGradient id={`${uid}-flank`} x1="0" y1="0" x2={w} y2="0" gradientUnits="userSpaceOnUse">
        <stop offset={String(20 / w)} style={{ stopColor: 'var(--sc-roll-light)', stopOpacity: 1 }} />
        <stop offset={String(34 / w)} style={{ stopColor: 'var(--sc-roll-light)', stopOpacity: 0 }} />
      </linearGradient>
      {glassGrad('glass', '--sc-glass')}
      {glassGrad('lit', '--sc-lit')}
      <linearGradient id={`${uid}-visor`} x1="0" y1="0" x2="0" y2="1">
        {stop('0', '--sc-visor-top')}
        {stop('0.5', '--sc-visor-mid')}
        {stop('1', '--sc-visor-low')}
      </linearGradient>
      <radialGradient id={`${uid}-spec`} cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" style={{ stopColor: 'var(--sc-spec)', stopOpacity: 0.9 }} />
        <stop offset="1" style={{ stopColor: 'var(--sc-spec)', stopOpacity: 0 }} />
      </radialGradient>
      <filter id={`${uid}-b3`} x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="2.6" /></filter>
      <filter id={`${uid}-b2`} x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="1.6" /></filter>
      <filter id={`${uid}-b1`} x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.1" /></filter>
      <filter id={`${uid}-b05`} x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="0.5" /></filter>
    </defs>
  );
}

/* one piece of glass cut into the body */
function Glass({ uid, name, d, fill = 'glass', spec, clip, children }: {
  uid: string; name: string; d: string; fill?: 'glass' | 'lit' | 'visor';
  spec?: [number, number, number, number]; clip?: string; children?: ReactNode;
}) {
  const id = `${uid}-clip-${name}`;
  return (
    <g className="sc-glass" clipPath={clip ? `url(#${clip})` : undefined}>
      <clipPath id={id}><path d={d} /></clipPath>
      {/* the body's lip on the bottom-right of the cut faces the light */}
      <path d={d} transform="translate(0.9 1.3)" fill="none" stroke="var(--sc-lip)" strokeWidth="1.8" />
      <path className="sc-glass__fill" d={d} fill={`url(#${uid}-${fill})`} />
      <g clipPath={`url(#${id})`}>
        {/* shade under the top-left lip of the cut */}
        <path d={d} transform="translate(1.8 2.4)" fill="none" stroke="var(--sc-glass-shade)" strokeWidth="5" filter={`url(#${uid}-b1)`} />
        {/* light through the glass gathers along the bottom-right inside edge */}
        <path d={d} transform="translate(-1.6 -2)" fill="none" stroke="var(--sc-caustic)" strokeWidth="2.4" filter={`url(#${uid}-b1)`} />
        {spec ? <ellipse className="sc-glass__spec" cx={spec[0]} cy={spec[1]} rx={spec[2]} ry={spec[3]} fill={`url(#${uid}-spec)`} /> : null}
        {children}
      </g>
      <path className="sc-glass__rim" d={d} fill="none" stroke="var(--sc-glass-rim)" strokeWidth="2.1" />
    </g>
  );
}

export function SculptedWindow({ title, material, state = 'off', children, minWidth = REF_W }: {
  title: string; material: 'satin' | 'onyx'; state?: SculptedState; children?: ReactNode; minWidth?: number;
}) {
  const uid = useId().replace(/:/g, '');
  const [ref, [mw, mh]] = useSize<HTMLDivElement>([760, 260]);
  const W = Math.max(minWidth, mw);
  const H = Math.max(MIN_H, mh);
  const s = shapes(W, H);
  const lit = state !== 'off';
  const bodyClip = `${uid}-body`;

  return (
    <div ref={ref} className="sc-window" data-material={material} data-state={state} style={{ minWidth, minHeight: MIN_H }}>
      <div className="sc-screen" style={{ margin: `${SCREEN_TOP}px ${RAIL}px ${RAIL}px` }}>{children}</div>

      <svg className="sc-chrome" width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden>
        <Defs uid={uid} h={H} w={W} />
        <clipPath id={bodyClip}><path d={`${s.outline} ${s.opening}`} clipRule="evenodd" /></clipPath>
        <clipPath id={`${uid}-outline`}><path d={s.outline} /></clipPath>
        <clipPath id={`${uid}-hole`}><path d={s.opening} /></clipPath>

        {/* the body, with the screen opening cut out */}
        <path d={`${s.outline} ${s.opening}`} fillRule="evenodd" fill={`url(#${uid}-bodyfill)`} />
        <g clipPath={`url(#${bodyClip})`}>
          {/* the edge rolls away all round: a few pixels of falloff just inside the outline */}
          <path d={s.outline} fill="none" stroke="var(--sc-roll-dark)" strokeWidth="9" opacity="0.65" filter={`url(#${uid}-b2)`} />
          {/* lit from above: a broad white band 8 or 9px under the top edge */}
          <path d={s.topEdge} transform="translate(0 8.5)" fill="none" stroke={`url(#${uid}-crown)`} strokeWidth="6" filter={`url(#${uid}-b2)`} />
          {/* the left flank catches less: a dimmer band further in */}
          <path d={s.outline} transform="translate(9.5 2)" fill="none" stroke={`url(#${uid}-flank)`} strokeWidth="4" opacity="0.6" filter={`url(#${uid}-b2)`} />
          {/* the right and bottom edges turn away into shade */}
          <path d={s.outline} transform="translate(-4 -3)" fill="none" stroke="var(--sc-roll-dark)" strokeWidth="6" filter={`url(#${uid}-b2)`} />
        </g>
        <path d={s.outline} fill="none" stroke="var(--sc-edge)" strokeWidth="2.4" clipPath={`url(#${uid}-outline)`} />

        {/* the screen sits in a recess: a dark sage bezel inside the opening */}
        <g clipPath={`url(#${uid}-hole)`}>
          <path d={s.opening} transform="translate(0 11)" fill="none" stroke="rgba(0,0,0,0.55)" strokeWidth="8" filter={`url(#${uid}-b3)`} />
          <path d={s.opening} fill="none" stroke="var(--sc-bezel)" strokeWidth="16" />
          <path d={s.opening} fill="none" stroke="var(--sc-bezel-hi)" strokeWidth="3" />
        </g>
        <path d={s.opening} transform="translate(0 -1)" fill="none" stroke="var(--sc-edge)" strokeWidth="0.8" opacity="0.6" />

        {/* the visor is cut through the top edge, so it is clipped to the outline */}
        <Glass uid={uid} name="visor" d={s.visor} fill="visor" clip={`${uid}-outline`}>
          {/* shade just under the top edge, then a streak that follows the edge's curve */}
          <path d={s.topEdge} transform="translate(0 1)" fill="none" stroke="var(--sc-glass-shade)" strokeWidth="6" opacity="0.9" filter={`url(#${uid}-b1)`} />
          <path d={s.topEdge} transform="translate(0 8)" fill="none" stroke="var(--sc-streak)" strokeWidth="3" filter={`url(#${uid}-b1)`} />
        </Glass>
        <g className="sc-screw">
          {/* a small recessed screw: dark seat, lit lower lip, a point of light on the head */}
          <circle cx={s.screw[0] + 0.5} cy={s.screw[1] + 0.7} r="3.6" fill="var(--sc-lip)" opacity="0.8" />
          <circle cx={s.screw[0]} cy={s.screw[1]} r="3.5" fill="var(--sc-glass-rim)" />
          <circle cx={s.screw[0]} cy={s.screw[1]} r="2.3" fill="var(--sc-glass-shade)" />
          <circle cx={s.screw[0] - 0.5} cy={s.screw[1] - 0.6} r="1" fill="var(--sc-roll-light)" opacity="0.75" />
        </g>

        <Glass uid={uid} name="plate" d={s.plate}>
          <text x={78} y={52.6} className="sc-plate__text" transform={`translate(78 0) scale(0.84 1) translate(-78 0)`}>{title}</text>
        </Glass>

        <g className="sc-status">
          <Glass uid={uid} name="status" d={s.status} fill={lit ? 'lit' : 'glass'} spec={[44, 31, 15, 6]} />
        </g>
      </svg>

      <SculptedKey kind="min" box={[W - 127, 33, 28, 18]} />
      <SculptedKey kind="max" box={[W - 92, 20, 25, 25]} />
      <SculptedKey kind="close" box={[W - 58, 17, 48, 58]} />
    </div>
  );
}

/* the window keys are glass too: a real button holding its own small drawing, clipped to the glass */
const KEY_SHAPE = {
  min: 'M 9 1 H 19 A 8 8 0 0 1 19 17 H 9 A 8 8 0 0 1 9 1 Z',
  max: 'M 12.5 0.6 A 11.9 11.9 0 1 1 12.49 0.6 Z',
  close: 'M 14 0 C 28 0 38 7 42 17 C 46 26 48 35 46 45 C 45 53 40 57 31 57 C 24 57 20 54 20 48 C 20 40 15 33 9 29 C 3 25 0 19 1 11 C 2 4 7 0 14 0 Z',
};
const KEY_SPEC: Record<keyof typeof KEY_SHAPE, [number, number, number, number]> = {
  min: [12, 5.5, 8, 3],
  max: [11, 8, 7, 4],
  close: [17, 9, 11, 5],
};
const KEY_LABEL = { min: 'Minimize', max: 'Maximize', close: 'Close' };

function SculptedKey({ kind, box }: { kind: keyof typeof KEY_SHAPE; box: [number, number, number, number] }) {
  const uid = useId().replace(/:/g, '');
  const [x, y, w, h] = box;
  const shape = KEY_SHAPE[kind];
  const style: CSSProperties = { left: x, top: y, width: w, height: h };
  return (
    <button type="button" className="sc-key" data-kind={kind} aria-label={KEY_LABEL[kind]} title={KEY_LABEL[kind]} style={style}>
      <svg width={w + 4} height={h + 4} viewBox={`-2 -2 ${w + 4} ${h + 4}`} aria-hidden>
        <Defs uid={uid} />
        <Glass uid={uid} name="g" d={shape} spec={KEY_SPEC[kind]} />
        <g className="sc-key__glyph">
          {kind === 'min' ? <rect x="7.8" y="7.9" width="12.4" height="2.3" rx="1" /> : null}
          {kind === 'max' ? <rect x="8.2" y="8.2" width="8.6" height="8.6" rx="1.4" fill="none" strokeWidth="1.6" /> : null}
          {kind === 'close' ? <path d="M 21 20.5 l 10 10 M 31 20.5 l -10 10" fill="none" strokeWidth="1.9" strokeLinecap="round" /> : null}
        </g>
      </svg>
      {/* the hit area is the glass, not the box */}
      <span className="sc-key__hit" style={{ clipPath: `path('${shape}')` }} />
    </button>
  );
}
