import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

async function load(name) {
  const { outputFiles } = await build({
    entryPoints: [fileURLToPath(new URL(`../viewer/${name}.ts`, import.meta.url))],
    bundle: true,
    format: 'esm',
    write: false,
  });
  return import(`data:text/javascript,${encodeURIComponent(outputFiles[0].text)}`);
}

const { visibility } = await load('visibility');
const { collide, coverState, flowFrame, titleBoxes } = await load('framing');
const { detour, placeLabels } = await load('edges');
const { exitsByKind, stepsAfter } = await load('walk');

const edge = (from, to, kind) => ({ from, to, kind, status: 'inferred' });
const edges = [
  edge('welcome', 'sign-in', 'main'),
  edge('sign-in', 'list', 'main'),
  edge('welcome', 'list', 'skip'),
  edge('sign-in', 'welcome', 'back'),
  edge('list', 'sign-in', 'error'),
  edge('list', 'website', 'main'),
];

/** The result with each edge written as `from>to`. */
function show(kinds, selected) {
  const { drawn, relatedEdges, relatedNodes } = visibility(edges, new Set(kinds), selected);
  const names = (set) => [...set].map(({ from, to }) => `${from}>${to}`).sort();
  return { drawn: names(drawn), relatedEdges: names(relatedEdges), relatedNodes: [...relatedNodes].sort() };
}

test('without a selected node only the edges of the enabled kinds are drawn', () => {
  assert.deepEqual(show(['main']), {
    drawn: ['list>website', 'sign-in>list', 'welcome>sign-in'],
    relatedEdges: [],
    relatedNodes: [],
  });
  assert.deepEqual(show(['skip', 'error']).drawn, ['list>sign-in', 'welcome>list']);
  assert.deepEqual(show([]).drawn, []);
});

test('a selected node adds all its edges to those of the enabled kinds', () => {
  assert.deepEqual(show(['main'], 'welcome'), {
    drawn: ['list>website', 'sign-in>list', 'sign-in>welcome', 'welcome>list', 'welcome>sign-in'],
    relatedEdges: ['sign-in>welcome', 'welcome>list', 'welcome>sign-in'],
    relatedNodes: ['list', 'sign-in', 'welcome'],
  });
  assert.deepEqual(show([], 'welcome').drawn, ['sign-in>welcome', 'welcome>list', 'welcome>sign-in']);
});

test('a selected external node is related only to the nodes that lead to it', () => {
  const { relatedEdges, relatedNodes } = show(['main'], 'website');
  assert.deepEqual(relatedEdges, ['list>website']);
  assert.deepEqual(relatedNodes, ['list', 'website']);
});

test('the enabled kinds decide again after a node was selected', () => {
  const kinds = new Set(['main', 'back']);
  const before = visibility(edges, kinds, undefined);
  visibility(edges, kinds, 'welcome');
  assert.deepEqual(visibility(edges, kinds, undefined), before);
});

test('exits are grouped in the order main, skip, back, error, also those to an external node', () => {
  const exits = ['error', 'back', 'main', 'skip'].map((kind) => edge('list', kind, kind));
  const kindsOf = (id) => exitsByKind([...exits, ...edges], id).map(({ kind, exits }) => [kind, ...exits.map(({ to }) => to)]);
  assert.deepEqual(kindsOf('list'), [['main', 'main', 'website'], ['skip', 'skip'], ['back', 'back'], ['error', 'error', 'sign-in']]);
  assert.deepEqual(kindsOf('website'), []);
});

test('back returns as many steps as nodes were followed since the panel was opened', () => {
  assert.equal(stepsAfter(0, undefined, 'welcome'), 0);
  assert.equal(stepsAfter(0, 'welcome', 'sign-in'), 1);
  assert.equal(stepsAfter(1, 'sign-in', 'list'), 2);
  assert.equal(stepsAfter(2, 'list', undefined), 0);
});

const box = (x, y = 0) => ({ x, y, width: 100, height: 100 });
const flow = { x: -40, y: -80, width: 900, height: 220 };
const cards = new Map(['a', 'b', 'c', 'd'].map((id, index) => [id, { box: box(index * 200) }]));

/** The frame in a canvas in which a box of the given width still has its natural size. */
const frame = (start, edges, width) => flowFrame(start, flow, cards, edges, (item) => Math.min(1, width / item.width));

test('a flow is framed from its start along main edges, also when they form a cycle', () => {
  const cycle = [edge('a', 'b', 'main'), edge('b', 'a', 'main'), edge('b', 'c', 'main'), edge('b', 'd', 'skip')];
  assert.deepEqual(frame('a', cycle, 1000), { box: { x: 0, y: 0, width: 500, height: 100 }, maxScale: 1 });
});

