import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const temp = mkdtempSync(join(tmpdir(), 'screengraph-'));
after(() => rmSync(temp, { recursive: true }));

function run(args, cwd = root) {
  const { status, stdout, stderr } = spawnSync(process.execPath, [join(root, 'dist/cli.js'), ...args], {
    cwd,
    encoding: 'utf8',
  });
  return { status, stderr, lines: stdout.split('\n').slice(0, -1) };
}

const FLOWS = 'schema: 1\napp: Test\nplatforms:\n  ios: {}\nflows:\n  main:\n    title: Main\n';

/** Writes a graph to a fresh directory; `flows.yaml` is added unless given. */
function graph(files) {
  const dir = mkdtempSync(join(temp, 'graph-'));
  for (const [name, content] of Object.entries({ 'flows.yaml': FLOWS, ...files })) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), content);
  }
  return dir;
}

const node = (id, extra = '', kind = 'gate') =>
  `---\nid: ${id}\ntitle: Title\nkind: ${kind}\nflow: main\n${extra}---\n`;

const SHA = '53a185ca6ff4b5758c4b18604568a9a170ff913ad402e6b271da2c467b497fd1';

// Case, command that reports it, and the start of the only finding.
const invalid = [
  ['yaml-parse', 'validate', 'nodes/start.md:5 error yaml-parse -: '],
  ['missing-header', 'validate', 'nodes/start.md error missing-header -: '],
  ['missing-field', 'validate', 'nodes/start.md error missing-field title: '],
  ['unknown-field', 'validate', 'nodes/welcome.md:8 error unknown-field states[0].titel: '],
  ['invalid-value', 'validate', 'nodes/start.md:4 error invalid-value kind: '],
  ['invalid-id', 'validate', 'nodes/Sign_In.md:2 error invalid-id id: '],
  ['id-mismatch', 'validate', 'nodes/start.md:2 error id-mismatch id: '],
  ['duplicate-id', 'validate', 'nodes/welcome.md:7 error duplicate-id aliases[0]: '],
  ['unsupported-schema', 'validate', 'flows.yaml:1 error unsupported-schema schema: '],
  ['invalid-language', 'validate', 'flows.yaml:3 error invalid-language language: '],
  ['invalid-start', 'validate', 'flows.yaml:8 error invalid-start flows.main.start: '],
  ['dangling-exit', 'lint', 'nodes/start.md:7 error dangling-exit exits[0].to: '],
  ['alias-in-exit', 'lint', 'nodes/start.md:7 error alias-in-exit exits[0].to: '],
  ['unknown-flow', 'lint', 'nodes/start.md:5 error unknown-flow flow: '],
  ['unknown-condition', 'lint', 'nodes/start.md:8 error unknown-condition exits[0].when: '],
  ['unknown-platform', 'lint', 'nodes/welcome.md:9 error unknown-platform states[0].variants[0].platform: '],
  ['missing-image-file', 'lint', 'nodes/welcome.md:8 error missing-image-file states[0].image: '],
  ['image-hash-mismatch', 'lint', 'nodes/welcome.md:8 error image-hash-mismatch states[0].image: '],
  ['state-without-image', 'lint', 'nodes/welcome.md warning state-without-image states[0].image: '],
  ['node-without-state', 'lint', 'nodes/welcome.md warning node-without-state states: '],
  ['unreferenced-image', 'lint', `images/${SHA}.webp warning unreferenced-image -: `],
  ['flow-without-start', 'lint', 'flows.yaml warning flow-without-start flows.main.start: '],
  ['exit-from-external', 'lint', 'nodes/website.md:6 warning exit-from-external exits: '],
  ['unsupported-language', 'lint', 'flows.yaml:3 warning unsupported-language language: '],
];

