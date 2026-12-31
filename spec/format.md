# The screengraph format

Schema version: 1

A graph repository documents the screen flows of one app. Screens, dialogs and decisions are nodes; transitions between them are edges. A coding agent or a person writes the files, tools check them and draw the map.

Two principles shape the format:

- **Git is the source of truth.** Who changed what and when, and what a screen looked like before, comes from the commits. There are no author, date or content-version fields.
- **The format carries no coordinates.** The viewer computes the layout.

A complete graph is in [`examples/parcel`](../examples/parcel). Graphs that each break one rule are in [`examples/invalid`](../examples/invalid).

## Files

```text
flows.yaml              app, platforms, named conditions, flows
nodes/<id>.md           one file per node: YAML header and description
images/<sha256>.webp    screenshots, named by their content
AGENTS.md               instructions for the agent that maintains the graph
```

`nodes/` and `images/` have no subdirectories. `AGENTS.md` is written for the agent; the format sets no rules for its content.

## Rules for all files

**Encoding and YAML.** Files are UTF-8. YAML is version 1.2, in which `on` is an ordinary key; a YAML 1.1 parser reads it as the boolean `true`. Quote text that YAML would read as another type, for example `commit: "1234567"`.

**Unknown fields are errors** everywhere except under `meta`.

**Text** is a non-empty string. It may be in any language.

**Ids** consist of lowercase letters, digits and single hyphens: `sign-in`, `parcel-list`. A hyphen never starts or ends an id. The rule is the same for node, state, flow, condition and platform ids.

**Conditions.** The value of `when` is one of two things:

- Without whitespace, it is a reference to a condition id in `flows.yaml`: `when: signed-in`.
- With whitespace, it is free text for a one-off condition: `when: The session has expired`.

**Images** are WebP only. The file name is the lowercase hex SHA-256 of the file content, which equals the file's Git LFS object id. Every image that a state or a variant references exists in `images/`. Every file in `images/` should be referenced by a state or a variant; a file nothing references is left over and should be deleted or referenced. Images are tracked by Git LFS:

```text
images/*.webp filter=lfs diff=lfs merge=lfs -text
```

## `flows.yaml`

```yaml
schema: 1
app: Parcel
platforms:
  ios:
    title: iOS
    repository: https://example.com/parcel/ios
    commit: "4f2a9c1"
conditions:
  signed-in: The user is signed in
flows:
  onboarding:
    title: Onboarding
    description: From the first launch to the list of parcels.
    start: sign-in
```

| Field | Type | Required or default | Allowed values | Meaning |
|---|---|---|---|---|
| `schema` | integer | required | `1` | Version of the format the repository uses. |
| `app` | text | required | any | Name of the app. |
| `language` | text | default `en` | a BCP 47 tag, such as `cs` or `pt-BR` | Language of the viewer's own labels; English is used when the viewer has none in that language. Set only when the owner of the graph asks for it, whatever language the texts of the graph are in. |
| `platforms` | map | required | at least one entry; keys are platform ids | Platforms the graph covers. |
| `platforms.<id>.title` | text | optional | any | Name of the platform for people. |
| `platforms.<id>.repository` | text | optional | any, usually a URL | Where the code of the app for this platform lives. |
| `platforms.<id>.commit` | text | optional | any | App commit the screenshots were taken from. Filled in when the agent knows it. |
| `conditions` | map | optional | keys are condition ids, values are text | Named conditions that `when` can reference. |
| `flows` | map | required | at least one entry; keys are flow ids | Flows of the app. |
| `flows.<id>.title` | text | required | any | Name of the flow for people. |
| `flows.<id>.description` | text | optional | any | What the flow is for. |
| `flows.<id>.start` | id | optional | id of a node of this flow, never an alias | Node where the flow starts. |

A flow that has nodes should have a `start`. The order of `flows` matters to the viewer: it opens the map at the start of the first one.

A platform with no known field is written as `ios: {}`.

## `nodes/<id>.md`

The file starts with a YAML header between two `---` lines. The Markdown below the header is the description of the node and may be empty.

```markdown
---
id: sign-in
title: Sign in
kind: screen
flow: onboarding
status: verified
depends_on:
  - auth-api
states:
  - id: empty
    title: Empty form
    image: images/5ed2846175cc70e840c579734f17b1b239093f407ae0149fb601ff89e5978d30.webp
exits:
  - to: notifications-permission
    on: Tap Sign in
    when: The email and password are correct
    status: verified
---

The form keeps the email after a failed attempt.
```

### Node fields

