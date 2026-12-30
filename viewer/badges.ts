import type { ViewerEdge, ViewerNode } from '../src/viewer-data.js';
import { capitalize, h, svg } from './dom.js';

const kinds: Record<ViewerNode['kind'], { meaning: string; icon: string }> = {
  screen: { meaning: 'full screen of the app', icon: 'M5 1.5h6v13H5z M7 12.5h2' },
  dialog: { meaning: 'sheet or alert over a screen', icon: 'M2 2h12v12H2z M4.5 7h7v4.5h-7z' },
  gate: { meaning: 'decision without UI', icon: 'M8 1.5 14.5 8 8 14.5 1.5 8z' },
  system: { meaning: 'UI of the operating system', icon: 'M2 3h12v10H2z M2 6h12' },
  external: { meaning: 'place outside the app', icon: 'M7 3H3v10h10V9 M9.5 2.5h4v4 M13.5 2.5 7.5 8.5' },
};

const statuses: Record<ViewerNode['status'], string> = {
  draft: 'incomplete, or known only from a screenshot',
  inferred: 'read from the code',
  verified: 'seen in the running app',
  deprecated: 'no longer in the app',
};

const edgeKinds: Record<ViewerEdge['kind'], string> = {
  main: 'expected way forward',
  skip: 'past an optional step',
  error: 'after a failure',
  back: 'to an earlier node',
};

export function kindBadge(kind: ViewerNode['kind']): HTMLElement {
  const icon = svg('svg', { viewBox: '0 0 16 16', 'aria-hidden': 'true' }, svg('path', { d: kinds[kind].icon }));
  return h('span', { className: 'kind' }, icon as unknown as Node, capitalize(kind));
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

export function legend(): HTMLElement {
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
    { className: 'legend', open: innerWidth >= 900 },
    h('summary', {}, 'Legend'),
    h(
      'div',
      { className: 'groups' },
      group('Arrows', [
        ...entries(edgeKinds).map(([kind, meaning]): [Node, string] => [
          h('span', { className: 'arrow' }, edgeSample(kind, 'verified'), capitalize(kind)),
          meaning,
        ]),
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
