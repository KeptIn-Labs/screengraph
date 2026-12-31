import ELK, { type ElkNode } from 'elkjs/lib/elk.bundled.js';
import type { ViewerData, ViewerEdge, ViewerImage, ViewerNode, ViewerState } from '../src/viewer-data.js';
import { kindBadge, kindIcon, statusBadge } from './badges.js';
import { h, svg } from './dom.js';
import { type Box, curvedEdges, type EdgeItem, edgeLabel, placeLabels, type Point, routedArrow, union } from './edges.js';
import { collide, coverState, READABLE, titleBoxes } from './framing.js';
import { visibility } from './visibility.js';

export interface GraphMap {
  element: HTMLElement;
  /** Box around everything drawn; curves and their labels can reach out of the layout. */
  readonly bounds: Box;
  /** Boxes of the flows that have a card, in the order of the graph. */
  flows: Map<string, Box>;
  cards: Map<string, Card & { box: Box }>;
  /** Draws the edges of the given kinds, or the surroundings of a selected node above all else. */
  show(kinds: Set<ViewerEdge['kind']>, selected: string | undefined): void;
  /**
   * Keeps titles legible and hides other labels when the map is drawn in a scale in which they are too small. Titles of
   * flows replace those of nodes when these would cover each other.
   */
  scaleTo(scale: number): void;
}

/** Size of the label of an edge on the screen, compared to its natural size, when the map is drawn too small to read. */
const FAR_LABEL = 0.8;

interface Card {
  element: HTMLElement;
  /** Title in a fixed size on the screen, shown instead of the one in the button when that is too small. */
  farTitle: HTMLElement;
  /** Selects the node of the card. */
  button: HTMLButtonElement;
  /** Buttons that select the external nodes the card leads to, by the id of the node. */
  chips: Map<string, HTMLButtonElement>;
}

/** Set on the root and on each flow, because ELK does not pass the options on. */
const spacing = {
  'elk.layered.spacing.nodeNodeBetweenLayers': '60',
  'elk.layered.spacing.edgeNodeBetweenLayers': '30',
  'elk.spacing.nodeNode': '50',
  'elk.spacing.edgeNode': '30',
  'elk.spacing.edgeEdge': '20',
  'elk.spacing.edgeLabel': '6',
};

/** What stands on the map: external nodes are chips on the cards that lead to them. */
export function onMap(data: ViewerData): Pick<ViewerData, 'flows' | 'nodes' | 'edges'> {
  const nodes = data.nodes.filter(({ kind }) => kind !== 'external');
  const ids = new Set(nodes.map(({ id }) => id));
  return {
    flows: data.flows.filter(({ id }) => nodes.some(({ flow }) => flow === id)),
    nodes,
    edges: data.edges.filter(({ from, to }) => ids.has(from) && ids.has(to)),
  };
}

