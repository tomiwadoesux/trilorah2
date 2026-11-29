'use client';

import { useEffect, useRef, useState } from 'react';
import type GUI from 'lil-gui';
import { WEBSITE_DOT_LOOK } from '@/components/dots/websiteLook';
// The app's own component, drawn with the website's look rather than the app's.
import { DitheredPatches } from '../../../../../src/design/screens/DitheredPatches';
import type { DotLook } from '../../../../../src/design/screens/dotLook';
import './dots-lab.css';

const ORDERS = { 'Heart, then flower': 'alternate', 'Heart only': 'heart', 'Flower only': 'flower' };

/** What the panel edits, in the units it shows (seconds rather than milliseconds). */
function panelState(look: DotLook) {
  const b = look.burst;
  return {
    spacing: look.spacing,
    rippleSize: b.rippleSize,
    rippleBrightness: b.rippleBrightness,
    rippleLength: b.rippleMs / 1000,
    rippleClear: b.rippleClearMs / 1000,
    rippleLine: b.rippleLine,
    rippleInner: b.rippleInner,
    rippleSolo: b.rippleSolo,
    rippleGreen: b.rippleGreen || '#8fd3c0',
    rippleYellow: b.rippleYellow || '#e4d87a',
    rippleColor: b.rippleColor,
    clicks: b.clicks,
    window: b.windowMs / 1000,
    reset: b.resetMs / 1000,
    order: b.order,
    color: b.color,
    size: b.size,
    heartRings: b.heartRings,
    flowerRings: b.flowerRings,
    gap: b.ringGapMs / 1000,
    ring: b.ringMs / 1000,
    lineWidth: b.lineWidth,
    brightness: b.brightness,
    dotsTint: b.dotsTint,
    dotsSpeed: b.dotsSpeed,
  };
}
type PanelState = ReturnType<typeof panelState>;

function lookFrom(base: DotLook, s: PanelState): DotLook {
  return {
    ...base,
    spacing: s.spacing,
    burst: {
      ...base.burst,
      rippleSize: s.rippleSize,
      rippleBrightness: s.rippleBrightness,
      rippleMs: Math.round(s.rippleLength * 1000),
      rippleClearMs: Math.round(s.rippleClear * 1000),
      rippleLine: s.rippleLine,
      rippleInner: s.rippleInner,
      rippleSolo: s.rippleSolo,
      rippleGreen: s.rippleGreen,
      rippleYellow: s.rippleYellow,
      rippleColor: s.rippleColor,
      clicks: s.clicks,
      windowMs: Math.round(s.window * 1000),
      resetMs: Math.round(s.reset * 1000),
      order: s.order,
      color: s.color,
      size: s.size,
      heartRings: s.heartRings,
      flowerRings: s.flowerRings,
      ringGapMs: Math.round(s.gap * 1000),
      ringMs: Math.round(s.ring * 1000),
      lineWidth: s.lineWidth,
      brightness: s.brightness,
      dotsTint: s.dotsTint,
      dotsSpeed: s.dotsSpeed,
    },
  };
}