for (const [name, command, start] of invalid) {
  test(`${command} reports exactly one finding on examples/invalid/${name}`, () => {
    const { status, lines, stderr } = run([command, '--dir', `examples/invalid/${name}`]);
    const level = start.includes(' warning ') ? 'warning' : 'error';
    assert.equal(stderr, '');
    assert.equal(lines.length, 2);
    assert.equal(lines[0].slice(0, start.length), start);
    assert.match(lines[0], / Fix: \S.*[.?]$/);
    assert.equal(lines[1], `${command}: 1 ${level} in 1 file`);
    assert.equal(status, level === 'error' ? 1 : 0);
  });

  test(`examples/invalid/README.md lists the file and field of ${name}`, () => {
    const readme = readFileSync(join(root, 'examples/invalid/README.md'), 'utf8');
    const [, file, field] = /^(\S+?)(?::\d+)? \S+ \S+ (\S+): $/.exec(start);
    const row = readme.split('\n').find((line) => line.startsWith(`| \`${name}\` `));
    assert.ok(row.includes(`| \`${file}\` | \`${field}\``), row);
  });
}

test('both commands accept examples/parcel', () => {
  for (const command of ['validate', 'lint']) {
    const { status, lines } = run([command, '--dir', 'examples/parcel']);
    assert.deepEqual(lines, [`${command}: OK (8 nodes, 2 flows)`]);
    assert.equal(status, 0);
  }
});

test('the graph is read from the current directory without --dir', () => {
  const { status, lines } = run(['validate'], graph({ 'nodes/start.md': node('start') }));
  assert.deepEqual(lines, ['validate: OK (1 node, 1 flow)']);
  assert.equal(status, 0);
});

test('--version prints the package version', () => {
  const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  assert.deepEqual(run(['--version']), { status: 0, stderr: '', lines: [version] });
});

test('--help lists each command on one line', () => {
  const { status, lines } = run(['--help']);
  assert.equal(status, 0);
  for (const command of ['validate', 'lint', 'impact <dependency>', 'build']) {
    assert.equal(lines.filter((line) => line.startsWith(`  ${command} `)).length, 1);
  }
});

test('a command that cannot run exits 2 and explains why on stderr', () => {
  const empty = mkdtempSync(join(temp, 'empty-'));
  mkdirSync(join(empty, 'docs'));
  const cases = [
    [['vaildate'], /^Unknown command "vaildate"\. .*validate, lint/],
    [[], /^No command given\. .*validate, lint/],
    [['validate', '--dri', 'docs'], /--dri.*--help/s],
    [['validate', 'docs'], /^Unexpected argument "docs"\. .*--dir docs/],
    [['lint', '--dir', './nowhere'], /^No directory \.\/nowhere\. /],
    [
      ['lint', '--dir', './docs'],
      /^No flows\.yaml in \.\/docs\. Run the command in the root of a graph repository or pass --dir <path>\.\n$/,
    ],
    [['validate'], /^No flows\.yaml in the current directory\. /],
  ];
  for (const [args, message] of cases) {
    const { status, lines, stderr } = run(args, empty);
    assert.match(stderr, message);
    assert.deepEqual(lines, []);
    assert.equal(status, 2);
  }
});

test('invalid-value names the allowed values', () => {
  const dir = graph({ 'nodes/sign-in.md': node('sign-in', '', 'modal') });
  assert.equal(
    run(['validate', '--dir', dir]).lines[0],
    'nodes/sign-in.md:4 error invalid-value kind: "modal" is not allowed; allowed values are screen, dialog, gate, system, external. Fix: set kind to one of the allowed values.',
  );
});

test('dangling-exit offers a new node and the closest id', () => {
  const dir = graph({
    'flows.yaml': `${FLOWS}    start: welcome\n`,
    'nodes/sign-in.md': node('sign-in'),
    'nodes/welcome.md': node('welcome', 'status: verified\nowner: team\nvisibility: public\naliases:\n  - intro\nexits:\n  - to: sign-up\n'),
  });
  assert.equal(
    run(['lint', '--dir', dir]).lines[0],
    'nodes/welcome.md:12 error dangling-exit exits[0].to: no node with id "sign-up". Fix: create nodes/sign-up.md or change "to" to an existing node id (closest: sign-in).',
  );
});

