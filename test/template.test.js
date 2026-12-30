import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (path) => readFileSync(join(root, path), 'utf8');
const temp = mkdtempSync(join(tmpdir(), 'screengraph-template-'));
after(() => rmSync(temp, { recursive: true }));

// Needs the image of the template, see `git lfs pull` in AGENTS.md.
test('npm run check passes in a copy of the template', () => {
  const copy = join(temp, 'copy');
  cpSync(join(root, 'template'), copy, {
    recursive: true,
    filter: (path) => !/[\\/](node_modules|dist)$/.test(path),
  });
  // Stands in for `npm install`: the command built from this repository.
  const bin = join(copy, 'node_modules/.bin');
  mkdirSync(bin, { recursive: true });
  writeFileSync(join(bin, 'screengraph'), `#!/bin/sh\nexec "${process.execPath}" "${join(root, 'dist/cli.js')}" "$@"\n`, {
    mode: 0o755,
  });

  const { status, stdout, stderr } = spawnSync('npm', ['run', 'check'], { cwd: copy, encoding: 'utf8' });
  assert.equal(status, 0, stdout + stderr);
  assert.deepEqual(
    stdout.split('\n').filter((line) => /^\w+: |^\S+ (error|warning) /.test(line)),
    ['validate: OK (1 node, 1 flow)', 'lint: OK (1 node, 1 flow)', 'build: OK (1 node, 0 edges) -> dist/index.html'],
  );
  assert.equal(readdirSync(join(copy, 'dist/images')).length, 1);
  assert.ok(existsSync(join(copy, 'dist/index.html')));
});

test('the template installs the version of this repository', () => {
  const { version } = JSON.parse(read('package.json'));
  assert.equal(JSON.parse(read('template/package.json')).devDependencies.screengraph, version);
});

const agents = read('template/AGENTS.md');
const example = (language, start) => {
  const blocks = [...agents.matchAll(/^```(\w+)\n(.*?)^```$/gms)];
  return blocks.find((block) => block[1] === language && block[2].startsWith(start))[2];
};

test('the examples in the AGENTS.md of the template pass validate', () => {
  const dir = join(temp, 'examples');
  mkdirSync(join(dir, 'nodes'), { recursive: true });
  writeFileSync(join(dir, 'flows.yaml'), example('yaml', 'schema:'));
  writeFileSync(join(dir, 'nodes/sign-in.md'), example('markdown', '---\nid: sign-in\n'));
  const { stdout } = spawnSync(process.execPath, [join(root, 'dist/cli.js'), 'validate', '--dir', dir], { encoding: 'utf8' });
  assert.equal(stdout, 'validate: OK (1 node, 1 flow)\n');
});

test('the AGENTS.md of the template names every field and allowed value of the schemas', () => {
  const names = new Set();
  const collect = (schema) => {
    if (typeof schema !== 'object' || schema === null) return;
    for (const [key, value] of Object.entries(schema)) {
      if (key === 'properties') Object.keys(value).forEach((name) => names.add(name));
      if (key === 'enum') value.forEach((name) => names.add(name));
      collect(value);
    }
  };
  collect(JSON.parse(read('schema/flows.schema.json')));
  collect(JSON.parse(read('schema/node.schema.json')));
  // In the tables a field stands alone in code quotes or at the end of a path, such as `flows.<id>.title`.
  const missing = [...names].filter((name) => !new RegExp(`\`([\\w<>.]+\\.)?${name}\``).test(agents));
  assert.deepEqual(missing, []);
});
