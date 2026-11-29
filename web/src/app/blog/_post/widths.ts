/**
 * How far a block reaches. text = the reading column; wide = 80px past it on
 * each side; wider = 160px past it; full = edge to edge. Phones always get the
 * column width. Shared by server and browser components, so no 'use client'.
 */
export type BlockWidth = 'text' | 'wide' | 'wider' | 'full';
export const widthClass = (width: BlockWidth) => `post-w-${width}`;