test('validate reports every finding, sorted by file and line', () => {
  const dir = graph({
    'flows.yaml': 'schema: 1\napp: ""\nplatforms:\n  iOS:\nflows: {}\n',
    'nodes/a.md': node('a', 'owner: 404\naliases: home\nlinks:\n  - title: Design\n    url: ftp://example.com\nauthor: me\n'),
    'nodes/b.md': node('b', 'states:\n  - id: one\n    image: shot.png\n  - id: one\n    variants:\n      - image: images/x.webp\n'),
    'nodes/c.md': '---\n---\n',
    'nodes/d.md': '---\ntitle: *missing\n---\n',
  });
  const { status, lines } = run(['validate', '--dir', dir]);
  assert.deepEqual(
    lines.map((line) => line.split(': ')[0]),
    [
      'flows.yaml:2 error invalid-value app',
      'flows.yaml:4 error invalid-id platforms.iOS',
      'flows.yaml:4 error invalid-value platforms.iOS',
      'flows.yaml:5 error invalid-value flows',
      'nodes/a.md:6 error invalid-value owner',
      'nodes/a.md:7 error invalid-value aliases',
      'nodes/a.md:10 error invalid-value links[0].url',
      'nodes/a.md:11 error unknown-field author',
      'nodes/b.md:8 error invalid-value states[0].image',
      'nodes/b.md:9 error duplicate-id states[1].id',
      'nodes/b.md:11 error invalid-value states[1].variants[0]',
      'nodes/b.md:11 error invalid-value states[1].variants[0].image',
      'nodes/c.md error missing-field id',
      'nodes/c.md error missing-field title',
      'nodes/c.md error missing-field kind',
      'nodes/c.md error missing-field flow',
      'nodes/d.md:2 error yaml-parse -',
      'validate',
    ],
  );
  assert.equal(lines.at(-1), 'validate: 17 errors in 5 files');
  assert.equal(status, 1);
});

test('fixes name the expected text', () => {
  const dir = graph({
    'flows.yaml': FLOWS.replace('schema: 1', 'schema: "1"'),
    'nodes/start.md': node('begin'),
    'nodes/welcome.md': node('welcome', 'aliases:\n  - begin\nstates:\n  - id: default\n    titel: Default\n    variants:\n      - image: images/x.webp\n'),
  });
  const { lines } = run(['validate', '--dir', dir]);
  assert.match(lines[0], /unsupported-schema schema: version "1" is not supported; the supported version is 1\. Fix: set schema to 1\.$/);
  assert.match(lines[1], /id-mismatch .* Fix: set id to "start" or rename the file to nodes\/begin\.md\.$/);
  assert.match(lines[2], /duplicate-id aliases\[0\]: "begin" is already the id of nodes\/start\.md\. /);
  assert.match(lines[3], /"titel" is not a known field\. Fix: did you mean "title"\?$/);
  assert.match(lines[4], /variants\[0\]: .*platform, locale, theme/);
  assert.match(lines[5], /variants\[0\]\.image: .*images\/<sha256>\.webp/);
});

test('fixes do not mislead', () => {
  const dir = graph({
    'flows.yaml': FLOWS.replace('ios: {}', 'iOS:\n    commit: 0012345'),
    'nodes/list.md': '---\n- id: list\n---\n',
  });
  assert.deepEqual(run(['validate', '--dir', dir]).lines, [
    'flows.yaml:4 error invalid-id platforms.iOS: "iOS" is not an id; an id has only lowercase letters, digits and single hyphens. Fix: change it to "ios".',
    'flows.yaml:5 error invalid-value platforms.iOS.commit: expected text, found a number. Fix: put the value in quotes.',
    'nodes/list.md error invalid-value -: expected a map of fields, found a list. Fix: write the header as a map of fields.',
    'validate: 3 errors in 2 files',
  ]);
});

