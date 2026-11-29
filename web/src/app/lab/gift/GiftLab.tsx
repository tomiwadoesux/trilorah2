'use client';

/*
 * Gift lab — a practice bench for the gift illustration.
 * Three takes live here: nubo's flat fill icon, an isometric SVG, and the
 * real three.js gift drawn as a 2D cartoon (floating, slowly turning).
 */

import { Gift } from '@nubo-icons/react/fill';
import { Gift3D } from '@/components/gift/Gift3D';
import { NavGift } from '@/components/gift/NavGift';
import './gift-lab.css';

/*
 * The gift as a 3D-looking isometric drawing, still flat SVG.
 * Geometry comes from one projection: a point (a, b, c) in box space maps to
 * x = (a − b) · 0.866, y = (a + b) · 0.5 − c, so every face, ribbon band and
 * even the bow (sheared onto the top plane with a matrix) share one grid.
 * Like the flat fill icon, the ribbon is negative space: background-coloured
 * bands carved over the solid faces.
 */
function GiftIso({ size = 300 }: { size?: number }) {
  return (
    <svg viewBox="0 0 240 260" width={size} height={size * (260 / 240)} aria-hidden="true" className="gift-iso">
      {/* Solid faces: top diamond + two visible sides, rounded by their own stroke. */}
      <g fill="currentColor" stroke="currentColor" strokeWidth="12" strokeLinejoin="round">
        <polygon points="120,20 224,80 120,140 16,80" />
        <polygon points="16,80 120,140 120,220 16,160" />
        <polygon points="224,80 120,140 120,220 224,160" />
      </g>
      {/* Carved gaps: ribbon bands, lid line and face edges, in the page colour. */}
      <g fill="var(--gift-bg, #0d0e10)" stroke="var(--gift-bg, #0d0e10)" strokeWidth="5" strokeLinejoin="round">
        {/* Ribbon across the top, both directions. */}
        <polygon points="78.4,44 182.4,104 161.6,116 57.6,56" />
        <polygon points="161.6,44 182.4,56 78.4,116 57.6,104" />
        {/* Ribbon down the two faces. */}
        <polygon points="57.6,104 78.4,116 78.4,196 57.6,184" />
        <polygon points="161.6,116 182.4,104 182.4,184 161.6,196" />
        {/* Lid gap around both faces. */}
        <polygon points="16,98 120,158 120,170 16,110" />
        <polygon points="224,98 120,158 120,170 224,110" />
      </g>
      {/* Face edges, so the three planes read separately. */}
      <g stroke="var(--gift-bg, #0d0e10)" strokeWidth="6" strokeLinecap="round">
        <line x1="16" y1="80" x2="120" y2="140" />
        <line x1="224" y1="80" x2="120" y2="140" />
        <line x1="120" y1="140" x2="120" y2="220" />
      </g>
      {/* Bow: the flat loops sheared onto the top plane by the same projection. */}
      <g transform="matrix(0.866 0.5 -0.866 0.5 120 78)">
        <g fill="currentColor" stroke="var(--gift-bg, #0d0e10)" strokeWidth="6" strokeLinejoin="round">
          <path d="M0 0 C -18 -30, -52 -34, -55 -15 C -58 4, -22 8, 0 0 Z" />
          <path d="M0 0 C 18 -30, 52 -34, 55 -15 C 58 4, 22 8, 0 0 Z" />
          <circle r="10" />
        </g>
      </g>
    </svg>
  );
}

export function GiftLab() {
  return (
    <main className="gift-lab">
      <header className="gift-lab-head">
        <h1>Gift lab</h1>
        <p>The three.js gift from gift-box.glb, drawn like a 2D cartoon: flat fills, ink outlines and hatched black-and-white shadows. It floats and turns about once every 20 seconds. The SVG takes sit below for comparison.</p>
      </header>

      <div className="gift-stage gift-stage-3d">
        <Gift3D size={420} />
      </div>

      {/* The nav icon (Support link) at real size on both grounds, and blown up 6× to inspect. */}
      <div className="gift-icon-bench">
        <span className="gift-icon-chip gift-icon-chip-dark" data-theme="dark"><NavGift box={20} canvas={34} />Support</span>
        <span className="gift-icon-chip gift-icon-chip-light" data-theme="light"><NavGift box={20} canvas={34} />Support</span>
        <span className="gift-icon-zoom"><Gift3D size={32} look="icon" shadowInk="#e8e8e4" /></span>
      </div>

      <div className="gift-stage gift-stage-refs">
        <GiftIso size={160} />
        <Gift size={96} aria-hidden="true" className="gift-flat-ref" />
      </div>

      <p className="gift-lab-note">Internal practice page.</p>
    </main>
  );
}
