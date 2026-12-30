# screengraph

Screen-flow docs your coding agent maintains.

screengraph is a declarative, git-versioned format for documenting the screen flows of an app: screenshots are nodes, transitions between them are edges. A coding agent keeps the files up to date, a person reads the result.

> **Status:** v0 is in development. The format, its JSON Schemas, an example and the commands `validate` and `lint` are here; the viewer is not yet.

## File layout

A graph lives in its own git repository:

```text
flows.yaml              app, platforms, named conditions, flows
nodes/<id>.md           one file per node: YAML header and description
images/<sha256>.webp    screenshots, named by their content, in Git LFS
AGENTS.md               instructions for the agent that maintains the graph
```

- [Specification](spec/format.md)
- JSON Schemas: [`flows.yaml`](schema/flows.schema.json), [node header](schema/node.schema.json)
- [Example graph](examples/parcel) of a fictional parcel-tracking app
- [Invalid examples](examples/invalid), one per rule

## Command-line tool

Requires Node.js 22 or newer.

```bash
npm install --save-dev screengraph
```

```bash
npx screengraph validate
npx screengraph lint
```

- `validate` checks that each file is well-formed: YAML, fields, values and unique ids.
- `lint` checks that the files fit together and that the images are there. It runs `validate` first and stops there when that finds errors.

Both check the graph in the current directory; `--dir <path>` checks another one. `lint` works with and without the images fetched from Git LFS.

### Output

Each finding is one line, sorted by file and line. The last line is a summary.

```text
<file>[:<line>] <level> <code> <field>: <what is wrong>. Fix: <what to change>.
```

```text
nodes/sign-in.md:4 error invalid-value kind: "modal" is not allowed; allowed values are screen, dialog, gate, system, external. Fix: set kind to one of the allowed values.
validate: 1 error in 1 file
```

The line is left out when the field is not in the file. The field is `-` when the finding is about the whole file.

| Exit code | Meaning |
|---|---|
| `0` | No errors. There may be warnings. |
| `1` | At least one error. |
| `2` | The command could not run; the reason is on stderr. |

### Finding codes

| Code | Command | Level | Meaning |
|---|---|---|---|
| `yaml-parse` | `validate` | error | The YAML cannot be read. |
| `missing-header` | `validate` | error | A node file does not start with a YAML header. |
| `missing-field` | `validate` | error | A required field is missing. |
| `unknown-field` | `validate` | error | The format has no such field. |
| `invalid-value` | `validate` | error | A value has the wrong type or is not allowed. |
| `invalid-id` | `validate` | error | An id has other characters than lowercase letters, digits and single hyphens. |
| `id-mismatch` | `validate` | error | The id of a node differs from its file name. |
| `duplicate-id` | `validate` | error | Two nodes, aliases or states of a node have the same id. |
| `unsupported-schema` | `validate` | error | The version in `schema` is not supported. |
| `dangling-exit` | `lint` | error | An edge leads to a node that does not exist. |
| `alias-in-exit` | `lint` | error | An edge names a node by its alias. |
| `unknown-flow` | `lint` | error | The flow of a node is not in `flows.yaml`. |
| `unknown-condition` | `lint` | error | A `when` without whitespace is not a condition in `flows.yaml`. |
| `unknown-platform` | `lint` | error | A platform is not in `flows.yaml`. |
| `missing-image-file` | `lint` | error | A referenced image is not in `images/`. |
| `image-hash-mismatch` | `lint` | error | The name of an image is not the SHA-256 of its content. |
| `node-without-state` | `lint` | warning | A screen, dialog or system node has no state. |
| `state-without-image` | `lint` | warning | A state of such a node has neither an image nor a variant. |
| `unreferenced-image` | `lint` | warning | No state or variant references a file in `images/`. |

## License

[MIT](LICENSE)
