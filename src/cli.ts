#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { join } from 'node:path';
import { count, type Finding, formatFinding, sortFindings, summarize } from './findings.js';
import { buildFindings, checkOutput, viewerData, writeSite } from './build.js';
import { CannotRunError, type Graph, loadGraph } from './graph.js';
import { impact } from './impact.js';
import { lint } from './lint.js';
import { validate } from './validate.js';

interface Command {
  /** Name of the required argument, if the command takes one. */
  argument?: string;
  /** Options besides --dir. */
  options?: (keyof Options)[];
  description: string;
  run: (graph: Graph, argument: string, options: Options) => number;
}

interface Options {
  out?: string;
  strict?: boolean;
}

const commands: Record<string, Command> = {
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
  impact: {
    argument: 'dependency',
    description: 'List the nodes that depend on a feature flag, a Remote Config key or an API',
    run: (graph, dependency) => {
      const invalid = validate(graph);
      if (invalid.length === 0) {
        for (const line of impact(graph, dependency)) console.log(line);
        return 0;
      }
      printFindings(invalid);
      console.log('impact: skipped, fix the errors above first');
      return 1;
    },
  },
  build: {
    options: ['out', 'strict'],
    description: 'Build a static website that shows the graph',
    run: (graph, _, { out = 'dist', strict = false }) => {
      checkOutput(graph, out);
      const invalid = validate(graph);
      if (invalid.length > 0) {
        printFindings(invalid);
        console.log('build: skipped, fix the errors above first');
        return 1;
      }
      const findings = buildFindings(graph, strict);
      if (findings.some(({ level }) => level === 'error')) return report('build', graph, findings);
      printFindings(findings);
      const data = viewerData(graph);
      writeSite(graph, data, out);
      const size = `${count(data.nodes.length, 'node')}, ${count(data.edges.length, 'edge')}`;
      console.log(`build: OK (${size}) -> ${join(out, 'index.html')}`);
      return 0;
    },
  },
};

const synopsis = (name: string, { argument }: Command) => (argument === undefined ? name : `${name} <${argument}>`);

const help = `Usage: screengraph <command> [--dir <path>]

Commands:
${Object.entries(commands)
  .map(([name, command]) => `  ${synopsis(name, command).padEnd(21)}${command.description}`)
  .join('\n')}

Options:
  --dir <path>  Root of the graph repository (default: current directory)
  --out <path>  Output directory of build (default: dist)
  --strict      Let build fail when an edge or an image is missing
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
  const [name, ...rest] = positionals;
  if (name === undefined || !Object.hasOwn(commands, name)) {
    const problem = name === undefined ? 'No command given' : `Unknown command "${name}"`;
    throw new CannotRunError(`${problem}. Use one of the commands ${Object.keys(commands).join(', ')}.`);
  }
  const command = commands[name]!;
  for (const option of ['out', 'strict'] as const) {
    if (values[option] !== undefined && !command.options?.includes(option)) {
      throw new CannotRunError(`--${option} is an option of build, not of ${name}.`);
    }
  }
  try {
    return runCommand(command, rest, values.dir, values);
  } catch (error) {
    if (command.argument === undefined || !(error instanceof CannotRunError)) throw error;
    throw new CannotRunError(`${error.message}\nUsage: screengraph ${synopsis(name, command)} [--dir <path>]`);
  }
}

function runCommand(command: Command, args: string[], dir: string | undefined, options: Options): number {
  const argument = command.argument === undefined ? '' : args.shift();
  if (command.argument !== undefined && !argument) throw new CannotRunError(`No ${command.argument} given.`);
  const [extra] = args;
  if (extra !== undefined) {
    throw new CannotRunError(`Unexpected argument "${extra}". To check another directory, pass --dir ${extra}.`);
  }
  return command.run(loadGraph(dir), argument!, options);
}

function parseArguments(args: string[]) {
  try {
    return parseArgs({
      args,
      allowPositionals: true,
      options: {
        dir: { type: 'string' },
        out: { type: 'string' },
        strict: { type: 'boolean' },
        help: { type: 'boolean' },
        version: { type: 'boolean' },
      },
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
