import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import MarkdownIt from 'markdown-it';
import { fieldName, type FieldPath, type Finding } from './findings.js';
import { CannotRunError, type Graph, lfsPointerHash, listFiles, type NodeFile } from './graph.js';
import { lint } from './lint.js';
import { type ViewerData, type ViewerImage, viewerLanguage, type ViewerNode } from './viewer-data.js';

const missingImage = new Set(['state-without-image', 'node-without-state']);
const reported = new Set(['dangling-exit', 'alias-in-exit', 'missing-image-file', ...missingImage]);

/** What the viewer cannot show as written. Assumes a graph without `validate` findings. */
export function buildFindings(graph: Graph, strict: boolean): Finding[] {
  const drafts = new Set(graph.nodes.filter(({ data }) => isDraft(data)).map(({ path }) => path));
  return [...lint(graph).filter(({ code }) => reported.has(code)), ...graph.nodes.flatMap((node) => lfsPointers(graph, node))].map(
    (finding) => {
      const exempt = missingImage.has(finding.code) && drafts.has(finding.file);
      return { ...finding, level: strict && !exempt ? 'error' : 'warning' };
    },
  );
}

const isDraft = ({ status }: { status?: string }) => (status ?? 'draft') === 'draft';

function lfsPointers(graph: Graph, node: NodeFile): Finding[] {
  const images = new Set(listFiles(graph.dir, 'images').map((name) => `images/${name}`));
  const references = (node.data.states ?? []).flatMap((state, index): { path: FieldPath; image: string | undefined }[] => [
    { path: ['states', index, 'image'], image: state.image },
    ...(state.variants ?? []).map(({ image }, variant) => ({ path: ['states', index, 'variants', variant, 'image'], image })),
  ]);
  return references.flatMap(({ path, image }) => {
    if (image === undefined || !images.has(image)) return [];
    if (lfsPointerHash(readFileSync(join(graph.dir, image))) === undefined) return [];
    return [
      {
        file: node.path,
        line: node.lineOf(path),
        level: 'error',
        code: 'lfs-pointer',
        field: fieldName(path),
        problem: `${image} is a Git LFS pointer, not the image`,
        fix: 'run "git lfs pull" and build again',
      },
    ];
  });
}

export function viewerData(graph: Graph): ViewerData {
  const { app, language = 'en', platforms, conditions = {}, flows } = graph.flows!.data;
  const files = new Set(listFiles(graph.dir, 'images').map((name) => `images/${name}`));
  const ids = new Set(graph.nodes.map(({ data }) => data.id));
  const condition = (when: string | undefined) => (when !== undefined && Object.hasOwn(conditions, when) ? conditions[when] : when);
  const image = (path: string | undefined): ViewerImage | undefined => {
    if (path === undefined || !files.has(path)) return undefined;
    const content = readFileSync(join(graph.dir, path));
    return lfsPointerHash(content) === undefined ? { path, ...webpSize(content) } : undefined;
  };

  const nodes = graph.nodes.map(({ data, body }): ViewerNode => {
    const states = data.states ?? [];
    return {
      id: data.id,
      title: data.title,
      kind: data.kind,
      status: data.status ?? 'draft',
      flow: data.flow,
      visibility: data.visibility ?? 'internal',
      owner: data.owner,
      aliases: data.aliases ?? [],
      dependsOn: data.depends_on ?? [],
      source: data.source ?? [],
      links: data.links ?? [],
      description: markdown.render(body),
      states: states.map(({ id, title, when, image: path, variants = [] }) => ({
        id,
        title,
        when: condition(when),
        // Variants are screenshots of the same state, so the first one stands in for a state without its own.
        image: image(path ?? variants[0]?.image),
        variants: variants.map((variant) => ({ ...variant, image: image(variant.image) })),
      })),
    };
  });
  const used = new Set(nodes.map(({ flow }) => flow));
  return {
    app,
    language: viewerLanguage(language) ?? 'en',
    platforms: Object.entries(platforms).map(([id, { title = id, commit }]) => ({ id, title, commit })),
    flows: [
      ...Object.entries(flows).map(([id, { title, start }]) => ({ id, title, start })),
      ...[...used].filter((id) => !Object.hasOwn(flows, id)).map((id) => ({ id, title: id })),
    ].filter(({ id }) => used.has(id)),
    nodes,
    // An external node has no exits; those written for version 0.1.0 are left out.
    edges: graph.nodes.filter(({ data }) => data.kind !== 'external').flatMap(({ data }) =>
      (data.exits ?? [])
        .filter(({ to }) => ids.has(to))
        .map(({ to, on, when, kind = 'main', status = 'inferred' }) => ({
          from: data.id,
          to,
          on,
          when: condition(when),
          kind,
          status,
        })),
    ),
  };
}

// Raw HTML stays text, and images are off because the viewer must not load anything from the network.
const markdown = new MarkdownIt().disable('image');
markdown.renderer.rules['link_open'] = (tokens, index, options, _, renderer) => {
  tokens[index]!.attrSet('target', '_blank');
  tokens[index]!.attrSet('rel', 'noreferrer');
  return renderer.renderToken(tokens, index, options);
};

/** Size from the header of a WebP file; the viewer needs it before the image is loaded. */
function webpSize(content: Buffer): { width: number; height: number } {
  const format = content.subarray(12, 16).toString('latin1');
  if (format === 'VP8X' && content.length >= 30) {
    return { width: content.readUIntLE(24, 3) + 1, height: content.readUIntLE(27, 3) + 1 };
  }
  if (format === 'VP8L' && content.length >= 25) {
    const bits = content.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  if (format === 'VP8 ' && content.length >= 30) {
    return { width: content.readUInt16LE(26) & 0x3fff, height: content.readUInt16LE(28) & 0x3fff };
  }
  // Not a WebP image; the browser shows it as broken in the frame of a phone screenshot.
  return { width: 390, height: 844 };
}

/** Throws when writing to `out` would mix the site with the files of the graph. */
export function checkOutput(graph: Graph, out: string): void {
  if (resolve(out) !== resolve(graph.dir)) return;
  throw new CannotRunError('The output directory is the graph itself. Pass another directory with --out <path>.');
}

export function writeSite(graph: Graph, data: ViewerData, out: string): void {
  const states = data.nodes.flatMap((node) => node.states);
  const images = [...states, ...states.flatMap(({ variants }) => variants)].flatMap(({ image }) => image?.path ?? []);
  mkdirSync(join(out, 'images'), { recursive: true });
  for (const image of new Set(images)) copyFileSync(join(graph.dir, image), join(out, image));
  for (const name of ['viewer.js', 'viewer.css']) {
    copyFileSync(new URL(`./viewer/${name}`, import.meta.url), join(out, name));
  }
  writeFileSync(join(out, 'index.html'), page(data));
}

function page(data: ViewerData): string {
  // The data is inside the page because a page opened from disk cannot fetch a file next to it.
  return `<!doctype html>
<html lang="${data.language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${markdown.utils.escapeHtml(data.app)} - screengraph</title>
<link rel="icon" href="data:,">
<link rel="stylesheet" href="viewer.css">
</head>
<body>
<script type="application/json" id="graph">${JSON.stringify(data).replaceAll('<', '\\u003c')}</script>
<script src="viewer.js"></script>
</body>
</html>
`;
}