export function DotsLab() {
  const [look, setLook] = useState<DotLook>(WEBSITE_DOT_LOOK);
  const panelHost = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLElement>(null);

  useEffect(() => {
    const host = panelHost.current;
    if (!host) return;
    let gui: GUI | null = null;
    let cancelled = false;
    import('lil-gui').then(({ default: GUIClass }) => {
      if (cancelled) return;
      const state = panelState(WEBSITE_DOT_LOOK);
      const current = () => lookFrom(WEBSITE_DOT_LOOK, state);
      const g = new GUIClass({ title: 'Clicks', container: host, width: 300 });
      gui = g;

      g.add(state, 'spacing', 3, 20, 0.25).name('Dot spacing (px)');

      const click = g.addFolder('Single click');
      click.add(state, 'rippleSize', 40, 600, 1).name('Ripple size (px)');
      click.add(state, 'rippleBrightness', 0, 1, 0.01).name('Ripple brightness');
      click.add(state, 'rippleLength', 0.3, 6, 0.05).name('Ripple keeps growing for (s)');
      click.add(state, 'rippleLine', 0.2, 3, 0.05).name('Line thickness (×)');
      click.add(state, 'rippleInner', 0, 1, 0.01).name('Inner rings and fill');
      click.add(state, 'rippleSolo').name('One shape at a time');
      click.addColor(state, 'rippleGreen').name('Green');
      click.addColor(state, 'rippleYellow').name('Yellow');
      click.add(state, 'rippleColor', 0.5, 4, 0.05).name('Colour strength on lit dots');

      const trigger = g.addFolder('Setting it off');
      trigger.add(state, 'clicks', 2, 20, 1).name('Clicks needed');
      trigger.add(state, 'window', 0.2, 5, 0.05).name('Time allowed (s)');
      trigger.add(state, 'reset', 0.1, 3, 0.05).name('Pause that resets (s)');
      trigger.add(state, 'order', ORDERS).name('Order');
      trigger.add(state, 'rippleClear', 0, 2, 0.05).name('Ripples fade out over (s, 0 = off)');

      const shape = g.addFolder('The shape');
      shape.addColor(state, 'color').name('Colour');
      shape.add(state, 'size', 20, 600, 1).name('Size (px)');
      shape.add(state, 'heartRings', 1, 16, 1).name('Heart rings');
      shape.add(state, 'flowerRings', 1, 16, 1).name('Flower rings');
      shape.add(state, 'gap', 0, 2, 0.05).name('Gap between rings (s)');
      shape.add(state, 'ring', 0.1, 4, 0.05).name('Each ring lasts (s)');
      shape.add(state, 'lineWidth', 1, 40, 0.5).name('Line thickness (px)');
      shape.add(state, 'brightness', 0, 1, 0.01).name('Brightness');

      const others = g.addFolder('Other dots while it plays');
      others.add(state, 'dotsTint', 0, 1, 0.01).name('Take its colour');
      others.add(state, 'dotsSpeed', 1, 8, 0.05).name('Speed-up (×)');

      g.onChange(() => setLook(current()));

      g.add({ play: () => {
        const card = stage.current;
        if (!card) return;
        const rect = card.getBoundingClientRect();
        const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
        const clicks = Math.round(state.clicks);
        // Fast enough to land inside both the time allowed and the reset pause.
        const gap = Math.max(16, Math.min(80, (state.window * 1000 * 0.8) / clicks, state.reset * 1000 * 0.8));
        for (let i = 0; i < clicks; i++) {
          window.setTimeout(() => card.dispatchEvent(new PointerEvent('pointerdown', {
            clientX: x, clientY: y, button: 0, isPrimary: true, pointerType: 'mouse', bubbles: true,
          })), i * gap);
        }
      } }, 'play').name('Play it on the card');
      g.add({ reset: () => {
        Object.assign(state, panelState(WEBSITE_DOT_LOOK));
        g.controllersRecursive().forEach(c => c.updateDisplay());
        setLook(current());
      } }, 'reset').name('Reset to the saved look');
      g.add({ copy: () => { void navigator.clipboard?.writeText(JSON.stringify(current(), null, 2)); } }, 'copy').name('Copy settings');
      const save = g.add({ save: async () => {
        save.name('Saving…');
        try {
          const response = await fetch('/api/dev/dot-look', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(current()),
          });
          save.name(response.ok ? 'Saved ✓' : 'Save failed: only works on the local dev server');
        } catch {
          save.name('Save failed: only works on the local dev server');
        }
        window.setTimeout(() => { if (!cancelled) save.name('Save to website'); }, 2400);
      } }, 'save').name('Save to website');
    });
    return () => { cancelled = true; gui?.destroy(); };
  }, []);

  return (
    <main className="dots-lab">
      <div ref={panelHost} className="dots-panel" />
      <header className="dots-lab-head">
        <h1>Dots lab</h1>
        <p>The website&rsquo;s dot patches. Click fast on the card, or press Play, to see the heart and the flower. Save to website keeps your settings; the desktop app is not affected.</p>
      </header>

      <section ref={stage} className="dots-stage tri-dotted-surface tri-empty-surface">
        <DitheredPatches look={look} />
      </section>

      <p className="dots-lab-note">If your computer is set to reduce motion, the dots hold still and ignore clicks.</p>
    </main>
  );
}
