import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { closest, fieldName, type FieldPath, type Finding } from './findings.js';
import { type Graph, type GraphFile, lfsPointerHash, listFiles, needsImages, type NodeHeader } from './graph.js';
import { viewerLanguage, viewerLanguages } from './viewer-data.js';

/** Checks the files against each other and against `images/`. The graph has no `validate` findings. */
export function lint(graph: Graph): Finding[] {
  const flows = graph.flows!.data;
  const flowIds = Object.keys(flows.flows);
  const platformIds = Object.keys(flows.platforms);
  const conditionIds = new Set(Object.keys(flows.conditions ?? {}));
  const nodeIds = graph.nodes.map(({ data }) => data.id);
  const aliases = new Map(graph.nodes.flatMap(({ data }) => (data.aliases ?? []).map((alias) => [alias, data.id])));
  const images = new Set(listFiles(graph.dir, 'images').map((name) => `images/${name}`));
  const referencedImages = new Set<string>();
  const hashes = new Map<string, string>();
  const findings: Finding[] = [];

  const lintNode = (node: GraphFile<NodeHeader>) => {
    const add = (level: Finding['level'], code: string, path: FieldPath, problem: string, fix: string) =>
      findings.push({ file: node.path, line: node.lineOf(path), level, code, field: fieldName(path), problem, fix });

    const checkCondition = (path: FieldPath, when: string | undefined) => {
      if (when === undefined || /\s/.test(when) || conditionIds.has(when)) return;
      add(
        'error',
        'unknown-condition',
        path,
        `no condition "${when}" in flows.yaml`,
        `add "${when}" under conditions in flows.yaml, or write the condition as a sentence`,
      );
    };
    const checkPlatform = (path: FieldPath, platform: string | undefined) => {
      if (platform === undefined || platformIds.includes(platform)) return;
      add(
        'error',
        'unknown-platform',
        path,
        `no platform "${platform}" in flows.yaml; defined platforms are ${platformIds.join(', ')}`,
        `change it to a defined platform or add "${platform}" under platforms in flows.yaml`,
      );
    };
    const checkImage = (path: FieldPath, image: string | undefined) => {
      if (image === undefined) return;
      referencedImages.add(image);
      if (!images.has(image)) {
        add('error', 'missing-image-file', path, `${image} does not exist`, 'add the file or reference an existing one');
        return;
      }
      const hash = hashes.get(image) ?? contentHash(join(graph.dir, image));
      hashes.set(image, hash);
      if (image !== `images/${hash}.webp`) {
        add(
          'error',
          'image-hash-mismatch',
          path,
          'the file name is not the SHA-256 of the file content',
          `rename to images/${hash}.webp and update the reference`,
        );
      }
    };

    const { data } = node;
    if (!flowIds.includes(data.flow)) {
      add(
        'error',
        'unknown-flow',
        ['flow'],
        `no flow "${data.flow}" in flows.yaml; defined flows are ${flowIds.join(', ')}`,
        `change it to a defined flow or add "${data.flow}" under flows in flows.yaml`,
      );
    }
    data.source?.forEach(({ platform }, index) => checkPlatform(['source', index, 'platform'], platform));

    if (needsImages(data) && !data.states?.length) {
      add('warning', 'node-without-state', ['states'], `a ${data.kind} has no state`, 'add at least one state with an image');
    }
    data.states?.forEach((state, index) => {
      const path = ['states', index];
      if (needsImages(data) && !state.image && !state.variants?.length) {
        add(
          'warning',
          'state-without-image',
          [...path, 'image'],
          'the state has neither an image nor a variant',
          'add a screenshot to images/ and reference it',
        );
      }
      checkImage([...path, 'image'], state.image);
      checkCondition([...path, 'when'], state.when);
      state.variants?.forEach((variant, variantIndex) => {
        checkImage([...path, 'variants', variantIndex, 'image'], variant.image);
        checkPlatform([...path, 'variants', variantIndex, 'platform'], variant.platform);
      });
    });

    if (data.kind === 'external' && data.exits?.length) {
      add(
        'warning',
        'exit-from-external',
        ['exits'],
        'an external node has no exits; the user returns to the screen they left',
        'remove exits from the node',
      );
      // They are to be removed, so it does not matter where they lead.
      return;
    }
    data.exits?.forEach(({ to, when }, index) => {
      const path = ['exits', index, 'to'];
      const aliasOf = aliases.get(to);
      if (aliasOf !== undefined) {
        add('error', 'alias-in-exit', path, `"${to}" is an alias of the node "${aliasOf}"`, `change "to" to "${aliasOf}"`);
      } else if (!nodeIds.includes(to)) {
        add(
          'error',
          'dangling-exit',
          path,
          `no node with id "${to}"`,
          `create nodes/${to}.md or change "to" to an existing node id (closest: ${closest(to, nodeIds)})`,
        );
      }
      checkCondition(['exits', index, 'when'], when);
    });
  };

  graph.nodes.forEach(lintNode);
  if (flows.language !== undefined && viewerLanguage(flows.language) === undefined) {
    findings.push({
      file: graph.flows!.path,
      line: graph.flows!.lineOf(['language']),
      level: 'warning',
      code: 'unsupported-language',
      field: 'language',
      problem: `the viewer has no labels in "${flows.language}" and uses English; it has them in ${viewerLanguages.join(', ')}`,
      fix: 'remove it, or set one of these languages if the owner of the graph asks for it',
    });
  }
  for (const [id, { start }] of Object.entries(flows.flows)) {
    if (start !== undefined || !graph.nodes.some(({ data }) => data.flow === id)) continue;
    findings.push({
      file: graph.flows!.path,
      level: 'warning',
      code: 'flow-without-start',
      field: fieldName(['flows', id, 'start']),
      problem: 'the flow has nodes but no start',
      fix: 'add start with the id of the node where the flow begins',
    });
  }
  for (const image of images) {
    if (referencedImages.has(image)) continue;
    findings.push({
      file: image,
      level: 'warning',
      code: 'unreferenced-image',
      field: '-',
      problem: 'no state or variant references the image',
      fix: 'delete the file or reference it from a state or a variant',
    });
  }
  return findings;
}

/** SHA-256 of an image, also when Git LFS has not replaced its pointer by the content yet. */
function contentHash(path: string): string {
  const content = readFileSync(path);
  return lfsPointerHash(content) ?? createHash('sha256').update(content).digest('hex');
}