test('two nodes with the same id are reported on the file that does not match', () => {
  const dir = graph({ 'nodes/a.md': node('start'), 'nodes/start.md': node('start') });
  assert.deepEqual(
    run(['validate', '--dir', dir]).lines.map((line) => line.split(': ')[0]),
    ['nodes/a.md:2 error id-mismatch id', 'nodes/a.md:2 error duplicate-id id', 'validate'],
  );
});

test('a flow cannot start at a node of another flow', () => {
  const dir = graph({
    'flows.yaml': `${FLOWS}    start: b\n  account:\n    title: Account\n`,
    'nodes/a.md': node('a'),
    'nodes/b.md': node('b').replace('flow: main', 'flow: account'),
  });
  const { status, lines } = run(['validate', '--dir', dir]);
  assert.match(lines[0], /^flows\.yaml:8 error invalid-start flows\.main\.start: the node "b" belongs to the flow "account"\. Fix: /);
  assert.equal(lines.length, 2);
  assert.equal(status, 1);
});

test('a graph written for 0.1.0 has no errors, only warnings of lint', () => {
  const dir = graph({
    'nodes/a.md': node('a', 'exits:\n  - to: website\n'),
    'nodes/website.md': node('website', 'exits:\n  - to: a\n    kind: back\n', 'external'),
  });
  assert.deepEqual(run(['validate', '--dir', dir]).lines, ['validate: OK (2 nodes, 1 flow)']);
  const { status, lines } = run(['lint', '--dir', dir]);
  assert.deepEqual(
    lines.map((line) => line.split(': ')[0]),
    ['flows.yaml warning flow-without-start flows.main.start', 'nodes/website.md:6 warning exit-from-external exits', 'lint'],
  );
  assert.equal(status, 0);
});

test('lint is skipped when validate finds errors', () => {
  const { status, lines } = run(['lint', '--dir', 'examples/invalid/invalid-value']);
  assert.match(lines[0], / error invalid-value kind: /);
  assert.deepEqual(lines.slice(1), ['lint: skipped, fix the errors above first']);
  assert.equal(status, 1);
});

test('lint counts errors and warnings separately and names the ways out', () => {
  const dir = graph({
    'flows.yaml': `${FLOWS}    start: welcome\n`,
    'nodes/start.md': node(
      'start',
      'source:\n  - file: a.kt\n    platform: android\nexits:\n  - to: home\n    when: premium-user\n  - to: constructor\n    when: On a bad day\n',
    ).replace('flow: main', 'flow: constructor'),
    'nodes/welcome.md': node('welcome', 'aliases:\n  - home\nstates:\n  - id: default\n    variants: []\n', 'screen'),
    'nodes/website.md': node('website', 'states:\n  - id: default\n', 'external'),
    'images/.gitkeep': '',
  });
  const { status, lines } = run(['lint', '--dir', dir]);
  assert.deepEqual(
    lines.map((line) => line.split(': ')[0]),
    [
      'nodes/start.md:5 error unknown-flow flow',
      'nodes/start.md:8 error unknown-platform source[0].platform',
      'nodes/start.md:10 error alias-in-exit exits[0].to',
      'nodes/start.md:11 error unknown-condition exits[0].when',
      'nodes/start.md:12 error dangling-exit exits[1].to',
      'nodes/welcome.md warning state-without-image states[0].image',
      'lint',
    ],
  );
  assert.match(lines[0], /defined flows are main\./);
  assert.match(lines[2], /Fix: change "to" to "welcome"\.$/);
  assert.match(lines[3], /Fix: add "premium-user" under conditions in flows\.yaml, or write the condition as a sentence\.$/);
  assert.equal(lines.at(-1), 'lint: 5 errors, 1 warning in 2 files');
  assert.equal(status, 1);
});

