/*! Includes elkjs, https://github.com/kieler/elkjs, under the Eclipse Public License 2.0. */
import type { ViewerData, ViewerEdge } from '../src/viewer-data.js';
import { legend } from './badges.js';
import { h } from './dom.js';
import type { Box } from './edges.js';
import { drawMap, type GraphMap, onMap } from './map.js';
import { panelContent } from './panel.js';
import { View } from './view.js';

const data: ViewerData = JSON.parse(document.getElementById('graph')!.textContent!);
const { flows, edges } = onMap(data);

/** Smallest scale in which titles are legible and screenshots recognisable. */
const READABLE = 0.7;

/** Kinds of edges that are drawn without a selected node; the legend changes them. */
const drawnKinds = new Set<ViewerEdge['kind']>(['main']);

const canvas = h('main', { className: 'canvas' });
const panel = h('aside', { className: 'panel', hidden: true });
const notice = h('div', { className: 'notice', hidden: true });
panel.setAttribute('aria-label', 'Node details');
notice.setAttribute('role', 'status');
const flowList = h(
  'nav',
  { className: 'flows' },
  ...flows.map(({ id, title }) =>
    h('button', { type: 'button', title: `Go to ${title}`, onclick: () => openFlow(id) }, title),
  ),
);
flowList.setAttribute('aria-label', 'Flows');
document.body.append(
  h(
    'header',
    { className: 'top' },
    h('h1', {}, data.app),
    ...data.platforms
      .filter(({ commit }) => commit !== undefined)
      .map(({ title, commit }) => h('span', { className: 'platform' }, title, ' ', h('code', {}, shortCommit(commit!)))),
    flowList,
  ),
  h('div', { className: 'stage' }, canvas, panel, notice),
  legend(edges, drawnKinds, () => map?.show(drawnKinds, selected)),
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
/** Gets the focus back when the panel it has opened is closed. */
let clickedChip: HTMLButtonElement | undefined;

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

  selected = node?.id;
  map.show(drawnKinds, selected);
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
  const card = map.cards.get(node.id);
  if (card && keep) view.reveal(card.box);
  else if (card) view.center(card.box);
  else if (!keep) {
    // An external node is not on the map, so the cards that lead to it are shown.
    const openers = [...map.cards.values()].filter(({ chips }) => chips.has(node.id));
    if (openers.length > 0) view.center(openers.map(({ box }) => box).reduce(union));
  }
  panel.querySelector('h2')!.focus({ preventScroll: true });
}

function union(a: Box, b: Box): Box {
  const [x, y] = [Math.min(a.x, b.x), Math.min(a.y, b.y)];
  return {
    x,
    y,
    width: Math.max(a.x + a.width, b.x + b.width) - x,
    height: Math.max(a.y + a.height, b.y + b.height) - y,
  };
}

/** Moves the map to the start of a flow and as many of its next steps as fit in a readable size. */
function showFlow(id: string): void {
  const start = flows.find((flow) => flow.id === id)!.start;
  const card = map.cards.get(start ?? '');
  if (!card) return view.center(map.flows.get(id)!);
  let box = card.box;
  const path = [start];
  for (const step of path) {
    for (const { from, to, kind } of edges) {
      if (from !== step || kind !== 'main' || path.includes(to)) continue;
      const wider = union(box, map.cards.get(to)!.box);
      if (view.scaleOf(wider) < READABLE) continue;
      box = wider;
      path.push(to);
    }
  }
  // When no next step fits, the smaller scale leaves room for a part of it.
  view.center(box, path.length > 1 ? 1 : READABLE);
}

function openFlow(id: string): void {
  if (!map) return;
  // The canvas gets its full width back before the map moves.
  select(undefined, true);
  show();
  showFlow(id);
}

function decode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

function closePanel(): void {
  const id = selected!;
  const chips = [...map.cards.values()].flatMap((card) => card.chips.get(id) ?? []);
  const chip = chips.find((candidate) => candidate === clickedChip) ?? chips[0];
  select(undefined, true);
  (map.cards.get(id)?.button ?? chip)?.focus({ preventScroll: true });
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
  for (const [id, { button, chips, box }] of map.cards) {
    button.addEventListener('click', () => select(id, true));
    for (const [target, chip] of chips) {
      chip.addEventListener('click', () => {
        clickedChip = chip;
        select(target, true);
      });
    }
    for (const item of [button, ...chips.values()]) {
      item.addEventListener('focus', () => item.matches(':focus-visible') && view.reveal(box));
    }
  }
  addEventListener('hashchange', show);
  addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !panel.hidden) closePanel();
  });
  show();
  // A link to a node, even to an unknown one, has already moved the map.
  if (selected === undefined && notice.hidden && flows[0]) showFlow(flows[0].id);
  document.body.classList.add('ready');
}

void start();
