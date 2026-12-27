#!/usr/bin/env node
/**
 * Prints one Nubo icon as the SVG the canvas parts use, for pasting into a part.
 *
 *   node design/studio-canvas/icon.mjs CircleQuestion 18 help
 *   node design/studio-canvas/icon.mjs Bookmark 17 bookmark --duo
 *
 * Arguments: the Nubo name, the size in px (18 if left out), and the semantic
 * name the stylesheet may size it by (data-icon; optional). --duo gives the
 * selected (Duo) drawing. docs/ICONS.md: Line unselected, Duo selected.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const duo = process.argv.includes('--duo');
const [name, size = '18', semantic] = args;
const pack = await import(duo ? '@nubo-icons/react/duo' : '@nubo-icons/react');
const Comp = pack[name];
if (!Comp) {
  console.error(`No Nubo icon called ${name}. Close matches: ${Object.keys(pack).filter((k) => !k.endsWith('Icon') && k.toLowerCase().includes(String(name).toLowerCase().slice(0, 4))).join(', ') || 'none'}`);
  process.exit(1);
}
process.stdout.write(renderToStaticMarkup(createElement(Comp, { size: Number(size), ...(semantic ? { 'data-icon': semantic } : {}) })));
