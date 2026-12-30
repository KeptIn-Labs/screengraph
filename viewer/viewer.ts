/*! Includes elkjs, https://github.com/kieler/elkjs, under the Eclipse Public License 2.0. */
import type { ViewerData } from '../src/viewer-data.js';
import { legend } from './badges.js';
import { h } from './dom.js';
import { drawMap, type GraphMap } from './map.js';
import { panelContent } from './panel.js';
import { View } from './view.js';

const data: ViewerData = JSON.parse(document.getElementById('graph')!.textContent!);

const canvas = h('main', { className: 'canvas' });
const panel = h('aside', { className: 'panel', hidden: true });
const notice = h('div', { className: 'notice', hidden: true });
panel.setAttribute('aria-label', 'Node details');
notice.setAttribute('role', 'status');
document.body.append(
  h(
    'header',
    { className: 'top' },
    h('h1', {}, data.app),
    ...data.platforms
      .filter(({ commit }) => commit !== undefined)
      .map(({ title, commit }) => h('span', { className: 'platform' }, title, ' ', h('code', {}, shortCommit(commit!)))),
  ),
  h('div', { className: 'stage' }, canvas, panel, notice),
  legend(),
);

/** Only a commit hash is shortened, a name such as a tag is not. */
function shortCommit(commit: string): string {
  return /^[0-9a-f]{8,}$/i.test(commit) ? commit.slice(0, 7) : commit;
}

function control(text: string, label: string, onclick: () => void): HTMLButtonElement {
  const button = h('button', { type: 'button', title: label, onclick }, text);
  button.setAttribute('aria-label', label);
  return button;
}

let map: GraphMap;
let view: View;

// The address is the only source of the selection. A click on a card leaves the map where it is.
let keepPosition = false;
let selected: string | undefined;

function select(id: string | undefined, keep: boolean): void {
  const hash = id === undefined ? '' : `#node=${id}`;
  if (location.hash === hash) return show();
  keepPosition = keep;
  location.hash = hash;
}

function show(): void {
  const keep = keepPosition;
  keepPosition = false;
  const wanted = /^#node=(.+)$/.exec(location.hash)?.[1];
  const id = wanted === undefined ? undefined : decode(wanted);
  const node = data.nodes.find((candidate) => candidate.id === id || candidate.aliases.includes(id!));

  if (selected !== undefined) map.cards.get(selected)!.element.classList.remove('selected');
  selected = node?.id;
  notice.hidden = id === undefined || node !== undefined;
  notice.replaceChildren(
    `Node "${id}" not found`,
    h('button', { type: 'button', onclick: () => select(undefined, true) }, 'Dismiss'),
  );
  panel.hidden = node === undefined;
  if (!node) {
    if (id !== undefined) view.fit();
    return;
  }

  panel.replaceChildren(
    ...panelContent(data, node, { close: () => closePanel(), follow: (target) => select(target, false) }),
  );
  panel.scrollTop = 0;
  const { element, box } = map.cards.get(node.id)!;
  element.classList.add('selected');
  if (keep) view.reveal(box);
  else view.center(box);
  panel.querySelector('h2')!.focus({ preventScroll: true });
}

function decode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

function closePanel(): void {
  const card = map.cards.get(selected!)!.element;
  select(undefined, true);
  card.focus({ preventScroll: true });
}

async function start(): Promise<void> {
  map = await drawMap(data, canvas);
  view = new View(canvas, map);
  canvas.append(
    h(
      'div',
      { className: 'controls' },
      control('+', 'Zoom in', () => view.zoom(1.4)),
      control('−', 'Zoom out', () => view.zoom(1 / 1.4)),
      control('Fit', 'Fit the whole graph', () => view.fit()),
    ),
  );
  for (const [id, { element, box }] of map.cards) {
    element.addEventListener('click', () => select(id, true));
    element.addEventListener('focus', () => element.matches(':focus-visible') && view.reveal(box));
  }
  addEventListener('hashchange', show);
  addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !panel.hidden) closePanel();
  });
  show();
  document.body.classList.add('ready');
}

void start();
