import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { type Alias, isAlias, isMap, isScalar, isSeq, LineCounter, parseDocument, visit } from 'yaml';
import type { FieldPath, Finding } from './findings.js';
import type { ViewerEdge, ViewerNode } from './viewer-data.js';

/** `flows.yaml` as far as the commands read it; the full definition is in `schema/`. */
export interface Flows {
  app: string;
  language?: string;
  platforms: Record<string, { title?: string; commit?: string }>;
  conditions?: Record<string, string>;
  flows: Record<string, { title: string; start?: string }>;
}

/** Header of a node file as far as the commands read it; the full definition is in `schema/`. */
export interface NodeHeader {
  id: string;
  title: string;
  kind: ViewerNode['kind'];
  flow: string;
  status?: ViewerNode['status'];
  visibility?: ViewerNode['visibility'];
  owner?: string;
  aliases?: string[];
  depends_on?: string[];
  source?: { file: string; preview?: string; platform?: string }[];
  links?: { title: string; url: string }[];
  states?: State[];
  exits?: { to: string; on?: string; when?: string; kind?: ViewerEdge['kind']; status?: ViewerEdge['status'] }[];
}

export interface State {
  id: string;
  title?: string;
  image?: string;
  when?: string;
  variants?: { image: string; platform?: string; locale?: string; theme?: 'light' | 'dark' }[];
}

/** YAML of one file. `T` holds only for a graph without `validate` findings. */
export interface GraphFile<T> {
  /** Path relative to the root of the graph. */
  path: string;
  data: T;
  /** Line of a field, or undefined when the file does not have it. */
  lineOf(field: FieldPath): number | undefined;
}

export interface NodeFile extends GraphFile<NodeHeader> {
  /** Markdown below the header. */
  body: string;
}

export interface Graph {
  dir: string;
  /** Undefined when the file could not be read as YAML. */
  flows: GraphFile<Flows> | undefined;
  /** Node files that could be read, sorted by path. */
  nodes: NodeFile[];
  /** One finding for each file that could not be read. */
  unreadable: Finding[];
}

/** The command cannot run at all; the message says what to do. */
export class CannotRunError extends Error {}

export function loadGraph(dir: string | undefined): Graph {
  const root = dir ?? '.';
  if (!existsSync(root) || !statSync(root).isDirectory()) {
    throw new CannotRunError(`No directory ${root}. Pass the root of a graph repository with --dir <path>.`);
  }
  if (!existsSync(join(root, 'flows.yaml'))) {
    throw new CannotRunError(
      `No flows.yaml in ${dir ?? 'the current directory'}. Run the command in the root of a graph repository or pass --dir <path>.`,
    );
  }

  const unreadable: Finding[] = [];
  const read = <F extends GraphFile<unknown>>(path: string, parse: (path: string, text: string) => F | Finding) => {
    const result = parse(path, readFileSync(join(root, path), 'utf8'));
    if ('data' in result) return result;
    unreadable.push(result);
    return undefined;
  };
  const flows = read('flows.yaml', parseYaml<Flows>);
  const nodes = listFiles(root, 'nodes')
    .filter((name) => name.endsWith('.md'))
    .map((name) => read(`nodes/${name}`, parseNode))
    .filter((file) => file !== undefined);
  return { dir: root, flows, nodes, unreadable };
}

/** Names of the files directly in a directory of the graph, without hidden ones. */
export function listFiles(root: string, directory: string): string[] {
  const path = join(root, directory);
  if (!existsSync(path)) return [];
  return readdirSync(path, { withFileTypes: true })
    .filter((entry) => !entry.isDirectory() && !entry.name.startsWith('.'))
    .map((entry) => entry.name)
    .sort();
}

/** Nodes of these kinds have a UI of the app or the OS, so their states should have images. */
export function needsImages({ kind }: NodeHeader): boolean {
  return ['screen', 'dialog', 'system'].includes(kind);
}

/** SHA-256 of the image a Git LFS pointer stands for, or undefined when the content is not a pointer. */
export function lfsPointerHash(content: Buffer): string | undefined {
  return /^version https:\/\/git-lfs\.github\.com\/spec\/v1\n(?:.*\n)*?oid sha256:([0-9a-f]{64})\n/.exec(
    content.subarray(0, 1024).toString('latin1'),
  )?.[1];
}

function parseNode(path: string, text: string): NodeFile | Finding {
  const match = /^---[ \t]*\r?\n(?:([\s\S]*?)\r?\n)??---[ \t]*(?:\r?\n|$)/.exec(text);
  if (!match) {
    return {
      file: path,
      level: 'error',
      code: 'missing-header',
      field: '-',
      problem: 'the file does not start with a YAML header',
      fix: 'start the file with a line ---, the fields of the node and another line ---',
    };
  }
  const header = parseYaml<NodeHeader>(path, match[1] ?? '', 1);
  return 'data' in header ? { ...header, body: text.slice(match[0].length) } : header;
}

/** `linesBefore` is the number of lines of the file above the YAML text. */
function parseYaml<T>(path: string, text: string, linesBefore = 0): GraphFile<T> | Finding {
  const lineCounter = new LineCounter();
  const document = parseDocument(text, { lineCounter, prettyErrors: false });
  const lineAt = (offset: number) => lineCounter.linePos(offset).line + linesBefore;

  const parseFinding = (offset: number, problem: string, fix: string): Finding => ({
    file: path,
    line: lineAt(offset),
    level: 'error',
    code: 'yaml-parse',
    field: '-',
    problem,
    fix,
  });
  // Later errors of a file are mostly consequences of the first one.
  const error = document.errors[0];
  if (error) {
    const problem = error.message.split('\n')[0]!.replace(/[.:]$/, '');
    return parseFinding(error.pos[0], problem, 'correct the YAML syntax at or above this line');
  }
  let undefinedAlias: Alias | undefined;
  visit(document, {
    Alias(_, node) {
      if (node.resolve(document)) return undefined;
      undefinedAlias = node;
      return visit.BREAK;
    },
  });
  if (undefinedAlias) {
    return parseFinding(
      undefinedAlias.range![0],
      `the YAML alias *${undefinedAlias.source} is not defined`,
      'put the text in quotes if it is not meant as an alias',
    );
  }

  const lineOf = (field: FieldPath) => {
    let node: unknown = document.contents;
    let offset: number | undefined;
    for (const key of field) {
      if (isAlias(node)) node = node.resolve(document);
      if (isMap(node)) {
        const pair = node.items.find((item) => isScalar(item.key) && String(item.key.value) === key);
        if (!pair) return undefined;
        offset = isScalar(pair.key) ? pair.key.range?.[0] : undefined;
        node = pair.value;
      } else if (isSeq(node) && typeof key === 'number' && key < node.items.length) {
        node = node.items[key];
        offset = (node as { range?: [number, number, number] }).range?.[0];
      } else {
        return undefined;
      }
    }
    return offset === undefined ? undefined : lineAt(offset);
  };
  // An empty file has no fields, so each required one is reported as missing.
  return { path, data: (document.toJS() ?? {}) as T, lineOf };
}