| Field | Type | Required or default | Allowed values | Meaning |
|---|---|---|---|---|
| `id` | id | required | equals the file name without `.md` | Id of the node. |
| `title` | text | required | any | Name of the node for people. |
| `kind` | text | required | `screen`, `dialog`, `gate`, `system`, `external` | What the node stands for, see [Node kinds](#node-kinds). |
| `flow` | id | required | a flow id from `flows.yaml` | Flow the node belongs to. |
| `status` | text | default `draft` | `draft`, `inferred`, `verified`, `deprecated` | How far the node can be trusted, see [Node statuses](#node-statuses). |
| `visibility` | text | default `internal` | `internal`, `public` | Whether the node may be shown outside the team. |
| `aliases` | list of ids | optional | ids no other node uses as its id or alias | Former ids of the node, so that old links keep working. |
| `source` | list | optional | see below | Pointers to the code behind the node. |
| `source[].file` | text | required | any | Path of the file in the repository of the app. |
| `source[].preview` | text | optional | any | Name of the preview in that file that renders the node. |
| `source[].platform` | id | optional | a platform id from `flows.yaml` | Platform the file belongs to. |
| `owner` | text | optional | any | Person or team responsible for the node. |
| `depends_on` | list of text | optional | free identifiers | What the node depends on: a feature flag, a Remote Config key, an API. |
| `links` | list | optional | see below | Related pages, such as a design or an issue. |
| `links[].title` | text | required | any | Text of the link. |
| `links[].url` | text | required | starts with `http://` or `https://` | Address of the page. |
| `meta` | map | optional | anything | Free data for the graph's own use. The tools ignore it. |
| `states` | list | optional | see [State fields](#state-fields) | States the node can be seen in. |
| `exits` | list | optional | see [Edge fields](#edge-fields) | Edges that leave the node. An `external` node has none. |

Use the same identifier in `depends_on` of every node that depends on the same thing.

### Node kinds

| Kind | Meaning |
|---|---|
| `screen` | A full screen of the app. |
| `dialog` | A sheet, alert or modal over a screen. |
| `gate` | A decision without UI. |
| `system` | UI owned by the OS, such as a permission prompt or a purchase sheet. |
| `external` | A place outside the app, such as a website. |

Nodes of kind `screen`, `dialog` and `system` should have at least one state, and each of their states an image or a variant. Nodes of kind `gate` and `external` need neither.

A node of kind `external` has no `exits`. From a place outside the app, the user returns to the screen they left, so an exit would say nothing new. Tools ignore such exits.

### Node statuses

| Status | Meaning |
|---|---|
| `draft` | Incomplete, or known only from a supplied screenshot. |
| `inferred` | Written from reading the code, not observed in the running app. |
| `verified` | Observed in the running app. |
| `deprecated` | No longer in the app. |

### State fields

Items of `states`.

| Field | Type | Required or default | Allowed values | Meaning |
|---|---|---|---|---|
| `id` | id | required | unique within the node | Id of the state. |
| `title` | text | optional | any | Name of the state for people. |
| `image` | text | optional | `images/<sha256>.webp` | Screenshot of the state. |
| `when` | condition | optional | condition id or free text | Condition under which the node is in this state. |
| `variants` | list | optional | see below | Further screenshots of the same state. |
| `variants[].image` | text | required | `images/<sha256>.webp` | Screenshot of the variant. |
| `variants[].platform` | id | optional | a platform id from `flows.yaml` | Platform the screenshot was taken on. |
| `variants[].locale` | text | optional | any, such as `en` or `pt-BR` | Locale of the screenshot. |
| `variants[].theme` | text | optional | `light`, `dark` | Theme of the screenshot. |

Each variant has at least one of `platform`, `locale` and `theme`.

### Edge fields

Items of `exits`. An edge is written on the node it leaves.

| Field | Type | Required or default | Allowed values | Meaning |
|---|---|---|---|---|
| `to` | id | required | a node id, never an alias | Node the edge leads to. |
| `on` | text | optional | any, such as `Tap Continue` | What triggers the transition. |
| `when` | condition | optional | condition id or free text | Condition under which the trigger leads to this node. |
| `kind` | text | default `main` | `main`, `skip`, `error`, `back` | Role of the edge, see below. |
| `status` | text | default `inferred` | `inferred`, `verified` | How far the edge can be trusted. |

| Edge kind | Meaning |
|---|---|
| `main` | The expected way forward. |
| `skip` | Past an optional step. |
| `error` | After a failure. |
| `back` | To an earlier node. |

An edge is `verified` only when the transition was observed in the running app. Otherwise it is `inferred`, whether it was read from the code or from a screenshot, even between two `verified` nodes.

## JSON Schema

[`schema/flows.schema.json`](../schema/flows.schema.json) describes `flows.yaml` and [`schema/node.schema.json`](../schema/node.schema.json) the header of a node file, both in JSON Schema draft 2020-12. They cover each file on its own. Rules that need more than one file, such as an edge leading to an existing node, the start of a flow or an image name matching its content, are stated only here.