test('the frame of a flow ends before the step that would make it unreadable', () => {
  const chain = [edge('a', 'b', 'main'), edge('b', 'c', 'main'), edge('c', 'd', 'main')];
  // All three steps fit at the scale 0.7, the fourth one does not.
  assert.deepEqual(frame('a', chain, 350).box, { x: 0, y: 0, width: 500, height: 100 });
  assert.deepEqual(frame('a', chain, 349).box, { x: 0, y: 0, width: 300, height: 100 });
  // The start alone is drawn smaller, so that a part of the next step is seen.
  assert.deepEqual(frame('a', chain, 150), { box: box(0), maxScale: 0.7 });
});

test('a flow without a start is framed whole', () => {
  assert.deepEqual(frame(undefined, [edge('a', 'b', 'main')], 1000), { box: flow, maxScale: 1 });
});

test('a card shows the first state that has an image, or else the first one', () => {
  const [loading, empty, filled] = [{ id: 'loading' }, { id: 'empty', image: {} }, { id: 'filled', image: {} }];
  assert.equal(coverState([loading, empty, filled]), empty);
  assert.equal(coverState([loading]), loading);
  assert.equal(coverState([]), undefined);
});

test('titles wider than their cards do not cover each other or leave the map', () => {
  const bounds = { x: 0, y: 0, width: 500, height: 100 };
  const titles = [0, 200, 400].map((x) => ({ card: box(x), width: 250, height: 40 }));
  const boxes = titleBoxes(titles, bounds);
  boxes.forEach((a, index) => {
    assert.ok(a.x >= 0 && a.x + a.width <= 500);
    for (const b of boxes.slice(index + 1)) {
      assert.ok(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y);
    }
  });
  // A title with enough room stands in the middle of the top of its card.
  assert.deepEqual(titleBoxes([{ card: box(200), width: 60, height: 40 }], bounds), [{ x: 220, y: 0, width: 60, height: 40 }]);
});

test('titles collide only when the map is too small for them, and titles that may stand further away never do', () => {
  const bounds = { x: 0, y: 0, width: 1000, height: 100 };
  // Ten cards in a row, 100 apart; a title may stand in five rows, from above its card to below it.
  const titles = (width, height) => Array.from({ length: 10 }, (_, index) => ({ card: box(index * 100), width, height }));
  assert.equal(collide(titleBoxes(titles(90, 30), bounds)), false);
  assert.equal(collide(titleBoxes(titles(900, 30), bounds)), true);

  const mark = { x: 0, y: 0, width: 1000, height: 50 };
  const spots = titleBoxes(titles(900, 30), bounds, [mark], 11);
  assert.equal(collide([mark, ...spots]), false);
});

/** An edge with a label of 40 x 20 px; only its size and position matter for its place. */
const labelled = (...labelSpots) => ({
  labelSpots,
  label: { offsetWidth: 40, offsetHeight: 20, style: {}, hasChildNodes: () => true },
});
const placeOf = ({ label }) => [label.style.left, label.style.top];

test('an enlarged label keeps clear of titles and other labels, and returns to its place in the natural size', () => {
  const [first, second] = [labelled({ x: 100, y: 50 }), labelled({ x: 300, y: 50 })];
  const title = { x: 60, y: 30, width: 80, height: 40 };
  // Twice as large, the first label is moved up by its height, above the title.
  placeLabels([first, second], [], 2, [title]);
  assert.deepEqual([first, second].map(placeOf), [['80px', '0px'], ['280px', '40px']]);
  placeLabels([first, second], []);
  assert.deepEqual([first, second].map(placeOf), [['80px', '40px'], ['280px', '40px']]);

  const [below, above] = [labelled({ x: 100, y: 50 }), labelled({ x: 100, y: 50 })];
  placeLabels([below, above], [], 2);
  assert.deepEqual([below, above].map(placeOf), [['80px', '40px'], ['80px', '0px']]);
});

test('a label with more places takes the one that covers no card and no label with a single place', () => {
  const [free, fixed] = [labelled({ x: 100, y: 50 }, { x: 200, y: 50 }, { x: 300, y: 50 }), labelled({ x: 100, y: 50 })];
  placeLabels([free, fixed], [{ x: 190, y: 0, width: 20, height: 100 }]);
  assert.deepEqual([free, fixed].map(placeOf), [['280px', '40px'], ['80px', '40px']]);
});

test('a side path goes around the cards between its ends, each in its own lane', () => {
  const row = [box(0), box(200), box(400)];
  const lanes = [];
  const forward = detour({ x: 100, y: 75 }, { x: 400, y: 75 }, 1, row, lanes);
  const backward = detour({ x: 400, y: 75 }, { x: 100, y: 75 }, -1, row, lanes);
  for (const points of [forward, backward]) {
    points.slice(1).forEach((point, index) => {
      const before = points[index];
      assert.ok(point.x === before.x || point.y === before.y);
      const [left, right] = [Math.min(point.x, before.x), Math.max(point.x, before.x)];
      const [top, bottom] = [Math.min(point.y, before.y), Math.max(point.y, before.y)];
      for (const card of row) {
        assert.ok(right <= card.x || left >= card.x + 100 || bottom <= card.y || top >= card.y + 100);
      }
    });
  }
  assert.notEqual(forward[2].y, backward[2].y);
});
