import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const parcel = join(root, 'examples/parcel');
const temp = mkdtempSync(join(tmpdir(), 'screengraph-build-'));
after(() => rmSync(temp, { recursive: true }));

const FLOWS = 'schema: 1\napp: Test\nplatforms:\n  ios: {}\nflows:\n  main:\n    title: Main\n';
const IMAGE = `images/${'a'.repeat(64)}.webp`;
const POINTER = `version https://git-lfs.github.com/spec/v1\noid sha256:${'a'.repeat(64)}\nsize 10\n`;

const node = (id, extra = '', body = '') =>
  `---\nid: ${id}\ntitle: Title\nkind: screen\nflow: main\n${extra}---\n${body}`;

function graph(files) {
  const dir = mkdtempSync(join(temp, 'graph-'));
  for (const [name, content] of Object.entries({ 'flows.yaml': FLOWS, ...files })) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), content);
  }
  return dir;
}

/** Runs `build` in a fresh directory, so that the default output is there. */
function build(dir, ...args) {
  const cwd = mkdtempSync(join(temp, 'cwd-'));
  const { status, stdout, stderr } = spawnSync(process.execPath, [join(root, 'dist/cli.js'), 'build', '--dir', dir, ...args], {
    cwd,
    encoding: 'utf8',
  });
  return { cwd, status, stderr, lines: stdout.split('\n').slice(0, -1) };
}

function dataOf(site) {
  const html = readFileSync(join(site, 'index.html'), 'utf8');
  return JSON.parse(/<script type="application\/json" id="graph">(.*?)<\/script>/s.exec(html)[1]);
}

/** `file:line level code field` of each line, without the texts. */
const starts = (lines) => lines.map((line) => line.split(': ')[0]);

// Needs the images of the example, see `git lfs pull` in AGENTS.md.
test('build --strict accepts examples/parcel', () => {
  const { cwd, status, stderr, lines } = build(parcel, '--strict');
  assert.equal(stderr, '');
  assert.deepEqual(lines, ['build: OK (8 nodes, 15 edges) -> dist/index.html']);
  assert.equal(status, 0);
  assert.deepEqual(readdirSync(join(cwd, 'dist')).sort(), ['images', 'index.html', 'viewer.css', 'viewer.js']);
  assert.equal(readdirSync(join(cwd, 'dist/images')).length, 14);

  const data = dataOf(join(cwd, 'dist'));
  assert.equal(data.app, 'Parcel');
  assert.deepEqual(Object.values(data.flows).map(({ start }) => start), ['session-check', 'parcel-list']);
  const list = data.nodes.find(({ id }) => id === 'parcel-list');
  assert.deepEqual(list.states[1], {
    id: 'with-parcels',
    title: 'With parcels',
    when: 'The account has at least one parcel',
    image: { path: 'images/92193c6d5c411044f074cac5d0a8b34efa6178859d2fde7c2032ac3b9cb005d7.webp', width: 390, height: 844 },
    variants: [
      {
        theme: 'dark',
        image: { path: 'images/f63149017faf08ef700675a9ee47ca4af84b280cbcbb40be7f4815ed73ac5c5b.webp', width: 390, height: 844 },
      },
    ],
  });
});

// Case and the start of the only finding, whose level depends on --strict.
const cases = [
  ['dangling-exit', 'nodes/start.md:7 LEVEL dangling-exit exits[0].to'],
  ['alias-in-exit', 'nodes/start.md:7 LEVEL alias-in-exit exits[0].to'],
  ['state-without-image', 'nodes/welcome.md LEVEL state-without-image states[0].image'],
  ['node-without-state', 'nodes/welcome.md LEVEL node-without-state states'],
  ['missing-image-file', 'nodes/welcome.md:8 LEVEL missing-image-file states[0].image'],
];

for (const [name, start] of cases) {
  test(`build reports ${name} as a warning, and as an error with --strict`, () => {
    // The status is set here because a draft is exempt from the image requirement.
    const source = join(root, 'examples/invalid', name);
    const files = Object.fromEntries(
      readdirSync(join(source, 'nodes')).map((file) => [
        `nodes/${file}`,
        readFileSync(join(source, 'nodes', file), 'utf8').replace(/\n---\n/, '\nstatus: verified\n---\n'),
      ]),
    );
    const dir = graph({ 'flows.yaml': readFileSync(join(source, 'flows.yaml'), 'utf8'), ...files });

    const lenient = build(dir);
    assert.deepEqual(starts(lenient.lines.slice(0, -1)), [start.replace('LEVEL', 'warning')]);
    assert.match(lenient.lines.at(-1), /^build: OK \(\d nodes?, \d edges?\) -> dist\/index\.html$/);
    assert.equal(lenient.status, 0);

    const strict = build(dir, '--strict');
    assert.deepEqual(starts(strict.lines), [start.replace('LEVEL', 'error'), 'build']);
    assert.equal(strict.lines.at(-1), 'build: 1 error in 1 file');
    assert.equal(strict.status, 1);
    assert.ok(!existsSync(join(strict.cwd, 'dist')));
  });
}

