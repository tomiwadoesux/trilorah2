import { strToU8, zipSync } from 'fflate';
import type { Layer, Orientation, Recipe } from './field/print';

export function printFile(recipe: Recipe, layer: Layer, sheets: Orientation[], sources: Record<Orientation, string>) {
  const stem = ['trilorah', recipe.layout, 'p' + recipe.variant, layer, recipe.path, recipe.axis,
    recipe.brand ? 'brand' : recipe.seed, 'v' + recipe.variation].join('-');
  const filename = (side: Orientation) => `${stem}-${side}.svg`;
  if (sheets.length === 1) {
    const side = sheets[0];
    return {
      name: filename(side),
      blob: new Blob([sources[side]], { type: 'image/svg+xml;charset=utf-8' }),
    };
  }
  const files = Object.fromEntries(sheets.map(side => [filename(side), strToU8(sources[side])]));
  return {
    name: `${stem}-pair.zip`,
    blob: new Blob([zipSync(files, { level: 1 })], { type: 'application/zip' }),
  };
}
