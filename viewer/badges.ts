import type { ViewerData, ViewerEdge, ViewerNode } from '../src/viewer-data.js';
import { h, svg } from './dom.js';
import { labels } from './labels.js';

const icons: Record<ViewerNode['kind'], string> = {
  screen: 'M5 1.5h6v13H5z M7 12.5h2',
  dialog: 'M2 2h12v12H2z M4.5 7h7v4.5h-7z',
  gate: 'M8 1.5 14.5 8 8 14.5 1.5 8z',
  system: 'M2 3h12v10H2z M2 6h12',
  external: 'M7 3H3v10h10V9 M9.5 2.5h4v4 M13.5 2.5 7.5 8.5',
};

/** Kinds of edges in the order in which the exits of a node are listed. */
export const edgeKinds: ViewerEdge['kind'][] = ['main', 'skip', 'back', 'error'];

export function kindIcon(kind: ViewerNode['kind']): SVGElement {
  return svg('svg', { class: 'icon', viewBox: '0 0 16 16', 'aria-hidden': 'true' }, svg('path', { d: icons[kind] }));
}

export function kindBadge(kind: ViewerNode['kind']): HTMLElement {
  return h('span', { className: 'kind' }, kindIcon(kind), labels.kinds[kind].name);
}

export function statusBadge(status: ViewerNode['status']): HTMLElement {
  return h('span', { className: `status ${status}` }, labels.statuses[status].name);
}

/** The status as a dot, which says its name on hover and to a screen reader. */
export function statusDot(status: ViewerNode['status']): HTMLElement {
  const { name } = labels.statuses[status];
  const dot = h('span', { className: `status ${status}`, title: name });
  dot.setAttribute('role', 'img');
  dot.setAttribute('aria-label', name);
  return dot;
}

/** Short sample of the line that draws such an edge. */
export function edgeSample(kind: ViewerEdge['kind'] | undefined, status: ViewerEdge['status']): SVGElement {
  return svg(
    'svg',
    { viewBox: '0 0 34 10', class: `sample edge ${kind ?? ''} ${status}`, 'aria-hidden': 'true' },
    svg('path', { class: 'line', d: 'M1 5H27' }),
    svg('path', { class: 'head', d: 'M26 1 33 5 26 9z' }),
  );
}

/** The legend with a switch for each kind of `edges`. A switch changes `drawn`, then calls `onchange`. */
export function legend(
  { platforms }: ViewerData,
  edges: ViewerEdge[],
  drawn: Set<ViewerEdge['kind']>,
  onchange: () => void,
): HTMLElement {
  const edgeSwitch = (kind: ViewerEdge['kind']) => {
    const input = h('input', { type: 'checkbox', checked: drawn.has(kind) });
    input.setAttribute('role', 'switch');
    input.addEventListener('change', () => {
      if (input.checked) drawn.add(kind);
      else drawn.delete(kind);
      onchange();
    });
    const amount = edges.filter((edge) => edge.kind === kind).length;
    return h('label', { className: 'arrow' }, input, edgeSample(kind, 'verified'), `${labels.edgeKinds[kind].name} (${amount})`);
  };
  const line = (status: ViewerEdge['status'], name: string) => h('span', { className: 'arrow' }, edgeSample(undefined, status), name);
  const group = (title: string, items: [Node | string, Node | string][]) =>
    h(
      'section',
      {},
      h('h2', {}, title),
      h('ul', {}, ...items.map(([sample, meaning]) => h('li', {}, sample, ' ', h('span', { className: 'meaning' }, meaning)))),
    );
  const entries = <T extends object>(map: T) => Object.entries(map) as [keyof T, T[keyof T]][];
  const commits = platforms.flatMap(({ title, commit }): [string, Node][] =>
    commit === undefined ? [] : [[title, h('code', {}, shortCommit(commit))]],
  );
  return h(
    'details',
    { className: 'legend' },
    h('summary', {}, labels.legend),
    h(
      'div',
      { className: 'groups' },
      group(labels.arrows, [
        ...edgeKinds.map((kind): [Node, string] => [edgeSwitch(kind), labels.edgeKinds[kind].meaning]),
        [line('verified', labels.solid.name), labels.solid.meaning],
        [line('inferred', labels.dashed.name), labels.dashed.meaning],
        ['', labels.unmarkedExits],
      ]),
      group(
        labels.nodeKinds,
        entries(labels.kinds).map(([kind, { meaning }]) => [kindBadge(kind), meaning]),
      ),
      group(
        labels.nodeStatuses,
        entries(labels.statuses).map(([status, { meaning }]) => [statusBadge(status), meaning]),
      ),
      commits.length > 0 && group(labels.commits, commits),
    ),
  );
}

/** Only a commit hash is shortened, a name such as a tag is not. */
function shortCommit(commit: string): string {
  return /^[0-9a-f]{8,}$/i.test(commit) ? commit.slice(0, 7) : commit;
}
