/* Wheel zoom for the desk: how much one wheel event zooms, and the view that keeps the point under
   the pointer in place. The desk eases toward the target, so zooming feels soft. */

/** Zoom factor for one wheel event: a mouse notch zooms about 20%, a trackpad pinch step (small
    deltas with Ctrl) a few percent; Ctrl with a mouse notch is still a notch, not a jump. */
export function wheelFactor(e: { deltaY: number; deltaMode: number; ctrlKey: boolean }): number {
  const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
  const dy = e.deltaY * unit;
  const pinch = e.ctrlKey && Math.abs(dy) < 40;
  return Math.exp(-dy * (pinch ? 0.012 : 0.0019));
}

/** The viewport after zooming to `zoom` with the screen point (px, py) left over the same spot. */
export function zoomAround(v: { x: number; y: number; zoom: number }, zoom: number, px: number, py: number) {
  const k = zoom / v.zoom;
  return { x: px - (px - v.x) * k, y: py - (py - v.y) * k, zoom };
}
