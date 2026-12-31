import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const { outputFiles } = await build({
  entryPoints: [fileURLToPath(new URL('../viewer/visibility.ts', import.meta.url))],
  bundle: true,
  format: 'esm',
  write: false,
});
const { visibility } = await import(`data:text/javascript,${encodeURIComponent(outputFiles[0].text)}`);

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
