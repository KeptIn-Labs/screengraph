import ELK, { type ElkNode } from 'elkjs/lib/elk.bundled.js';
import type { ViewerData, ViewerEdge, ViewerImage, ViewerNode, ViewerState } from '../src/viewer-data.js';
import { kindBadge, statusBadge } from './badges.js';
import { h, svg } from './dom.js';

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface GraphMap {
  element: HTMLElement;
  size: { width: number; height: number };
  cards: Map<string, { element: HTMLButtonElement; box: Box }>;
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

/** Draws the graph into `parent`, where the sizes of cards and labels are measured before the layout. */
export async function drawMap(data: ViewerData, parent: HTMLElement): Promise<GraphMap> {
  const cards = new Map(data.nodes.map((node) => [node.id, card(node)]));
  const labels = data.edges.map(edgeLabel);
  const flows = data.flows.map(({ title }) => h('div', { className: 'flow' }, h('h2', {}, title)));
  const element = h('div', { className: 'map' }, ...flows, ...labels, ...cards.values());
  parent.append(element);

  const nodes = alongMainEdges(data);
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
    children: data.flows.map(({ id }, index) => ({
      id: `flow:${id}`,
      layoutOptions: {
        ...spacing,
        'elk.padding': '[top=80,left=40,bottom=40,right=40]',
        'elk.nodeSize.constraints': 'MINIMUM_SIZE',
        'elk.nodeSize.minimum': `(${flows[index]!.firstElementChild!.scrollWidth + 80}, 0)`,
      },
      children: nodes
        .filter(({ flow }) => flow === id)
        .map((node) => ({ id: `node:${node.id}`, ...measured(cards.get(node.id)!) })),
    })),
    edges: data.edges.map(({ from, to }, index) => ({
      id: `edge:${index}`,
      sources: [`node:${leadsBack({ from, to }) ? to : from}`],
      targets: [`node:${leadsBack({ from, to }) ? from : to}`],
      labels: labels[index]!.hasChildNodes()
        ? // ELK does not place a label without a text.
          [{ text: ' ', ...measured(labels[index]!), layoutOptions: { 'elk.edgeLabels.placement': 'CENTER' } }]
        : [],
    })),
  });

  const boxes = new Map<string, Box>();
  const collect = ({ id, x = 0, y = 0, width = 0, height = 0, children = [] }: ElkNode) => {
    boxes.set(id, { x, y, width, height });
    children.forEach(collect);
  };
  collect(layout);
  const place = (item: HTMLElement, { x, y }: { x?: number; y?: number }) => {
    item.style.left = `${x}px`;
    item.style.top = `${y}px`;
  };

  data.flows.forEach(({ id }, index) => {
    const box = boxes.get(`flow:${id}`)!;
    place(flows[index]!, box);
    flows[index]!.style.width = `${box.width}px`;
    flows[index]!.style.height = `${box.height}px`;
  });
  for (const [id, item] of cards) place(item, boxes.get(`node:${id}`)!);

  const size = boxes.get('root')!;
  const lines = svg('svg', { class: 'edges', width: `${size.width}`, height: `${size.height}`, 'aria-hidden': 'true' });
  layout.edges!.forEach((edge, index) => {
    const { from, to, kind, status } = data.edges[index]!;
    const { startPoint, bendPoints = [], endPoint } = edge.sections![0]!;
    const points = [startPoint, ...bendPoints, endPoint];
    lines.append(arrow(leadsBack({ from, to }) ? points.reverse() : points, `edge ${kind} ${status}`));
    if (edge.labels?.[0]) place(labels[index]!, edge.labels[0]);
  });
  flows.at(-1)?.after(lines);

  return {
    element,
    size,
    cards: new Map([...cards].map(([id, item]) => [id, { element: item, box: boxes.get(`node:${id}`)! }])),
  };
}

