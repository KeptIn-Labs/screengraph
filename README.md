# screengraph

Screen-flow docs your coding agent maintains.

screengraph is a declarative, git-versioned format for documenting the screen flows of an app: screenshots are nodes, transitions between them are edges. A coding agent keeps the files up to date, a person reads the result.

> **Status:** v0 is in development. The format, its JSON Schemas and an example are here; the command-line tool and the viewer are not yet.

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

## License

[MIT](LICENSE)
