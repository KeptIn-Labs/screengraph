#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { count, type Finding, formatFinding, sortFindings, summarize } from './findings.js';
import { CannotRunError, type Graph, loadGraph } from './graph.js';
import { lint } from './lint.js';
import { validate } from './validate.js';

const commands: Record<string, { description: string; run: (graph: Graph) => number }> = {
  validate: {
    description: 'Check that each file of the graph is well-formed',
    run: (graph) => report('validate', graph, validate(graph)),
  },
  lint: {
    description: 'Check that the files fit together and that the images are there',
    run: (graph) => {
      const invalid = validate(graph);
      if (invalid.length === 0) return report('lint', graph, lint(graph));
      printFindings(invalid);
      console.log('lint: skipped, fix the errors above first');
      return 1;
    },
  },
};

const help = `Usage: screengraph <command> [--dir <path>]

Commands:
${Object.entries(commands)
  .map(([name, { description }]) => `  ${name.padEnd(10)}${description}`)
  .join('\n')}

Options:
  --dir <path>  Root of the graph repository (default: current directory)
  --help        Show this help
  --version     Show the version`;

function printFindings(findings: Finding[]): void {
  for (const finding of sortFindings(findings)) console.log(formatFinding(finding));
}

/** Prints the findings and the summary; returns the exit code. */
function report(command: string, { nodes, flows }: Graph, findings: Finding[]): number {
  printFindings(findings);
  if (findings.length === 0) {
    const flowCount = Object.keys(flows!.data.flows).length;
    console.log(`${command}: OK (${count(nodes.length, 'node')}, ${count(flowCount, 'flow')})`);
  } else {
    console.log(`${command}: ${summarize(findings)}`);
  }
  return findings.some(({ level }) => level === 'error') ? 1 : 0;
}

function main(args: string[]): number {
  const { values, positionals } = parseArguments(args);
  if (values.version) {
    console.log(JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version);
    return 0;
  }
  if (values.help) {
    console.log(help);
    return 0;
  }
  const [name, extra] = positionals;
  if (name === undefined || !Object.hasOwn(commands, name)) {
    const problem = name === undefined ? 'No command given' : `Unknown command "${name}"`;
    throw new CannotRunError(`${problem}. Use one of the commands ${Object.keys(commands).join(', ')}.`);
  }
  if (extra !== undefined) {
    throw new CannotRunError(`Unexpected argument "${extra}". To check another directory, pass --dir ${extra}.`);
  }
  return commands[name]!.run(loadGraph(values.dir));
}

function parseArguments(args: string[]) {
  try {
    return parseArgs({
      args,
      allowPositionals: true,
      options: { dir: { type: 'string' }, help: { type: 'boolean' }, version: { type: 'boolean' } },
    });
  } catch (error) {
    throw new CannotRunError(`${(error as Error).message}\nRun screengraph --help to see the options.`);
  }
}

try {
  process.exitCode = main(process.argv.slice(2));
} catch (error) {
  if (!(error instanceof Error)) throw error;
  // An unexpected error, such as an unreadable file, must not look like a finding.
  console.error(error instanceof CannotRunError ? error.message : `screengraph failed: ${error.message}`);
  process.exitCode = 2;
}
