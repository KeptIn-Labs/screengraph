import type { ViewerEdge, ViewerNode } from '../src/viewer-data.js';
import { edgeKinds } from './badges.js';

/** Exits of a node, grouped by kind. A kind without an exit is left out. */
export function exitsByKind(edges: ViewerEdge[], id: string): { kind: ViewerEdge['kind']; exits: ViewerEdge[] }[] {
  const all = edges.filter(({ from }) => from === id);
  return edgeKinds
    .map((kind) => ({ kind, exits: all.filter((edge) => edge.kind === kind) }))
    .filter(({ exits }) => exits.length > 0);
}

/**
 * Ids of the nodes along the main edges from the start of a flow; none for a flow without a start. Where the path
 * branches, it stays in the flow if it can and passes by a node that leads nowhere; then the first edge decides.
 */
export function mainPath(start: string | undefined, nodes: Pick<ViewerNode, 'id' | 'flow'>[], edges: ViewerEdge[]): string[] {
  const flowOf = new Map(nodes.map(({ id, flow }) => [id, flow]));
  if (start === undefined || !flowOf.has(start)) return [];
  const path = [start];
  const nextOf = (id: string) =>
    edges.filter(({ from, to, kind }) => from === id && to !== id && kind === 'main' && !path.includes(to)).map(({ to }) => to);
  for (const id of path) {
    const all = nextOf(id);
    const own = all.filter((to) => flowOf.get(to) === flowOf.get(start));
    const candidates = own.length > 0 ? own : all;
    const next = candidates.find((to) => nextOf(to).length > 0) ?? candidates[0];
    if (next !== undefined) path.push(next);
  }
  return path;
}

/** How many nodes "Back" can return to after `next` is selected; a closed panel ends the walk. */
export function stepsAfter(steps: number, previous: string | undefined, next: string | undefined): number {
  return previous === undefined || next === undefined ? 0 : steps + 1;
}
