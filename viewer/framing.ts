import type { ViewerState } from '../src/viewer-data.js';
import { type Box, type Point, union } from './edges.js';

/** Smallest scale in which the texts on the map are legible and screenshots recognisable. */
export const READABLE = 0.7;

/**
 * What to show of a flow, given the boxes of its main path: the start and the next two steps in any size, and as many
 * further steps as fit in a readable one. A flow without a main path is shown whole. `scaleOf` is the scale in which a
 * box fits into the canvas.
 */
export function flowFrame(path: Box[], flow: Box, scaleOf: (box: Box) => number): Box {
  if (path.length === 0) return flow;
  let frame = path.slice(0, 3).reduce(union);
  for (const step of path.slice(3)) {
    const wider = union(frame, step);
    if (scaleOf(wider) < READABLE) break;
    frame = wider;
  }
  return frame;
}

/** Id of the flow at a point of the map, or of the nearest one. */
export function flowAt({ x, y }: Point, flows: ReadonlyMap<string, Box>): string | undefined {
  const distance = (box: Box) =>
    Math.hypot(Math.max(box.x - x, 0, x - box.x - box.width), Math.max(box.y - y, 0, y - box.y - box.height));
  return [...flows].sort(([, a], [, b]) => distance(a) - distance(b))[0]?.[0];
}

/** The state that stands for a node on its card: the first one with an image, or else the first one. */
export function coverState(states: ViewerState[]): ViewerState | undefined {
  return states.find(({ image }) => image) ?? states[0];
}

/**
 * Boxes of titles that may be wider than their cards. A title stands at the top of its card, or at the nearest height
 * next to the card where it covers no other title and nothing `taken`, and does not reach out of `bounds` on the sides.
 * `reach` is how many times its own height it may stand away from the card when there is no such place next to it.
 */
export function titleBoxes(
  titles: { card: Box; width: number; height: number }[],
  bounds: Box,
  taken: Box[] = [],
  reach = 0,
): Box[] {
  const placed = new Map<object, Box>();
  for (const title of titles.toSorted((a, b) => a.card.x - b.card.x)) {
    const { card, width, height } = title;
    const x = Math.max(bounds.x, Math.min(bounds.x + bounds.width - width, card.x + (card.width - width) / 2));
    const step = height / 4;
    // Down to where the title hangs below the card, then up to where it stands above it.
    const down = Array.from({ length: Math.ceil(card.height / step) + 1 }, (_, index) => index * step);
    const away = Array.from({ length: reach * 4 }, (_, index) => (index + 1) * step);
    const offsets = [
      ...[...down, -step, -2 * step, -3 * step, -height],
      ...away.flatMap((distance) => [card.height + distance, -height - distance]),
    ];
    const boxes = offsets.map((offset) => ({ x, y: card.y + offset, width, height }));
    const covered = (box: Box) => [...taken, ...placed.values()].reduce((sum, other) => sum + sharedArea(box, other), 0);
    placed.set(title, boxes.find((box) => covered(box) === 0) ?? boxes.reduce((a, b) => (covered(b) < covered(a) ? b : a)));
  }
  return titles.map((title) => placed.get(title)!);
}

/** Whether any two of the boxes cover each other. */
export function collide(boxes: Box[]): boolean {
  return boxes.some((box, index) => boxes.slice(index + 1).some((other) => sharedArea(box, other) > 0));
}

function sharedArea(a: Box, b: Box): number {
  const width = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const height = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return Math.max(0, width) * Math.max(0, height);
}
