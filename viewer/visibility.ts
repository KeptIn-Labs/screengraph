import type { ViewerEdge } from '../src/viewer-data.js';

export interface Visibility {
  /** Edges of the given kinds and all edges of the selected node. */
  drawn: Set<ViewerEdge>;
  /** Edges of the selected node. */
  relatedEdges: Set<ViewerEdge>;
  /** Ids of the selected node and of the nodes it is connected to. */
  relatedNodes: Set<string>;
}

export function visibility(edges: ViewerEdge[], kinds: Set<ViewerEdge['kind']>, selected: string | undefined): Visibility {
  const relatedEdges = edges.filter(({ from, to }) => from === selected || to === selected);
  return {
    drawn: new Set([...edges.filter(({ kind }) => kinds.has(kind)), ...relatedEdges]),
    relatedEdges: new Set(relatedEdges),
    relatedNodes: new Set([...(selected === undefined ? [] : [selected]), ...relatedEdges.flatMap(({ from, to }) => [from, to])]),
  };
}