/** Nodes in an order in which main edges lead forward, except those that close a cycle. */
function alongMainEdges({ nodes, edges }: ViewerData): ViewerNode[] {
  const main = edges.filter(({ kind, from, to }) => kind === 'main' && from !== to);
  const entries = nodes.filter(({ id }) => !main.some(({ to }) => to === id));
  const visited = new Set<string>();
  const ordered: ViewerNode[] = [];
  const visit = (node: ViewerNode) => {
    if (visited.has(node.id)) return;
    visited.add(node.id);
    for (const { to } of main.filter(({ from }) => from === node.id)) visit(nodes.find(({ id }) => id === to)!);
    ordered.unshift(node);
  };
  [...entries, ...nodes].forEach(visit);
  return ordered;
}

function card(node: ViewerNode): HTMLButtonElement {
  const hasUi = ['screen', 'dialog', 'system'].includes(node.kind);
  return h(
    'button',
    { type: 'button', className: `card ${node.kind} ${node.status}` },
    h('span', { className: 'title' }, node.title),
    h('span', { className: 'badges' }, kindBadge(node.kind), statusBadge(node.status)),
    (node.states.length > 0 || hasUi) &&
      h(
        'span',
        { className: 'states' },
        ...node.states.map((state) => h('span', { className: 'state' }, screenshot(state.image, stateName(state)), ...stateLabel(state))),
        node.states.length === 0 && h('span', { className: 'state' }, screenshot(undefined, '')),
      ),
  );
}

export const stateName = ({ title, id }: ViewerState) => title ?? id;

export function stateLabel(state: ViewerState): HTMLElement[] {
  return [
    h('span', { className: 'name' }, stateName(state)),
    ...(state.when ? [h('span', { className: 'when' }, state.when)] : []),
  ];
}

/** Screenshot 400 px high, or less when it would be too wide. */
export function screenshot(image: ViewerImage | undefined, alt: string): HTMLElement {
  if (!image) return h('span', { className: 'placeholder' }, 'No screenshot');
  const scale = Math.min(400 / image.height, 560 / image.width);
  const [width, height] = [Math.round(image.width * scale), Math.round(image.height * scale)];
  return h('img', { src: image.path, alt, width, height, draggable: false });
}

function edgeLabel({ on, when }: ViewerEdge): HTMLElement {
  return h(
    'div',
    { className: 'edge-label' },
    on !== undefined && h('span', { className: 'on' }, on),
    when !== undefined && h('span', { className: 'when' }, when),
  );
}

interface Point {
  x: number;
  y: number;
}

/** Line with rounded corners and an arrow head at its end. */
function arrow(points: Point[], className: string): SVGElement {
  const end = points.at(-1)!;
  const before = points.at(-2)!;
  const length = 14;
  // Lines run along the axes, but the coordinates have rounding errors.
  const delta = { x: end.x - before.x, y: end.y - before.y };
  const step =
    Math.abs(delta.x) > Math.abs(delta.y) ? { x: Math.sign(delta.x), y: 0 } : { x: 0, y: Math.sign(delta.y) };
  const base = { x: end.x - step.x * length, y: end.y - step.y * length };
  const corners = points.slice(1, -1).map((corner, index) => {
    const towards = (point: Point) => {
      const distance = Math.hypot(point.x - corner.x, point.y - corner.y);
      const ratio = distance === 0 ? 0 : Math.min(10, distance / 2) / distance;
      return `${corner.x + (point.x - corner.x) * ratio} ${corner.y + (point.y - corner.y) * ratio}`;
    };
    return `L${towards(points[index]!)}Q${corner.x} ${corner.y} ${towards(points[index + 2]!)}`;
  });
  const side = { x: step.y * 6, y: step.x * 6 };
  return svg(
    'g',
    { class: className },
    svg('path', { class: 'line', d: `M${points[0]!.x} ${points[0]!.y}${corners.join('')}L${base.x} ${base.y}` }),
    svg('path', {
      class: 'head',
      d: `M${end.x} ${end.y}L${base.x + side.x} ${base.y + side.y}L${base.x - side.x} ${base.y - side.y}z`,
    }),
  );
}
