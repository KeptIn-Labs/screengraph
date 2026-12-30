import { count } from './findings.js';
import type { Graph } from './graph.js';

/** Lines that list the nodes depending on `dependency`. Assumes a graph without `validate` findings. */
export function impact({ nodes }: Graph, dependency: string): string[] {
  const dependents = nodes
    .filter(({ data }) => data.depends_on?.includes(dependency))
    .sort((a, b) => compare(a.data.flow, b.data.flow) || compare(a.data.id, b.data.id));
  if (dependents.length === 0) {
    const known = [...new Set(nodes.flatMap(({ data }) => data.depends_on ?? []))].sort();
    return [
      `impact: no node depends on "${dependency}"`,
      `Known dependencies: ${known.join(', ') || '(none)'}`,
    ];
  }
  return [
    // A title may contain tabs and line breaks, which would break the columns.
    ...dependents.map(({ path, data }) => [data.id, data.title.replace(/\s+/g, ' '), data.flow, path].join('\t')),
    `impact: ${count(dependents.length, 'node')} ${dependents.length === 1 ? 'depends' : 'depend'} on "${dependency}"`,
  ];
}

function compare(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}
