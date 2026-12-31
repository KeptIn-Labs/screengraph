import type { ViewerEdge } from '../src/viewer-data.js';
import { h, svg } from './dom.js';

export interface Point {
  x: number;
  y: number;
}

export interface Box extends Point {
  width: number;
  height: number;
}

export function union(a: Box, b: Box): Box {
  const [x, y] = [Math.min(a.x, b.x), Math.min(a.y, b.y)];
  return {
    x,
    y,
    width: Math.max(a.x + a.width, b.x + b.width) - x,
    height: Math.max(a.y + a.height, b.y + b.height) - y,
  };
}

/** An edge drawn on the map. */
export interface EdgeItem {
  edge: ViewerEdge;
  line: SVGGElement;
  label: HTMLElement;
  /** Points of the line where the label may stand, the best one first. Left out when the layout has placed the label. */
  labelSpots?: Point[];
}

export function edgeLabel({ on, when }: ViewerEdge): HTMLElement {
  return h(
    'div',
    { className: 'edge-label' },
    on !== undefined && h('span', { className: 'on' }, on),
    when !== undefined && h('span', { className: 'when' }, when),
  );
}

const HEAD_LENGTH = 14;

/** Line and arrow head; `step` is the direction, along one axis, in which the line reaches `end`. */
function arrow({ kind, status }: ViewerEdge, line: string, end: Point, step: Point): SVGGElement {
  const base = { x: end.x - step.x * HEAD_LENGTH, y: end.y - step.y * HEAD_LENGTH };
  const side = { x: step.y * 6, y: step.x * 6 };
  return svg(
    'g',
    { class: `edge ${kind} ${status}` },
    svg('path', { class: 'line', d: `${line} ${base.x} ${base.y}` }),
    svg('path', {
      class: 'head',
      d: `M${end.x} ${end.y}L${base.x + side.x} ${base.y + side.y}L${base.x - side.x} ${base.y - side.y}z`,
    }),
  );
}

/** Line along the axes with rounded corners. */
export function routedArrow(edge: ViewerEdge, points: Point[]): SVGGElement {
  const end = points.at(-1)!;
  const before = points.at(-2)!;
  // Lines run along the axes, but the coordinates have rounding errors.
  const delta = { x: end.x - before.x, y: end.y - before.y };
  const step =
    Math.abs(delta.x) > Math.abs(delta.y) ? { x: Math.sign(delta.x), y: 0 } : { x: 0, y: Math.sign(delta.y) };
  const corners = points.slice(1, -1).map((corner, index) => {
    const towards = (point: Point) => {
      const distance = Math.hypot(point.x - corner.x, point.y - corner.y);
      const ratio = distance === 0 ? 0 : Math.min(10, distance / 2) / distance;
      return `${corner.x + (point.x - corner.x) * ratio} ${corner.y + (point.y - corner.y) * ratio}`;
    };
    return `L${towards(points[index]!)}Q${corner.x} ${corner.y} ${towards(points[index + 2]!)}`;
  });
  return arrow(edge, `M${points[0]!.x} ${points[0]!.y}${corners.join('')}L`, end, step);
}

/** Draws edges as curves between cards that already have their places; `taken` are ends of other edges. */
export function curvedEdges(
  edges: { edge: ViewerEdge; label: HTMLElement }[],
  boxOf: (id: string) => Box,
  taken: Point[],
): EdgeItem[] {
  // Ends on the same side of a card share the lower part of that side, in the order of the cards they lead to.
  const sides = new Map<string, { y: number; end: object }[]>();
  const attach = (id: string, right: boolean, other: Box) => {
    const key = `${id} ${right}`;
    const end = {};
    sides.set(key, [...(sides.get(key) ?? []), { y: other.y + other.height / 2, end }]);
    return (): Point => {
      const box = boxOf(id);
      const ends = sides.get(key)!.toSorted((a, b) => a.y - b.y);
      const share = (ends.findIndex((item) => item.end === end) + 1) / (ends.length + 1);
      const x = right ? box.x + box.width : box.x;
      const y = box.y + box.height * (0.5 + share * 0.5);
      const near = taken.find((point) => Math.abs(point.x - x) < 1 && Math.abs(point.y - y) < 16);
      return { x, y: near ? near.y + 16 : y };
    };
  };

  const attached = edges.map((item) => {
    const from = boxOf(item.edge.from);
    const to = boxOf(item.edge.to);
    const forward = to.x >= from.x + from.width;
    const backward = to.x + to.width <= from.x;
    return {
      ...item,
      forward,
      backward,
      start: attach(item.edge.from, !backward, to),
      end: attach(item.edge.to, !forward, from),
    };
  });

  return attached.map(({ edge, label, forward, backward, ...ends }) => {
    const start = ends.start();
    const end = ends.end();
    const enter = { x: forward ? 1 : -1, y: 0 };
    const base = { x: end.x - enter.x * HEAD_LENGTH, y: end.y };
    // Cards above each other are joined by a bow on their right side.
    const reach = forward || backward ? Math.max(40, Math.abs(base.x - start.x) / 2) : 90;
    const outer = Math.max(start.x, base.x) + reach;
    const leave = backward ? start.x - reach : forward ? start.x + reach : outer;
    const arrive = forward || backward ? base.x - enter.x * reach : outer;
    const at = (t: number): Point => {
      const mix = (a: number, b: number, c: number, d: number) =>
        (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t ** 2 * c + t ** 3 * d;
      return { x: mix(start.x, leave, arrive, base.x), y: mix(start.y, start.y, base.y, base.y) };
    };
    label.classList.add('floating');
    return {
      edge,
      label,
      line: arrow(edge, `M${start.x} ${start.y}C${leave} ${start.y} ${arrive} ${end.y}`, end, enter),
      labelSpots: [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8, 0.1, 0.9].map(at),
    };
  });
}

const overlap = (a: Box, b: Box) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** Moves the labels of `items` that have no fixed place to where they cover the least of the cards and of each other. */
export function placeLabels(items: EdgeItem[], cards: Box[]): void {
  const boxOf = (label: HTMLElement, { x, y }: Point): Box => ({ x, y, width: label.offsetWidth, height: label.offsetHeight });
  const taken = items
    .filter(({ labelSpots }) => !labelSpots)
    .map(({ label }) => boxOf(label, { x: label.offsetLeft, y: label.offsetTop }));
  for (const { label, labelSpots } of items) {
    if (!labelSpots || !label.hasChildNodes()) continue;
    const spots = labelSpots.map(({ x, y }) => boxOf(label, { x: x - label.offsetWidth / 2, y: y - label.offsetHeight / 2 }));
    const free = spots.filter((spot) => !taken.some((other) => overlap(spot, other)));
    const spot = free.find((candidate) => !cards.some((card) => overlap(candidate, card))) ?? free[0] ?? spots[0]!;
    taken.push(spot);
    label.style.left = `${spot.x}px`;
    label.style.top = `${spot.y}px`;
  }
}
