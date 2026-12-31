import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { type AnySchemaObject, Ajv2020, type ErrorObject, type ValidateFunction } from 'ajv/dist/2020.js';
import { closest, editDistance, fieldName, type FieldPath, type Finding } from './findings.js';
import type { Flows, Graph, GraphFile, NodeHeader } from './graph.js';

const ajv = new Ajv2020({ allErrors: true, verbose: true });
const compile = (name: string) =>
  ajv.compile(JSON.parse(readFileSync(new URL(`../schema/${name}`, import.meta.url), 'utf8')));
const matchesFlowsSchema = compile('flows.schema.json');
const matchesNodeSchema = compile('node.schema.json');

/** Checks each file on its own, that ids are unique and that flows start at a node of their own. */
export function validate(graph: Graph): Finding[] {
  const flowsFindings = graph.flows ? schemaFindings(graph.flows, matchesFlowsSchema) : [];
  return [
    ...graph.unreadable,
    ...flowsFindings,
    // The shape of the flows is known only when the file conforms to its schema.
    ...(graph.flows && flowsFindings.length === 0 ? invalidStarts(graph, graph.flows) : []),
    ...graph.nodes.flatMap((node) => {
      const findings = schemaFindings(node, matchesNodeSchema);
      const hasId = typeof node.data.id === 'string' && !findings.some(({ field }) => field === 'id');
      return [...findings, ...(hasId ? idMismatch(node) : []), ...duplicateStates(node)];
    }),
    ...duplicateNodes(graph.nodes),
  ];
}

type Problem = Pick<Finding, 'code' | 'problem' | 'fix'>;

function finding(file: GraphFile<unknown>, path: FieldPath, problem: Problem): Finding {
  return { file: file.path, line: file.lineOf(path), level: 'error', field: fieldName(path), ...problem };
}

function schemaFindings(file: GraphFile<unknown>, matches: ValidateFunction): Finding[] {
  if (matches(file.data)) return [];
  const findings: Finding[] = [];
  for (const error of matches.errors!) {
    const path = fieldPath(file.data, error.instancePath);
    const add = (at: FieldPath, problem: Problem) => findings.push(finding(file, at, problem));

    if (error.instancePath === '/schema') {
      // A version of the wrong type breaks both `type` and `const`.
      if (error.keyword === 'const') add(path, unsupportedSchema(error));
    } else if (error.instancePath === '/language' && error.keyword === 'pattern') {
      add(path, {
        code: 'invalid-language',
        problem: `${JSON.stringify(error.data)} is not a BCP 47 language tag`,
        fix: 'write a tag such as "cs" or "pt-BR"',
      });
    } else if (error.propertyName !== undefined || error.schemaPath.includes('/anyOf/')) {
      // Details of a `propertyNames` or `anyOf` error, which is reported itself.
    } else if (error.keyword === 'propertyNames') {
      const name: string = error.params['propertyName'];
      add([...path, name], invalidId(name));
    } else if (error.keyword === 'required') {
      const name: string = error.params['missingProperty'];
      add([...path, name], missingField(name, error.parentSchema!['properties'][name]));
    } else if (error.keyword === 'additionalProperties') {
      const name: string = error.params['additionalProperty'];
      add([...path, name], unknownField(name, Object.keys(error.parentSchema!['properties'])));
    } else if (error.keyword === 'pattern' && error.schemaPath.startsWith('#/$defs/id/')) {
      const problem = invalidId(error.data as string);
      const id = slug(error.data as string);
      const rename = error.instancePath === '/id' && id && file.path !== `nodes/${id}.md`;
      add(path, rename ? { ...problem, fix: `${problem.fix} and rename the file to nodes/${id}.md` } : problem);
    } else {
      add(path, invalidValue(error, String(path.findLast((key) => typeof key === 'string') ?? 'the header')));
    }
  }
  return findings;
}