/** Draws the graph into `parent`, where the sizes of cards and labels are measured before the layout. */
export async function drawMap(data: ViewerData, parent: HTMLElement): Promise<GraphMap> {
  const shown = onMap(data);
  const starts = new Set(shown.flows.map(({ start }) => start));
  const cards = new Map(shown.nodes.map((node) => [node.id, card(node, starts.has(node.id), externalTargets(data, node))]));
  const labels = new Map(shown.edges.map((edge) => [edge, edgeLabel(edge)]));
  const flows = shown.flows.map(({ title }) => h('div', { className: 'flow' }, h('h2', {}, title)));
  const cardElements = [...cards.values()].map(({ element }) => element);
  const element = h('div', { className: 'map' }, ...flows, ...labels.values(), ...cardElements);
  parent.append(element);

  // Only these edges decide where the cards stand, so that side paths do not pull the main path apart.
  const backbone = backboneEdges(shown.nodes, shown.edges);
  const nodes = alongEdges(shown.nodes, backbone, starts);
  const position = new Map(nodes.map(({ id }, index) => [id, index]));
  // ELK gets every edge pointing forward, so that it has no cycle to break in a place of its own choice.
  const leadsBack = ({ from, to }: { from: string; to: string }) => position.get(from)! > position.get(to)!;
  const measured = (item: HTMLElement) => ({ width: item.offsetWidth, height: item.offsetHeight });
  const layout: ElkNode = await new ELK().layout({
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'RIGHT',
      'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
      'elk.edgeRouting': 'ORTHOGONAL',
      ...spacing,
      'elk.json.shapeCoords': 'ROOT',
      'elk.json.edgeCoords': 'ROOT',
    },
    children: shown.flows.map(({ id }, index) => ({
      id: `flow:${id}`,
      layoutOptions: {
        ...spacing,
        'elk.padding': '[top=80,left=40,bottom=40,right=40]',
        'elk.nodeSize.constraints': 'MINIMUM_SIZE',
        'elk.nodeSize.minimum': `(${flows[index]!.firstElementChild!.scrollWidth + 80}, 0)`,
      },
      children: nodes
        .filter(({ flow }) => flow === id)
        .map((node) => ({ id: `node:${node.id}`, ...measured(cards.get(node.id)!.element) })),
    })),
    edges: backbone.map((edge, index) => ({
      id: `edge:${index}`,
      sources: [`node:${leadsBack(edge) ? edge.to : edge.from}`],
      targets: [`node:${leadsBack(edge) ? edge.from : edge.to}`],
      labels: labels.get(edge)!.hasChildNodes()
        ? // ELK does not place a label without a text.
          [{ text: ' ', ...measured(labels.get(edge)!), layoutOptions: { 'elk.edgeLabels.placement': 'CENTER' } }]
        : [],
    })),
  });

  const boxes = new Map<string, Box>();
  const collect = ({ id, x = 0, y = 0, width = 0, height = 0, children = [] }: ElkNode) => {
    boxes.set(id, { x, y, width, height });
    children.forEach(collect);
  };
  collect(layout);
  const place = (item: HTMLElement, { x, y }: Partial<Point>) => {
    item.style.left = `${x}px`;
    item.style.top = `${y}px`;
  };

  shown.flows.forEach(({ id }, index) => {
    const box = boxes.get(`flow:${id}`)!;
    place(flows[index]!, box);
    flows[index]!.style.width = `${box.width}px`;
    flows[index]!.style.height = `${box.height}px`;
  });
  const boxOf = (id: string) => boxes.get(`node:${id}`)!;
  for (const [id, item] of cards) place(item.element, boxOf(id));

  const routed = layout.edges!.map((route, index): EdgeItem => {
    const edge = backbone[index]!;
    const label = labels.get(edge)!;
    const { startPoint, bendPoints = [], endPoint } = route.sections![0]!;
    const points = [startPoint, ...bendPoints, endPoint];
    const { x = 0, y = 0, width = 0, height = 0 } = route.labels?.[0] ?? {};
    return {
      edge,
      label,
      line: routedArrow(edge, leadsBack(edge) ? points.reverse() : points),
      labelSpots: [{ x: x + width / 2, y: y + height / 2 }],
    };
  });
  const others = shown.edges.filter((edge) => !backbone.includes(edge)).map((edge) => ({ edge, label: labels.get(edge)! }));
  const routeEnds = layout.edges!.flatMap(({ sections }) => [sections![0]!.startPoint, sections![0]!.endPoint]);
  const items = [...routed, ...curvedEdges(others, boxOf, [...cards.keys()].map(boxOf), routeEnds)];

  const size = boxes.get('root')!;
  const lines = svg(
    'svg',
    { class: 'edges', width: `${size.width}`, height: `${size.height}`, 'aria-hidden': 'true' },
    ...items.map(({ line }) => line),
  );
  flows.at(-1)?.after(lines);
  let bounds = size;

  const cardBoxes = [...cards.keys()].map(boxOf);
  const titles = [...cards].map(([id, { farTitle }]) => {
    // A text that wraps leaves its box as wide as it may be, which would keep other titles away.
    const text = document.createRange();
    text.selectNodeContents(farTitle);
    farTitle.style.width = `${Math.ceil(text.getBoundingClientRect().width) + 14}px`;
    return { item: farTitle, card: boxOf(id), ...measured(farTitle) };
  });
  // Where the titles of nodes have no room, these stand in their place; they have other sizes then.
  element.classList.add('crowded');
  const startMarks = titles
    .filter(({ item }) => item.querySelector('.start'))
    .map(({ item, card }) => ({ item, card, ...measured(item) }));
  const flowTitles = shown.flows.map(({ id }, index) => {
    const item = flows[index]!.querySelector('h2')!;
    return { item, card: boxes.get(`flow:${id}`)!, ...measured(item) };
  });
  element.classList.remove('crowded');
  let scale = 1;
  /** Edges that are drawn, those of the selected node first. */
  let visible: EdgeItem[] = [];
  let related: EdgeItem[] = [];
  const arrange = () => {
    const far = scale < READABLE;
    element.classList.toggle('far', far);
    if (!far) {
      element.classList.remove('crowded');
      return placeLabels(visible, cardBoxes);
    }
    element.style.setProperty('--title-scale', `${1 / scale}`);
    element.style.setProperty('--label-scale', `${FAR_LABEL / scale}`);
    const margin = 16 / scale;
    const sides = { ...bounds, x: bounds.x - margin, width: bounds.width + 2 * margin };
    const spotsOf = (texts: typeof titles, taken?: Box[], reach?: number) => {
      const sizes = texts.map(({ card, width, height }) => ({ card, width: width / scale, height: height / scale }));
      return titleBoxes(sizes, sides, taken, reach);
    };
    let texts = titles;
    let spots = spotsOf(titles);
    const crowded = collide(spots);
    element.classList.toggle('crowded', crowded);
    if (crowded) {
      const starts = spotsOf(startMarks);
      texts = [...startMarks, ...flowTitles];
      // On a narrow screen the flows are smaller than their titles, which are never left out: each finds a free place.
      spots = [...starts, ...spotsOf(flowTitles, starts, texts.length)];
    }
    spots.forEach(({ x, y }, index) => {
      const { item, card } = texts[index]!;
      place(item, { x: x - card.x, y: y - card.y });
    });
    // A label close to its edge says more than the part of a small card it covers.
    placeLabels(related, [], FAR_LABEL / scale, spots);
  };

  return {
    element,
    get bounds() {
      return bounds;
    },
    flows: new Map(shown.flows.map(({ id }) => [id, boxes.get(`flow:${id}`)!])),
    cards: new Map([...cards].map(([id, item]) => [id, { ...item, box: boxOf(id) }])),
    show(kinds, selected) {
      const { drawn, relatedEdges, relatedNodes } = visibility(data.edges, kinds, selected);
      element.classList.toggle('focused', selected !== undefined);
      for (const [id, item] of cards) {
        item.element.classList.toggle('selected', id === selected);
        item.element.classList.toggle('related', relatedNodes.has(id));
        for (const [target, chip] of item.chips) chip.classList.toggle('selected', target === selected);
      }
      for (const { edge, line, label } of items) {
        for (const part of [line, label]) {
          part.toggleAttribute('hidden', !drawn.has(edge));
          part.classList.toggle('related', relatedEdges.has(edge));
        }
      }
      // The edges of the selected node choose the places of their labels first.
      related = items.filter(({ edge }) => relatedEdges.has(edge));
      visible = [...related, ...items.filter(({ edge }) => drawn.has(edge) && !relatedEdges.has(edge))];
      placeLabels(visible, cardBoxes);
      bounds = visible
        .flatMap(({ line, label }): Box[] => [
          line.getBBox(),
          { x: label.offsetLeft, y: label.offsetTop, width: label.offsetWidth, height: label.offsetHeight },
        ])
        .reduce(union, size);
      if (scale < READABLE) arrange();
    },
    scaleTo(next) {
      if (next === scale) return;
      const changes = Math.min(scale, next) < READABLE;
      scale = next;
      if (changes) arrange();
    },
  };
}

