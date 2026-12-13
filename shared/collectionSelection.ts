/** Always work in the order the operator sees, even after an additive selection. */
export function selectionRange(keys: readonly string[], anchor: string | null, target: string): string[] {
  const end = keys.indexOf(target);
  if (end < 0) return [];
  const start = anchor ? keys.indexOf(anchor) : -1;
  return start < 0 ? [target] : keys.slice(Math.min(start, end), Math.max(start, end) + 1);
}

export interface SelectionBox { left: number; top: number; width: number; height: number }

export function intersects(box: SelectionBox, card: SelectionBox) {
  return card.left < box.left + box.width && card.left + card.width > box.left &&
    card.top < box.top + box.height && card.top + card.height > box.top;
}