/** Turns a JSON Pointer into a path; a segment is an index only inside a list. */
function fieldPath(data: unknown, pointer: string): FieldPath {
  let value = data;
  return pointer
    .split('/')
    .slice(1)
    .map((segment) => {
      const name = segment.replaceAll('~1', '/').replaceAll('~0', '~');
      const key = Array.isArray(value) ? Number(name) : name;
      value = (value as Record<string | number, unknown>)[key];
      return key;
    });
}

function unsupportedSchema(error: ErrorObject): Problem {
  const supported = error.params['allowedValue'];
  return {
    code: 'unsupported-schema',
    problem: `version ${JSON.stringify(error.data)} is not supported; the supported version is ${supported}`,
    fix: `set schema to ${supported}`,
  };
}

function invalidId(id: string): Problem {
  const suggestion = slug(id);
  return {
    code: 'invalid-id',
    problem: `${JSON.stringify(id)} is not an id; an id has only lowercase letters, digits and single hyphens`,
    fix: suggestion ? `change it to "${suggestion}"` : 'choose an id such as "sign-in"',
  };
}

function slug(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/\p{Mark}/gu, '')
    // Split "parcelList" but not "iOS".
    .replace(/([a-z0-9]{2})([A-Z])/g, '$1-$2')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function missingField(name: string, schema: AnySchemaObject): Problem {
  const allowed = schema['enum'] ? ` Allowed values are ${schema['enum'].join(', ')}` : '';
  return {
    code: 'missing-field',
    problem: 'the required field is missing',
    fix: `add ${name}. ${allowed ? allowed.trim() : withoutPeriod(schema['description'])}`,
  };
}

function unknownField(name: string, known: string[]): Problem {
  const nearest = closest(name, known)!;
  const isTypo = editDistance(name, nearest) <= Math.max(2, name.length / 3);
  return {
    code: 'unknown-field',
    problem: `${JSON.stringify(name)} is not a known field`,
    fix: isTypo
      ? `did you mean "${nearest}"?`
      : `remove it or use one of the known fields ${known.join(', ')} (closest: ${nearest})`,
  };
}

function invalidValue(error: ErrorObject, name: string): Problem {
  const { data, keyword, schema } = error;
  const parentSchema = error.parentSchema!;
  const code = 'invalid-value';
  const value = JSON.stringify(data);
  switch (keyword) {
    case 'enum':
      return {
        code,
        problem: `${value} is not allowed; allowed values are ${(schema as string[]).join(', ')}`,
        fix: `set ${name} to one of the allowed values`,
      };
    case 'anyOf': {
      const fields = (schema as { required: string[] }[]).flatMap(({ required }) => required).join(', ');
      return { code, problem: `none of the fields ${fields} is present`, fix: `add at least one of ${fields}` };
    }
    case 'minLength':
      return { code, problem: 'the text is empty', fix: `write the text of ${name}` };
    case 'minProperties':
      return { code, problem: 'the map is empty', fix: `add at least one entry under ${name}` };
    case 'type':
      return { code, ...wrongType(data, schema as string, parentSchema, name) };
    default:
      return {
        code,
        problem: `${value} is not allowed`,
        fix: `change ${name} to the expected text: ${withoutPeriod(parentSchema['description'])}`,
      };
  }
}

const typeNames: Record<string, string> = { string: 'text', array: 'a list', object: 'a map of fields' };

function wrongType(data: unknown, type: string, schema: AnySchemaObject, name: string): Omit<Problem, 'code'> {
  const expected = typeNames[type] ?? type;
  let fix = `write ${name} as ${expected}`;
  // The value itself is left out: YAML may have changed it, such as 0012 to 12.
  if (type === 'string' && (typeof data === 'number' || typeof data === 'boolean')) fix = 'put the value in quotes';
  if (type === 'array') fix += ', one line starting with "- " for each item';
  if (type === 'object' && data === null && !schema['required'] && !schema['minProperties']) {
    fix += ', or {} when there is none';
  }
  return { problem: `expected ${expected}, found ${describe(data)}`, fix };
}

