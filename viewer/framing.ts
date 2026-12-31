import type { ViewerEdge } from '../src/viewer-data.js';
import { type Box, union } from './edges.js';

/** Smallest scale in which titles are legible and screenshots recognisable. */
const READABLE = 0.7;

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
