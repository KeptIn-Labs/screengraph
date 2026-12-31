# screengraph

Screen-flow docs your coding agent maintains.

screengraph is a declarative, git-versioned format for documenting the screen flows of an app: screenshots are nodes, transitions between them are edges. A coding agent keeps the files up to date, a person reads the result.

![The viewer showing the main path of the example app from its start](assets/viewer.png)

> **Status:** v0 is in development. The format, its JSON Schemas, an example, the command-line tool, the viewer and a template of a graph repository are here.

## Start a graph repository

[`template/`](template) is the starting point: a graph with one sample node, instructions for a coding agent and CI workflows. It needs Node.js 22 or newer and [Git LFS](https://git-lfs.com).

Set up Git LFS first, otherwise the clone contains a pointer instead of the sample image:

```bash
git lfs install
```

Copy the directory into a new repository:

```bash
git clone --depth 1 https://github.com/KeptIn-Labs/screengraph.git
```

```bash
cp -R screengraph/template my-app-screens
```

```bash
cd my-app-screens
```

```bash
git init -b main
```

Install the tools and check that everything works:

```bash
npm install
```

```bash
npm run check
```

`dist/index.html` now shows the sample node. Commit the files, then give a coding agent access to the new repository and to the code of your app, and ask it to document a flow. The instructions it needs are in the [`AGENTS.md`](template/AGENTS.md) of the template.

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

- `validate` checks that each file is well-formed: YAML, fields, values and unique ids. It also checks that each flow starts at one of its own nodes.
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
| `invalid-language` | `validate` | error | `language` is not a well-formed BCP 47 tag. |
| `invalid-start` | `validate` | error | The `start` of a flow is not a node, or is a node of another flow. |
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
| `flow-without-start` | `lint` | warning | A flow has nodes but no `start`. |
| `exit-from-external` | `lint` | warning | An external node has exits. |
| `unsupported-language` | `lint` | warning | The viewer has no labels in the `language` that is set and uses English. |
| `lfs-pointer` | `build` | warning | An image is still a Git LFS pointer. |

### Build the viewer

`build` turns the graph into a static website: one map of the nodes with their screenshots, and a panel with the details of the selected node.

```bash
npx screengraph build
```

```text
build: OK (8 nodes, 15 edges) -> dist/index.html
```

| Option | Meaning |
|---|---|
| `--dir <path>` | Root of the graph repository. Default: the current directory. |
| `--out <path>` | Output directory. Default: `dist` in the current directory. Files of an earlier build are overwritten, not deleted. |
| `--strict` | Fail instead of building an incomplete map. Meant for CI. |

The output needs no server and makes no network request: open `index.html` from disk, or copy the directory to any static hosting.

`build` runs `validate` first and stops there when that finds errors. Then it reports what the map cannot show: an edge that leads to no node is left out (`dangling-exit`, `alias-in-exit`), and a state without a usable image is drawn as "No screenshot" (`state-without-image`, `node-without-state`, `missing-image-file`, `lfs-pointer`). These are warnings. With `--strict` they are errors, nothing is written and the exit code is `1`. A node with the status `draft` may lack images under `--strict` too, but the images it references must exist.

`build` does not run the other checks of `lint`. Exits of an external node are left out without a warning.

The viewer's own labels are English. To have them in Czech, set the optional `language: cs` in `flows.yaml`; an agent does so only when the owner of the graph asks for it. Texts of the graph are never translated.

#### Read the map

- **Main path.** The map opens at the start of the first flow and the next two nodes of its main path, and draws only `main` edges. The switches in the legend, which is closed at first, show and hide each kind of edge; the number next to a kind is how many such edges the map can draw. Nothing moves when you use them.
- **Cards.** A card shows the first state of its node that has a screenshot, and how many states there are, such as "1 of 6 states". The details of the node list all of them. The dot next to the title is the status of the node; point at it to read its name, or see the legend. The kind is named only when it is not a screen. A node without any screenshot is a small card that says so.
- **Labels of edges.** A label is drawn when both ends of its edge are in the window. While a node is selected there are none: the panel lists the same texts.
- **Zoomed out.** Titles keep a readable size, and the labels of edges are hidden until you zoom in. When the map is so small that titles would cover each other, the titles of the flows and the "Start" marks stand in their place.
- **One node.** Selecting a node draws all edges to and from it, whatever the switches say, and dims the nodes it is not connected to. Closing the panel or pressing Escape brings the previous view back.
- **Flows.** The buttons at the top move the map to the start of a flow, which is marked "Start"; on a phone they are one menu. The highlighted one is the flow of the selected node or, when none is selected, the flow in the middle of the window. A flow without `start` is shown whole. **Fit** shows the whole map.
- **App versions.** The legend lists the commit of each platform the graph describes.
- **Places outside the app.** An `external` node is not on the map. Each card with an exit to it has a button with its title, which opens its details and the list of screens it is opened from.

#### Step through a flow

Select the card marked "Start", then walk the flow in the panel the way a user walks the app.

![The viewer after one step from Welcome to Sign in, with the exits of Sign in in the panel](assets/viewer-panel.png)

- **Leads to** lists what can be done on the screen, by kind: main, skip, back, error. Each button says what the user does, where it leads and under which condition. "Verified" marks an exit somebody has seen in the running app; all others are inferred. Choosing one selects the next node and moves the map to it.
- **Reached from** lists the ways to the node; choosing one goes to where it comes from.
- **Back** returns to the node before, step by step, and so does the back button of the browser.
- **States** switches between the screenshots of the node. The exits stay the same for every state.

With a keyboard, Tab reaches the buttons, Enter chooses one and Escape closes the panel. On a phone the panel covers the map, which is at the selected node when you close it.

#### Link to a node

Selecting a node puts it in the address. `index.html#node=<id>` opens the map with that node selected, or the details of an external one; an alias works in place of the id.

### Impact of a change

`impact <dependency>` lists the nodes to review when a feature flag, a Remote Config key or an API changes: those that name it in `depends_on`.

```bash
npx screengraph impact parcels-api --dir examples/parcel
```

```text
parcel-detail	Parcel detail	tracking	nodes/parcel-detail.md
parcel-list	Parcel list	tracking	nodes/parcel-list.md
impact: 2 nodes depend on "parcels-api"
```

The columns are separated by tabs: node id, title, flow id and file. The nodes are sorted by flow, then by id.

The values of `depends_on` are free identifiers and are matched exactly, including upper and lower case. When no node depends on the argument, the command lists the known dependencies, so a typo is easy to spot:

```text
impact: no node depends on "parcel-api"
Known dependencies: auth-api, flag:live-map, parcels-api, push-notifications
```

The exit code is `0` in both cases. It is `1` when `validate` finds errors, which are printed instead of the list, and `2` when the command could not run.

## License

[MIT](LICENSE). The viewer includes [elkjs](https://github.com/kieler/elkjs), which is under the [Eclipse Public License 2.0](https://www.eclipse.org/legal/epl-2.0/).
