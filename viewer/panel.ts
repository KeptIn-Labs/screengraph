import type { ViewerData, ViewerEdge, ViewerImage, ViewerNode } from '../src/viewer-data.js';
import { edgeSample, kindBadge, statusBadge } from './badges.js';
import { capitalize, h } from './dom.js';
import { screenshot, stateLabel, stateName } from './map.js';

interface Actions {
  close(): void;
  /** Selects the node at the other end of an edge. */
  follow(id: string): void;
}

/** Content of the detail panel of a node. */
export function panelContent(data: ViewerData, node: ViewerNode, actions: Actions): HTMLElement[] {
  const titleOf = (id: string) => data.nodes.find((other) => other.id === id)!.title;
  const platformTitle = (id: string) => data.platforms.find((platform) => platform.id === id)?.title ?? id;

  const close = h('button', { type: 'button', className: 'close', onclick: actions.close }, '×');
  close.setAttribute('aria-label', 'Close panel');

  const field = (name: string, ...values: (Node | string)[]) =>
    values.length === 0 ? [] : [h('dt', {}, name), h('dd', {}, ...values)];
  const lines = (items: (Node | string)[]) => items.map((item) => h('div', {}, item));

  const edges = (title: string, list: ViewerEdge[], end: 'from' | 'to') =>
    section(
      `${title} (${list.length})`,
      list.map((edge) =>
        h(
          'button',
          { type: 'button', className: 'follow', onclick: () => actions.follow(edge[end]) },
          h(
            'span',
            { className: 'end' },
            edgeSample(edge.kind, edge.status),
            h('strong', {}, titleOf(edge[end])),
            h('span', { className: 'meaning' }, `${capitalize(edge.kind)}, ${edge.status}`),
          ),
          edge.on !== undefined && h('span', { className: 'on' }, edge.on),
          edge.when !== undefined && h('span', { className: 'when' }, edge.when),
        ),
      ),
    );

  return [
    h('header', {}, h('h2', { tabIndex: -1 }, node.title), close),
    h('div', { className: 'badges' }, kindBadge(node.kind), statusBadge(node.status)),
    ...(node.description ? [h('div', { className: 'description', innerHTML: node.description })] : []),
    h(
      'dl',
      {},
      ...field('Id', h('code', {}, node.id)),
      ...field('Flow', data.flows.find(({ id }) => id === node.flow)!.title),
      ...field('Visibility', capitalize(node.visibility)),
      ...field('Owner', ...(node.owner ? [node.owner] : [])),
      ...field('Depends on', ...lines(node.dependsOn.map((dependency) => h('code', {}, dependency)))),
      ...field(
        'Source',
        ...node.source.map(({ file, preview, platform }) =>
          h(
            'div',
            {},
            h('code', {}, file),
            (platform !== undefined || preview !== undefined) &&
              h(
                'div',
                { className: 'meaning' },
                [platform && platformTitle(platform), preview && `preview “${preview}”`].filter(Boolean).join(', '),
              ),
          ),
        ),
      ),
      ...field(
        'Links',
        ...lines(node.links.map(({ title, url }) => h('a', { href: url, target: '_blank', rel: 'noreferrer' }, title))),
      ),
    ),
    ...section(
      `States (${node.states.length})`,
      node.states.map((state) =>
        h(
          'div',
          { className: 'panel-state' },
          h('div', { className: 'state-label' }, ...stateLabel(state)),
          h(
            'div',
            { className: 'shots' },
            // A state without an image of its own shows its first variant on the card, which is listed here anyway.
            (state.variants.length === 0 || state.image?.path !== state.variants[0]!.image?.path) &&
              figure(state.image, stateName(state), ''),
            ...state.variants.map(({ platform, locale, theme, image }) => {
              const label = [platform && platformTitle(platform), locale, theme && `${theme} theme`].filter(Boolean).join(', ');
              return figure(image, `${stateName(state)}, ${label}`, label);
            }),
          ),
        ),
      ),
    ),
    ...edges(
      'Leads to',
      data.edges.filter(({ from }) => from === node.id),
      'to',
    ),
    ...edges(
      node.kind === 'external' ? 'Opened from' : 'Reached from',
      data.edges.filter(({ to }) => to === node.id),
      'from',
    ),
  ];
}

function section(title: string, items: HTMLElement[]): HTMLElement[] {
  return items.length === 0 ? [] : [h('section', {}, h('h3', {}, title), ...items)];
}

function figure(image: ViewerImage | undefined, alt: string, label: string): HTMLElement {
  const shot = screenshot(image, alt);
  return h(
    'figure',
    {},
    image ? h('a', { href: image.path, target: '_blank', title: 'Open at full size' }, shot) : shot,
    label !== '' && h('figcaption', {}, label),
  );
}