/** Main edges and, for a node that none of them leads to, one other edge that ties it to the rest. */
function backboneEdges(nodes: ViewerNode[], edges: ViewerEdge[]): ViewerEdge[] {
  const main = edges.filter(({ kind }) => kind === 'main');
  const ties = nodes
    .filter(({ id }) => !main.some(({ from, to }) => to === id && from !== id))
    .flatMap(({ id, flow }) => {
      const incoming = edges.filter(({ from, to, kind }) => to === id && from !== id && kind !== 'back');
      const sameFlow = incoming.find(({ from }) => nodes.find((node) => node.id === from)!.flow === flow);
      return sameFlow ?? incoming[0] ?? [];
    });
  return [...main, ...ties];
}

/** Nodes in an order in which the edges lead forward, except those that close a cycle. */
function alongEdges(nodes: ViewerNode[], edges: ViewerEdge[], starts: Set<string | undefined>): ViewerNode[] {
  const steps = edges.filter(({ from, to }) => from !== to);
  const entries = nodes.filter(({ id }) => !steps.some(({ to }) => to === id));
  const visited = new Set<string>();
  const ordered: ViewerNode[] = [];
  const visit = (node: ViewerNode) => {
    if (visited.has(node.id)) return;
    visited.add(node.id);
    for (const { to } of steps.filter(({ from }) => from === node.id)) visit(nodes.find(({ id }) => id === to)!);
    ordered.unshift(node);
  };
  // A cycle is broken where it returns to the start of a flow.
  [...nodes.filter(({ id }) => starts.has(id)), ...entries, ...nodes].forEach(visit);
  return ordered;
}

