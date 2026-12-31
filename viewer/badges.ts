import type { ViewerEdge, ViewerNode } from '../src/viewer-data.js';
import { capitalize, h, svg } from './dom.js';

const kinds: Record<ViewerNode['kind'], { meaning: string; icon: string }> = {
  screen: { meaning: 'full screen of the app', icon: 'M5 1.5h6v13H5z M7 12.5h2' },
  dialog: { meaning: 'sheet or alert over a screen', icon: 'M2 2h12v12H2z M4.5 7h7v4.5h-7z' },
  gate: { meaning: 'decision without UI', icon: 'M8 1.5 14.5 8 8 14.5 1.5 8z' },
  system: { meaning: 'UI of the operating system', icon: 'M2 3h12v10H2z M2 6h12' },
  external: { meaning: 'place outside the app, a button on the cards that lead to it', icon: 'M7 3H3v10h10V9 M9.5 2.5h4v4 M13.5 2.5 7.5 8.5' },
};

const statuses: Record<ViewerNode['status'], string> = {
  draft: 'incomplete, or known only from a screenshot',
  inferred: 'read from the code',
  verified: 'seen in the running app',
  deprecated: 'no longer in the app',
};

/** Meaning of each kind of edge, in the order in which the exits of a node are listed. */
export const edgeKinds: Record<ViewerEdge['kind'], string> = {
  main: 'expected way forward',
  skip: 'past an optional step',
  back: 'to an earlier node',
  error: 'after a failure',
};

export function kindIcon(kind: ViewerNode['kind']): SVGElement {
  return svg('svg', { class: 'icon', viewBox: '0 0 16 16', 'aria-hidden': 'true' }, svg('path', { d: kinds[kind].icon }));
}

export function kindBadge(kind: ViewerNode['kind']): HTMLElement {
  return h('span', { className: 'kind' }, kindIcon(kind), capitalize(kind));
}

export function statusBadge(status: ViewerNode['status']): HTMLElement {
  return h('span', { className: `status ${status}` }, capitalize(status));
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
export function legend(edges: ViewerEdge[], drawn: Set<ViewerEdge['kind']>, onchange: () => void): HTMLElement {
  const edgeSwitch = (kind: ViewerEdge['kind']) => {
    const input = h('input', { type: 'checkbox', checked: drawn.has(kind) });
    input.setAttribute('role', 'switch');
    input.addEventListener('change', () => {
      if (input.checked) drawn.add(kind);
      else drawn.delete(kind);
      onchange();
    });
    const amount = edges.filter((edge) => edge.kind === kind).length;
    return h('label', { className: 'arrow' }, input, edgeSample(kind, 'verified'), `${capitalize(kind)} (${amount})`);
  };
  const group = (title: string, items: [Node, string][]) =>
    h(
      'section',
      {},
      h('h2', {}, title),
      h('ul', {}, ...items.map(([sample, meaning]) => h('li', {}, sample, ' ', h('span', { className: 'meaning' }, meaning)))),
    );
  const entries = <T extends object>(map: T) => Object.entries(map) as [keyof T, T[keyof T]][];
  return h(
    'details',
    { className: 'legend' },
    h('summary', {}, 'Legend'),
    h(
      'div',
      { className: 'groups' },
      group('Arrows', [
        ...entries(edgeKinds).map(([kind, meaning]): [Node, string] => [edgeSwitch(kind), meaning]),
        [h('span', { className: 'arrow' }, edgeSample(undefined, 'verified'), 'Solid'), 'verified, seen in the running app'],
        [h('span', { className: 'arrow' }, edgeSample(undefined, 'inferred'), 'Dashed'), 'inferred, read from the code or a screenshot'],
      ]),
      group(
        'Node kinds',
        entries(kinds).map(([kind, { meaning }]) => [kindBadge(kind), meaning]),
      ),
      group(
        'Node statuses',
        entries(statuses).map(([status, meaning]) => [statusBadge(status), meaning]),
      ),
    ),
  );
}