function describe(data: unknown): string {
  if (data === null) return 'no value';
  if (Array.isArray(data)) return typeNames['array']!;
  return typeNames[typeof data] ?? `a ${typeof data}`;
}

const withoutPeriod = (text: string) => text.replace(/\.$/, '');

function idMismatch(node: GraphFile<NodeHeader>): Finding[] {
  const { id } = node.data;
  const expected = basename(node.path, '.md');
  if (id === expected) return [];
  const rename = `rename the file to nodes/${id}.md`;
  return [
    finding(node, ['id'], {
      code: 'id-mismatch',
      problem: `"${id}" differs from the file name; the expected id is "${expected}"`,
      fix: slug(expected) === expected ? `set id to "${expected}" or ${rename}` : rename,
    }),
  ];
}

// The data may break the schema here, so nothing about its shape is taken for granted.
const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

function duplicateStates(node: GraphFile<NodeHeader>): Finding[] {
  const firstIndex = new Map<string, number>();
  return listOf(node.data.states).flatMap((state, index) => {
    const id = (state as { id?: unknown } | null)?.id;
    if (typeof id !== 'string') return [];
    const first = firstIndex.get(id);
    if (first === undefined) {
      firstIndex.set(id, index);
      return [];
    }
    return [
      finding(node, ['states', index, 'id'], {
        code: 'duplicate-id',
        problem: `"${id}" is already the id of states[${first}] in ${node.path}`,
        fix: 'give each state of the node its own id',
      }),
    ];
  });
}

function invalidStarts({ nodes, unreadable }: Graph, file: GraphFile<Flows>): Finding[] {
  return Object.entries(file.data.flows).flatMap(([flow, { start }]) => {
    // A node file that cannot be read is reported itself.
    if (start === undefined || unreadable.some(({ file: path }) => path === `nodes/${start}.md`)) return [];
    const add = (problem: string, fix: string) => [
      finding(file, ['flows', flow, 'start'], { code: 'invalid-start', problem, fix }),
    ];
    const node = nodes.find(({ data }) => data.id === start);
    if (!node) {
      const nearest = closest(start, nodes.map(({ data }) => data.id).filter((id) => typeof id === 'string'));
      const existing = `change start to the id of a node in the flow "${flow}"`;
      return add(`no node with id "${start}"`, nearest === undefined ? existing : `${existing} (closest id: ${nearest})`);
    }
    // A missing flow is reported on the node.
    if (node.data.flow === undefined || node.data.flow === flow) return [];
    return add(
      `the node "${start}" belongs to the flow "${node.data.flow}"`,
      `change start to the id of a node in the flow "${flow}"`,
    );
  });
}

function duplicateNodes(nodes: GraphFile<NodeHeader>[]): Finding[] {
  interface Claim {
    node: GraphFile<NodeHeader>;
    path: FieldPath;
    id: unknown;
  }
  const ids: Claim[] = nodes.map((node) => ({ node, path: ['id'], id: node.data.id }));
  const matchesFile = ({ node, id }: Claim) => node.path === `nodes/${id}.md`;
  const aliases: Claim[] = nodes.flatMap((node) =>
    listOf(node.data.aliases).map((id, index) => ({ node, path: ['aliases', index], id })),
  );
  // The first claim of an id keeps it: a node named after its file, then other nodes, then aliases.
  const claims = [...ids.filter(matchesFile), ...ids.filter((claim) => !matchesFile(claim)), ...aliases];

  const owners = new Map<string, Claim>();
  return claims.flatMap((claim) => {
    const { node, path, id } = claim;
    if (typeof id !== 'string') return [];
    const owner = owners.get(id);
    if (!owner) {
      owners.set(id, claim);
      return [];
    }
    const role = owner.path[0] === 'id' ? 'the id' : 'an alias';
    return [
      finding(node, path, {
        code: 'duplicate-id',
        problem: `"${id}" is already ${role} of ${owner.node.path}`,
        fix: path[0] === 'id' ? 'give the node its own id' : 'remove the alias or change it to an id no other node uses',
      }),
    ];
  });
}
