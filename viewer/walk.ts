import type { ViewerEdge } from '../src/viewer-data.js';
import { edgeKinds } from './badges.js';

/** Exits of a node, grouped by kind. A kind without an exit is left out. */
export function exitsByKind(edges: ViewerEdge[], id: string): { kind: ViewerEdge['kind']; exits: ViewerEdge[] }[] {
  const all = edges.filter(({ from }) => from === id);
  return (Object.keys(edgeKinds) as ViewerEdge['kind'][])
    .map((kind) => ({ kind, exits: all.filter((edge) => edge.kind === kind) }))
    .filter(({ exits }) => exits.length > 0);
}

/** How many nodes "Back" can return to after `next` is selected; a closed panel ends the walk. */
export function stepsAfter(steps: number, previous: string | undefined, next: string | undefined): number {
  return previous === undefined || next === undefined ? 0 : steps + 1;
}