test('an image that is still a Git LFS pointer is a placeholder, and an error with --strict', () => {
  const dir = graph({
    'nodes/start.md': node('start', `status: draft\nstates:\n  - id: default\n    image: ${IMAGE}\n`),
    [IMAGE]: POINTER,
  });
  const lenient = build(dir, '--out', 'site');
  assert.equal(
    lenient.lines[0],
    `nodes/start.md:9 warning lfs-pointer states[0].image: ${IMAGE} is a Git LFS pointer, not the image. Fix: run "git lfs pull" and build again.`,
  );
  assert.equal(lenient.lines[1], 'build: OK (1 node, 0 edges) -> site/index.html');
  assert.equal(dataOf(join(lenient.cwd, 'site')).nodes[0].states[0].image, undefined);
  assert.ok(!existsSync(join(lenient.cwd, 'site', IMAGE)));

  const strict = build(dir, '--strict');
  assert.deepEqual(starts(strict.lines), ['nodes/start.md:9 error lfs-pointer states[0].image', 'build']);
  assert.equal(strict.status, 1);
});

test('a draft may lack images under --strict, also when its status is left out', () => {
  const dir = graph({
    'nodes/a.md': node('a', 'status: draft\n'),
    'nodes/b.md': node('b', 'states:\n  - id: default\n'),
  });
  const { status, lines } = build(dir, '--strict');
  assert.deepEqual(starts(lines), [
    'nodes/a.md warning node-without-state states',
    'nodes/b.md warning state-without-image states[0].image',
    'build',
  ]);
  assert.equal(status, 0);
});

test('the viewer uses the language of the graph when it has labels in it, and English otherwise', () => {
  const languageOf = (line) => {
    const { cwd } = build(graph({ 'flows.yaml': FLOWS.replace('app: Test\n', `app: Test\n${line}`), 'nodes/a.md': node('a') }));
    const [, page] = /<html lang="(.*?)">/.exec(readFileSync(join(cwd, 'dist/index.html'), 'utf8'));
    assert.equal(dataOf(join(cwd, 'dist')).language, page);
    return page;
  };
  assert.deepEqual(['', 'language: cs\n', 'language: CS-cz\n', 'language: x-internal\n'].map(languageOf), ['en', 'cs', 'cs', 'en']);
});

test('an edge that leads to no node is left out', () => {
  const dir = graph({
    'nodes/a.md': node('a', 'aliases:\n  - old\nexits:\n  - to: b\n  - to: old\n  - to: nowhere\n').replace('screen', 'gate'),
    'nodes/b.md': node('b').replace('screen', 'gate'),
  });
  const { cwd, lines } = build(dir);
  assert.equal(lines.at(-1), 'build: OK (2 nodes, 1 edge) -> dist/index.html');
  assert.deepEqual(dataOf(join(cwd, 'dist')).edges, [{ from: 'a', to: 'b', kind: 'main', status: 'inferred' }]);
});

test('exits of an external node are left out without a finding, wherever they lead', () => {
  const dir = graph({
    'nodes/a.md': node('a', 'aliases:\n  - old\nexits:\n  - to: website\n').replace('screen', 'gate'),
    'nodes/website.md': node('website', 'exits:\n  - to: a\n  - to: old\n  - to: nowhere\n').replace('screen', 'external'),
  });
  const { cwd, lines } = build(dir, '--strict');
  assert.equal(lines.length, 1);
  assert.deepEqual(dataOf(join(cwd, 'dist')).edges, [{ from: 'a', to: 'website', kind: 'main', status: 'inferred' }]);
});

test('build prints the validate findings and writes nothing for an invalid graph', () => {
  const { cwd, status, lines } = build(join(root, 'examples/invalid/invalid-value'));
  assert.match(lines[0], / error invalid-value kind: /);
  assert.deepEqual(lines.slice(1), ['build: skipped, fix the errors above first']);
  assert.equal(status, 1);
  assert.ok(!existsSync(join(cwd, 'dist')));
});

test('texts of the graph cannot add markup or load anything from the network', () => {
  const dir = graph({
    'flows.yaml': FLOWS.replace('app: Test', 'app: "</title><script>alert(1)</script>"'),
    'nodes/a.md': node(
      'a',
      'status: draft\n',
      '**Bold** <img src="https://example.com/x.png">\n\n![shot](https://example.com/y.png)\n\n[bad](javascript:alert)\n',
    ).replace('title: Title', 'title: "</script><b>"'),
  });
  const { cwd } = build(dir);
  const html = readFileSync(join(cwd, 'dist/index.html'), 'utf8');
  assert.equal(html.match(/<script/g).length, 2);
  assert.equal(html.match(/<\/title>/g).length, 1);
  const { title, description } = dataOf(join(cwd, 'dist')).nodes[0];
  assert.equal(title, '</script><b>');
  assert.match(description, /<strong>Bold<\/strong>/);
  assert.doesNotMatch(description, /<img|href="javascript/);
});

test('build refuses to write into the graph and other commands refuse its options', () => {
  const dir = graph({ 'nodes/a.md': node('a') });
  const own = build(dir, '--out', dir);
  assert.match(own.stderr, /^The output directory is the graph itself\. .*--out/);
  assert.equal(own.status, 2);

  const { status, stderr } = spawnSync(process.execPath, [join(root, 'dist/cli.js'), 'lint', '--strict', '--dir', dir], {
    encoding: 'utf8',
  });
  assert.match(stderr, /^--strict is an option of build, not of lint\./);
  assert.equal(status, 2);
});
