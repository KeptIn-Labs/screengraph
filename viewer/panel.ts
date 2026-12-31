import type { ViewerData, ViewerEdge, ViewerImage, ViewerNode, ViewerState } from '../src/viewer-data.js';
import { edgeKinds, edgeSample, kindBadge, kindIcon, statusBadge } from './badges.js';
import { capitalize, h } from './dom.js';
import { coverState } from './framing.js';
import { screenshot, stateLabel, stateName } from './map.js';
import { exitsByKind } from './walk.js';

interface Actions {
  close(): void;
  /** Returns to the node selected before this one; left out when there is none. */
  back?: () => void;
  /** Selects the node at the other end of an edge. */
  follow(id: string): void;
}

/** Content of the detail panel of a node: what it looks like and where it leads first, so that a flow can be walked. */
export function panelContent(data: ViewerData, node: ViewerNode, actions: Actions): HTMLElement[] {
  const nodeOf = (id: string) => data.nodes.find((other) => other.id === id)!;
  const platformTitle = (id: string) => data.platforms.find((platform) => platform.id === id)?.title ?? id;

  const close = h('button', { type: 'button', className: 'close', onclick: actions.close }, '×');
  close.setAttribute('aria-label', 'Close panel');

  const field = (name: string, ...values: (Node | string)[]) =>
    values.length === 0 ? [] : [h('dt', {}, name), h('dd', {}, ...values)];
  const lines = (items: (Node | string)[]) => items.map((item) => h('div', {}, item));

  /** An exit starts with what the user does, an entry with the node it comes from. */
  const step = (edge: ViewerEdge, end: 'from' | 'to') => {
    const { id, title, kind } = nodeOf(edge[end]);
    const target = [kind === 'external' && kindIcon(kind), title];
    const isExit = end === 'to' && edge.on !== undefined;
    return h(
      'button',
      { type: 'button', className: 'follow', onclick: () => actions.follow(id) },
      h(
        'span',
        { className: 'end' },
        end === 'from' && edgeSample(edge.kind, edge.status),
        h('strong', {}, ...(isExit ? [edge.on] : target)),
        edge.status === 'inferred' && statusBadge(edge.status),
      ),
      isExit ? h('span', { className: 'end' }, '→ ', ...target) : edge.on !== undefined && h('span', {}, edge.on),
      edge.when !== undefined && h('span', { className: 'when' }, edge.when),
    );
  };
  const entries = data.edges.filter(({ to }) => to === node.id);

  return [
    h(
      'header',
      {},
      actions.back && h('button', { type: 'button', className: 'back-step', onclick: actions.back }, '← Back'),
      h('h2', { tabIndex: -1 }, node.title),
      close,
    ),
    h('div', { className: 'badges' }, kindBadge(node.kind), statusBadge(node.status)),
    ...section(`States (${node.states.length})`, states(node, platformTitle)),
    ...section(
      `Leads to (${data.edges.filter(({ from }) => from === node.id).length})`,
      exitsByKind(data.edges, node.id).map(({ kind, exits }) =>
        h(
          'div',
          { className: 'exits' },
          h('h4', {}, edgeSample(kind, 'verified'), capitalize(kind), h('span', { className: 'meaning' }, edgeKinds[kind])),
          ...exits.map((edge) => step(edge, 'to')),
        ),
      ),
    ),
    ...section(
      `${node.kind === 'external' ? 'Opened from' : 'Reached from'} (${entries.length})`,
      entries.map((edge) => step(edge, 'from')),
    ),
    ...section('Details', [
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
    ]),
  ];
}

/** The screenshots of one state, at first of the one on the card, and a button for each state when there are more. */
function states(node: ViewerNode, platformTitle: (id: string) => string): HTMLElement[] {
  const first = coverState(node.states);
  if (!first) return [];
  const chosen = h('div', {});
  const buttons = node.states.map((state) =>
    h('button', { type: 'button', className: 'chip', onclick: () => choose(state) }, stateName(state)),
  );
  const choose = (state: ViewerState) => {
    buttons.forEach((button, index) => button.setAttribute('aria-pressed', `${node.states[index] === state}`));
    const [name, ...when] = stateLabel(state);
    chosen.replaceChildren(
      // The pressed button already says the name.
      h('div', { className: 'state-label' }, ...(buttons.length > 1 ? when : [name, ...when])),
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
    );
  };
  choose(first);
  return buttons.length > 1 ? [h('div', { className: 'pick' }, ...buttons), chosen] : [chosen];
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