test('impact lists the nodes that depend on the argument', () => {
  assert.deepEqual(run(['impact', 'parcels-api', '--dir', 'examples/parcel']), {
    status: 0,
    stderr: '',
    lines: [
      'parcel-detail\tParcel detail\ttracking\tnodes/parcel-detail.md',
      'parcel-list\tParcel list\ttracking\tnodes/parcel-list.md',
      'impact: 2 nodes depend on "parcels-api"',
    ],
  });
  assert.deepEqual(run(['impact', 'flag:live-map'], join(root, 'examples/parcel')).lines, [
    'parcel-detail\tParcel detail\ttracking\tnodes/parcel-detail.md',
    'impact: 1 node depends on "flag:live-map"',
  ]);
});

test('impact sorts by flow, then id, and keeps each node on one line', () => {
  const extra = 'depends_on:\n  - api\n';
  const dir = graph({
    'flows.yaml': `${FLOWS}  account:\n    title: Account\n`,
    'nodes/a.md': node('a', extra),
    'nodes/b.md': node('b', extra).replace('title: Title', 'title: "Two\\n\\tlines"'),
    'nodes/c.md': node('c', extra).replace('flow: main', 'flow: account'),
  });
  assert.deepEqual(run(['impact', 'api', '--dir', dir]).lines, [
    'c\tTitle\taccount\tnodes/c.md',
    'a\tTitle\tmain\tnodes/a.md',
    'b\tTwo lines\tmain\tnodes/b.md',
    'impact: 3 nodes depend on "api"',
  ]);
});

test('impact lists the known dependencies when no node depends on the argument', () => {
  for (const dependency of ['parcel-api', 'Parcels-API']) {
    assert.deepEqual(run(['impact', dependency, '--dir', 'examples/parcel']), {
      status: 0,
      stderr: '',
      lines: [
        `impact: no node depends on "${dependency}"`,
        'Known dependencies: auth-api, flag:live-map, parcels-api, push-notifications',
      ],
    });
  }
  const dir = graph({ 'nodes/start.md': node('start') });
  assert.equal(run(['impact', 'api', '--dir', dir]).lines[1], 'Known dependencies: (none)');
});

test('impact prints the validate findings of an invalid graph instead of a list', () => {
  const { status, lines } = run(['impact', 'api', '--dir', 'examples/invalid/invalid-value']);
  assert.match(lines[0], / error invalid-value kind: /);
  assert.deepEqual(lines.slice(1), ['impact: skipped, fix the errors above first']);
  assert.equal(status, 1);
});

test('impact shows its usage when it cannot run', () => {
  const empty = mkdtempSync(join(temp, 'empty-'));
  const cases = [
    [['impact'], /^No dependency given\./],
    [['impact', ''], /^No dependency given\./],
    [['impact', 'api', 'other'], /^Unexpected argument "other"\./],
    [['impact', 'api'], /^No flows\.yaml in the current directory\. /],
  ];
  for (const [args, message] of cases) {
    const { status, lines, stderr } = run(args, empty);
    assert.match(stderr, message);
    assert.ok(stderr.endsWith('\nUsage: screengraph impact <dependency> [--dir <path>]\n'), stderr);
    assert.deepEqual(lines, []);
    assert.equal(status, 2);
  }
});

test('an image that is a Git LFS pointer gives the same result as the image', () => {
  const content = 'image content';
  const hash = createHash('sha256').update(content).digest('hex');
  const pointer = `version https://git-lfs.github.com/spec/v1\noid sha256:${hash}\nsize ${content.length}\n`;
  const wrong = `images/${'0'.repeat(64)}.webp`;
  const lint = (image, data) =>
    run(['lint', '--dir', graph({
      'flows.yaml': `${FLOWS}    start: a\n`,
      'nodes/a.md': node('a', `states:\n  - id: default\n    image: ${image}\n`, 'screen'),
      [image]: data,
    })]);
  for (const data of [content, pointer]) {
    assert.deepEqual(lint(`images/${hash}.webp`, data).lines, ['lint: OK (1 node, 1 flow)']);
    const { status, lines } = lint(wrong, data);
    assert.equal(status, 1);
    assert.equal(lines.length, 2);
    assert.match(lines[0], new RegExp(`image-hash-mismatch .* Fix: rename to images/${hash}\\.webp and update the reference\\.$`));
  }
});
