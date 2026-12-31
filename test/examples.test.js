import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';
import { parse } from 'yaml';

const root = fileURLToPath(new URL('..', import.meta.url));
const readJson = (path) => JSON.parse(readFileSync(join(root, path), 'utf8'));

const ajv = new Ajv2020({ allErrors: true });
const validateFlows = ajv.compile(readJson('schema/flows.schema.json'));
const validateNode = ajv.compile(readJson('schema/node.schema.json'));

// Cases a JSON Schema validator rejects: the file at fault and its only error.
const schemaLevel = {
  'missing-field': { file: 'nodes/start.md', path: '', keyword: 'required' },
  'unknown-field': { file: 'nodes/welcome.md', path: '/states/0', keyword: 'additionalProperties' },
  'invalid-value': { file: 'nodes/start.md', path: '/kind', keyword: 'enum' },
  'invalid-id': { file: 'nodes/Sign_In.md', path: '/id', keyword: 'pattern' },
  'unsupported-schema': { file: 'flows.yaml', path: '/schema', keyword: 'const' },
  'invalid-language': { file: 'flows.yaml', path: '/language', keyword: 'pattern' },
};

// Cases that fail before there is anything to hand to a schema.
const headerLevel = {
  'yaml-parse': /YAMLParseError/,
  'missing-header': /no YAML header/,
};

// Cases that need more than one file to detect; every file conforms to its schema.
const graphLevel = [
  'id-mismatch',
  'duplicate-id',
  'dangling-exit',
  'alias-in-exit',
  'unknown-flow',
  'unknown-condition',
  'unknown-platform',
  'missing-image-file',
  'image-hash-mismatch',
  'state-without-image',
  'node-without-state',
  'unreferenced-image',
  'invalid-start',
  'flow-without-start',
  'exit-from-external',
  'unsupported-language',
];

function parseHeader(text) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text);
  if (!match) throw new Error('no YAML header');
  return parse(match[1]);
}

function schemaErrors(dir) {
  const graph = join(root, 'examples', dir);
  const errors = [];
  const check = (validate, file, data) => {
    if (validate(data)) return;
    for (const { instancePath, keyword } of validate.errors) {
      errors.push({ file, path: instancePath, keyword });
    }
  };
  check(validateFlows, 'flows.yaml', parse(readFileSync(join(graph, 'flows.yaml'), 'utf8')));
  for (const name of readdirSync(join(graph, 'nodes'))) {
    check(validateNode, `nodes/${name}`, parseHeader(readFileSync(join(graph, 'nodes', name), 'utf8')));
  }
  return errors;
}

test('examples/parcel conforms to the schemas', () => {
  assert.deepEqual(schemaErrors('parcel'), []);
});

test('language is a well-formed BCP 47 tag', () => {
  const accepts = (language) => validateFlows({ schema: 1, app: 'Test', language, platforms: { ios: {} }, flows: { main: { title: 'Main' } } });
  for (const tag of ['cs', 'EN-us', 'es-419', 'zh-Hant-TW', 'zh-cmn-Hans', 'sl-rozaj-1994', 'de-DE-u-co-phonebk', 'en-x-internal', 'x-internal', 'i-klingon', 'sgn-BE-FR']) {
    assert.ok(accepts(tag), tag);
  }
  for (const tag of ['', 'c', 'cs_CZ', 'cs-', 'cs CZ', 'cs-CZ-CZ', 'cs-u', 'x', 'i-unknown', 'čeština']) assert.ok(!accepts(tag), tag);
});

test('every invalid example is covered', () => {
  const cases = readdirSync(join(root, 'examples/invalid'), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
  const covered = [...Object.keys(schemaLevel), ...Object.keys(headerLevel), ...graphLevel];
  assert.deepEqual(cases.sort(), covered.sort());
});

for (const [name, error] of Object.entries(schemaLevel)) {
  test(`examples/invalid/${name} is rejected by the schemas`, () => {
    assert.deepEqual(schemaErrors(`invalid/${name}`), [error]);
  });
}

for (const [name, message] of Object.entries(headerLevel)) {
  test(`examples/invalid/${name} has no readable header`, () => {
    assert.throws(() => schemaErrors(`invalid/${name}`), message);
  });
}

for (const name of graphLevel) {
  test(`examples/invalid/${name} conforms to the schemas`, () => {
    assert.deepEqual(schemaErrors(`invalid/${name}`), []);
  });
}
