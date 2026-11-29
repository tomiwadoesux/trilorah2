import { DITHER_FRAME_MS } from './ditherField';

// All visible patches share one clock; hidden/offscreen surfaces unsubscribe.
const painters = new Set<(time: number) => void>();
let frameMs = DITHER_FRAME_MS;
/** One frame rate for every dot surface (the dots lab and DOT_LOOK set it). */
export function setDitherFps(fps: number) {
  if (Number.isFinite(fps) && fps > 0) frameMs = 1_000 / fps;
}
let frame = 0;
let last = -Infinity;
function tick(time: number) {
  frame = 0;
  if (time - last >= frameMs) {
    last = time;
    painters.forEach(paint => paint(time));
  }
  if (painters.size) frame = requestAnimationFrame(tick);
}
export function subscribeDither(paint: (time: number) => void) {
  painters.add(paint);
  if (!frame) frame = requestAnimationFrame(tick);
  return () => {
    painters.delete(paint);
    if (!painters.size) {
      cancelAnimationFrame(frame);
      frame = 0;
      last = -Infinity;
    }
  };
}
