import type { ViewerEdge, ViewerState } from '../src/viewer-data.js';
import { type Box, union } from './edges.js';

/** Smallest scale in which the texts on the map are legible and screenshots recognisable. */
export const READABLE = 0.7;

/**
 * What to show of a flow: its start and as many of the next steps as fit in a readable size, or the whole flow when it
 * has no start. `scaleOf` is the scale in which a box fits into the canvas.
 */
export function flowFrame(
  start: string | undefined,
  flow: Box,
  cards: ReadonlyMap<string, { box: Box }>,
  edges: ViewerEdge[],
  scaleOf: (box: Box) => number,
): { box: Box; maxScale: number } {
  const card = cards.get(start ?? '');
  if (!card) return { box: flow, maxScale: 1 };
  let box = card.box;
  const path = [start];
  for (const step of path) {
    for (const { from, to, kind } of edges) {
      if (from !== step || kind !== 'main' || path.includes(to)) continue;
      const wider = union(box, cards.get(to)!.box);
      if (scaleOf(wider) < READABLE) continue;
      box = wider;
      path.push(to);
    }
  }
  // When no next step fits, the smaller scale leaves room for a part of it.
  return { box, maxScale: path.length > 1 ? 1 : READABLE };
}

/** The state that stands for a node on its card: the first one with an image, or else the first one. */
export function coverState(states: ViewerState[]): ViewerState | undefined {
  return states.find(({ image }) => image) ?? states[0];
}

/**
 * Boxes of titles that may be wider than their cards. A title stands at the top of its card, or at the nearest height
 * next to the card where it covers no other title, and does not reach out of `bounds` on the sides.
 */
export function titleBoxes(titles: { card: Box; width: number; height: number }[], bounds: Box): Box[] {
  const placed = new Map<object, Box>();
  for (const title of titles.toSorted((a, b) => a.card.x - b.card.x)) {
    const { card, width, height } = title;
    const x = Math.max(bounds.x, Math.min(bounds.x + bounds.width - width, card.x + (card.width - width) / 2));
    const step = height / 4;
    // Down to where the title hangs below the card, then up to where it stands above it.
    const down = Array.from({ length: Math.ceil(card.height / step) + 1 }, (_, index) => index * step);
    const boxes = [...down, -step, -2 * step, -3 * step, -height].map((offset) => ({ x, y: card.y + offset, width, height }));
    const covered = (box: Box) => [...placed.values()].reduce((sum, other) => sum + sharedArea(box, other), 0);
    placed.set(title, boxes.find((box) => covered(box) === 0) ?? boxes.reduce((a, b) => (covered(b) < covered(a) ? b : a)));
  }
  return titles.map((title) => placed.get(title)!);
}

function sharedArea(a: Box, b: Box): number {
  const width = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const height = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return Math.max(0, width) * Math.max(0, height);
}
