/*! Includes elkjs, https://github.com/kieler/elkjs, under the Eclipse Public License 2.0. */
import type { ViewerData, ViewerEdge } from '../src/viewer-data.js';
import { legend } from './badges.js';
import { h } from './dom.js';
import { union } from './edges.js';
import { flowAt, flowFrame, READABLE } from './framing.js';
import { labels, useLanguage } from './labels.js';
import { drawMap, type GraphMap, onMap } from './map.js';
import { panelContent } from './panel.js';
import { View } from './view.js';
import { mainPath, stepsAfter } from './walk.js';

const data: ViewerData = JSON.parse(document.getElementById('graph')!.textContent!);
useLanguage(data.language);
const { flows, nodes, edges } = onMap(data);

/** Kinds of edges that are drawn without a selected node; the legend changes them. */
const drawnKinds = new Set<ViewerEdge['kind']>(['main']);

const canvas = h('main', { className: 'canvas' });
const panel = h('aside', { className: 'panel', hidden: true });
const notice = h('div', { className: 'notice', hidden: true });
panel.setAttribute('aria-label', labels.nodeDetails);
notice.setAttribute('role', 'status');
const flowButtons = new Map(
  flows.map(({ id, title }) => [
    id,
    h('button', { type: 'button', title: labels.goTo(title), onclick: () => openFlow(id) }, title),
  ]),
);
const flowList = h('nav', { className: 'flows' }, ...flowButtons.values());
flowList.setAttribute('aria-label', labels.flows);
const flowMenu = h('button', { type: 'button', className: 'flow-menu', popoverTargetElement: flowList });
document.body.append(
  h('header', { className: 'top' }, h('h1', {}, data.app), flowMenu, flowList),
  h('div', { className: 'stage' }, canvas, panel, notice),
  legend(data, edges, drawnKinds, () => map?.show(drawnKinds, selected)),
);

// In a narrow window the buttons of the flows are a menu, which closes when one of them is chosen.
const narrow = matchMedia('(width < 600px)');
const adaptFlows = () => {
  flowList.popover = narrow.matches ? 'auto' : null;
  for (const button of flowButtons.values()) {
    button.popoverTargetElement = narrow.matches ? flowList : null;
    button.popoverTargetAction = 'hide';
  }
};
narrow.addEventListener('change', adaptFlows);
adaptFlows();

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
/** How many times "Back" can return to another node. */
let steps = 0;
/** Flow in the middle of the canvas. */
let centralFlow: string | undefined;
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

  // Only an address that is new in the history has no state yet.
  if (history.state === null) history.replaceState({ steps: stepsAfter(steps, selected, node?.id) }, '');
  steps = history.state.steps;
  selected = node?.id;
  map.show(drawnKinds, selected);
  showCurrentFlow();
  notice.hidden = id === undefined || node !== undefined;
  notice.replaceChildren(
    labels.notFound(id!),
    h('button', { type: 'button', onclick: () => select(undefined, true) }, labels.dismiss),
  );
  panel.hidden = node === undefined;
  if (!node) {
    if (id !== undefined) view.fit();
    return;
  }

  panel.replaceChildren(
    ...panelContent(data, node, {
      close: () => closePanel(),
      follow: (target) => select(target, false),
      ...(steps > 0 && { back: () => history.back() }),
    }),
  );
  panel.querySelector('.pick [aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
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

/** Marks the flow of the selected node or, when none is selected on the map, the one in the middle of the canvas. */
function showCurrentFlow(): void {
  const current = nodes.find(({ id }) => id === selected)?.flow ?? centralFlow;
  for (const [id, button] of flowButtons) button.ariaCurrent = id === current ? 'true' : null;
  const title = flows.find(({ id }) => id === current)?.title ?? labels.flows;
  if (flowMenu.textContent === title) return;
  flowMenu.replaceChildren(h('span', {}, title));
  flowMenu.setAttribute('aria-label', labels.currentFlow(title));
}

function showFlow(id: string): void {
  const { start } = flows.find((flow) => flow.id === id)!;
  const path = mainPath(start, nodes, edges).map((step) => map.cards.get(step)!.box);
  // A start without a next step is drawn smaller, which leaves room for what is around it.
  view.center(flowFrame(path, map.flows.get(id)!, (box) => view.scaleOf(box)), path.length === 1 ? READABLE : 1);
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
  view = new View(canvas, map, ({ x, y, width, height }) => {
    centralFlow = flowAt({ x: x + width / 2, y: y + height / 2 }, map.flows);
    showCurrentFlow();
  });
  canvas.append(
    h(
      'div',
      { className: 'controls' },
      control('+', labels.zoomIn, () => view.zoom(1.4)),
      control('−', labels.zoomOut, () => view.zoom(1 / 1.4)),
      control(labels.fit, labels.fitGraph, () => view.fit()),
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
    // An open menu of flows is closed by the browser; the panel stays.
    if (event.key === 'Escape' && !panel.hidden && !flowList.matches(':popover-open')) closePanel();
  });
  show();
  // A link to a node, even to an unknown one, has already moved the map.
  if (selected === undefined && notice.hidden && flows[0]) showFlow(flows[0].id);
  document.body.classList.add('ready');
}

void start();