function externalTargets({ nodes, edges }: ViewerData, { id }: ViewerNode): ViewerNode[] {
  return nodes.filter((node) => node.kind === 'external' && edges.some(({ from, to }) => from === id && to === node.id));
}

function card(node: ViewerNode, isStart: boolean, externals: ViewerNode[]): Card {
  const hasUi = ['screen', 'dialog', 'system'].includes(node.kind);
  const cover = coverState(node.states);
  const count = node.states.length;
  const button = h(
    'button',
    { type: 'button', className: 'open' },
    isStart && h('span', { className: 'start' }, 'Start'),
    h('span', { className: 'title' }, node.title),
    h('span', { className: 'badges' }, kindBadge(node.kind), statusBadge(node.status)),
    (cover || hasUi) &&
      h(
        'span',
        { className: 'state' },
        screenshot(cover?.image, cover ? stateName(cover) : ''),
        ...(cover ? stateLabel(cover) : []),
        count > 1 && h('span', { className: 'count' }, `${node.states.indexOf(cover!) + 1} of ${count} states`),
      ),
  );
  // It may stand next to the button, so it passes its clicks on.
  const farTitle = h(
    'span',
    { className: 'far-title', onclick: () => button.click() },
    isStart && h('span', { className: 'start' }, 'Start'),
    h('span', { className: 'text' }, node.title),
  );
  // The button has the same title for a screen reader.
  farTitle.setAttribute('aria-hidden', 'true');
  const chips = new Map(
    externals.map(({ id, title }) => [
      id,
      h('button', { type: 'button', className: 'chip', title: `Leads outside the app: ${title}` }, kindIcon('external'), title),
    ]),
  );
  return {
    element: h(
      'div',
      { className: `card ${node.kind} ${node.status}` },
      button,
      chips.size > 0 && h('div', { className: 'chips' }, ...chips.values()),
      farTitle,
    ),
    farTitle,
    button,
    chips,
  };
}

export const stateName = ({ title, id }: ViewerState) => title ?? id;

export function stateLabel(state: ViewerState): HTMLElement[] {
  return [
    h('span', { className: 'name' }, stateName(state)),
    ...(state.when ? [h('span', { className: 'when' }, state.when)] : []),
  ];
}

/** Screenshot of the width of a card, at most 400 px high. */
export function screenshot(image: ViewerImage | undefined, alt: string): HTMLElement {
  if (!image) return h('span', { className: 'placeholder' }, 'No screenshot');
  const scale = Math.min(400 / image.height, 185 / image.width);
  const [width, height] = [Math.round(image.width * scale), Math.round(image.height * scale)];
  return h('img', { src: image.path, alt, width, height, draggable: false });
}
