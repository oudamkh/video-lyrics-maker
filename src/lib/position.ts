/** Helpers for dragging lyrics around the preview. All values are fractions of the frame (0–1). */

export const SNAP_GUIDES = [0.5];
export const SNAP_THRESHOLD = 0.015;

/** Keep a box of the given fractional size entirely inside the frame, by its centre. */
export function clampCenter(center: number, size: number): number {
  const half = Math.min(size, 1) / 2;
  return Math.min(Math.max(center, half), 1 - half);
}

/** Pull a value onto a guide when it's within the threshold. */
export function snapTo(value: number, guides: number[] = SNAP_GUIDES, threshold = SNAP_THRESHOLD): { value: number; guide: number | null } {
  for (const g of guides) if (Math.abs(value - g) <= threshold) return { value: g, guide: g };
  return { value, guide: null };
}

export interface DragStart {
  pointerX: number;
  pointerY: number;
  posX: number;
  posY: number;
}

/**
 * New position for a drag: the start position plus the pointer's movement, as a fraction of the preview's
 * on-screen size, kept inside the frame and snapped to the centre lines (unless `free`).
 */
export function dragPosition(
  start: DragStart,
  pointer: { x: number; y: number },
  view: { width: number; height: number },
  box: { w: number; h: number },
  free = false,
) {
  const rawX = clampCenter(start.posX + (pointer.x - start.pointerX) / view.width, box.w);
  const rawY = clampCenter(start.posY + (pointer.y - start.pointerY) / view.height, box.h);
  const sx = free ? { value: rawX, guide: null } : snapTo(rawX);
  const sy = free ? { value: rawY, guide: null } : snapTo(rawY);
  return { posX: sx.value, posY: sy.value, guideX: sx.guide, guideY: sy.guide };
}
