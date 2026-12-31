# Instructions for the agent

This repository documents the screen flows of one app: every screen, dialog and decision is a node, every transition between them is an edge. You maintain the files; people read the map that `npm run build` makes from them. The code of the app lives in another repository.

This file is all you need. The [full specification](https://github.com/KeptIn-Labs/screengraph/blob/main/spec/format.md) is there for reference and wins if the two disagree.

## Files

```text
flows.yaml              the app, its platforms, named conditions and flows
nodes/<id>.md           one file per node: YAML header, then a description in Markdown
images/<sha256>.webp    screenshots, named by their content, stored in Git LFS
package-lock.json       exact versions of the tools, written by npm install; commit it
dist/                   the built map; never commit it
```

`nodes/` and `images/` have no subdirectories; create them when they are missing.

A fresh copy of the template contains a sample. When you add the first real node, delete `sample-flow`, `nodes/sample-screen.md` and its image, and replace the sample values:

- The app: write its name instead of `My app` in `flows.yaml` and `README.md`. If nothing tells you the name, ask; if you cannot ask, leave `My app`.
- The platform: keep `ios` only if it is right. If nothing tells you the platform, ask; if you cannot ask, write `unknown: {}`.

## How to work

1. Read `flows.yaml` and the existing nodes, so that you extend the graph instead of duplicating it.
2. Find the screens of the flow and the transitions between them in the code of the app.
3. Capture a screenshot of every state you can reach and add it as described in [Images](#images).
4. Write or update the nodes. Write each edge on the node it leaves.
5. Run `npm run check` before every commit. Fix every `error`; the text after `Fix:` says how. Run it again until it exits with 0.
6. If you can view a web page, open `dist/index.html`, from disk or through a local web server, and compare the map with what you know about the flow. The check cannot tell whether the content is true.
7. Commit to a new branch and open a pull request, unless you were told otherwise. Without a remote repository, stop after the commit.
8. In the pull request, mention the remaining warnings and list every screen you could not capture, every value you did not know and every open question. Without a pull request, put this in your final report.

`npm run check` runs `validate` (each file on its own, and the start of each flow), `lint` (the files together) and `build` (writes `dist/index.html`). Run `npm install` first if `node_modules/` or `package-lock.json` is missing.

### When you get screenshots instead of the app

Somebody may give you screenshots and neither the code nor a running app. Then the screenshots take the place of steps 2 and 3. Add the files you were given as described in [Images](#images), and:

- Write a node for every screen in the screenshots, with the status `draft`, because nothing but the image confirms it.
- Write an edge only when the screenshots show it: a control names the other screen, the other screen is the result of its action (`Send` and `Message sent`), or the other screen shows what was tapped, such as a list row and the detail with the same title. One such row stands for all rows of the list: `Tap a contact`. Leave the status `inferred`. The order of the files alone is not enough.
- Say in the description of each node that it comes from a supplied screenshot, and what is not known about it.
- Do not add screens you only suspect, such as a payment or an error. List them as open questions.

### When you update an existing graph

- When you retake screenshots from a newer commit of the app, update `commit` of the platform in `flows.yaml`.
- When you rename a node, rename its file, change `id`, add the old id to `aliases` and change every `to` and `start` that names it.
- When a screen is no longer in the app, set its status to `deprecated`.

## Honesty

A reader trusts this graph instead of opening the app, so a gap is better than a guess.

- Document only screens and transitions that you found in the code of the app, saw in the running app or can see in screenshots you were given. Never invent one because an app usually has it.
- What you wrote from reading the code is `inferred`, both nodes and edges. From supplied screenshots alone, nodes are `draft` and edges `inferred`.
- Set `verified` only after you observed it in the running app: the screen for a node, the transition itself for an edge. An edge between two `verified` nodes is still `inferred` until you saw it happen.
- A screen you could not capture keeps its state without `image` and the status `draft`. List it in the pull request.

## `flows.yaml`

A complete example:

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

| Field | Required | Value |
|---|---|---|
| `schema` | yes | `1`, the version of the format |
| `app` | yes | name of the app |
| `language` | no | `language` is optional. Leave it out unless the owner of the graph asks for the viewer's labels in another language; without it the viewer's labels are English. The value is a BCP 47 tag; besides English the viewer has labels in Czech (`cs`) |
| `platforms` | yes | at least one, by id; write `ios: {}` when you know nothing more |
| `platforms.<id>.title` | no | name of the platform for people |
| `platforms.<id>.repository` | no | where the code of the app lives, usually a URL |
| `platforms.<id>.commit` | no | commit of the app the screenshots were taken from, in quotes |
| `conditions` | no | text of each named condition, by id |
| `flows` | yes | at least one, by id |
| `flows.<id>.title` | yes | name of the flow for people |
| `flows.<id>.description` | no | what the flow is for |
| `flows.<id>.start` | no | id of the node where the flow starts; the node belongs to this flow. Set it for every flow that has nodes |

A flow covers one goal of the user, from the screen where they start to the one where they reach it. Name it after the goal: `Change the password`. The map opens at the start of the first flow, so put the flow a reader should see first at the top.

## `nodes/<id>.md`

A complete example, `nodes/sign-in.md`:

```markdown
---
id: sign-in
title: Sign in
kind: screen
flow: onboarding
status: verified
visibility: internal
aliases:
  - login
source:
  - file: Parcel/SignIn/SignInView.swift
    preview: Empty form
    platform: ios
owner: accounts-team
depends_on:
  - auth-api
links:
  - title: Design of the sign-in screen
    url: https://example.com/design/sign-in
states:
  - id: empty
    title: Empty form
    image: images/5ed2846175cc70e840c579734f17b1b239093f407ae0149fb601ff89e5978d30.webp
    variants:
      - image: images/958125b21c3fcb2bf20527be92dcd312e64af137361ef9d7b5e0d3160a1c50fe.webp
        platform: ios
        locale: en
        theme: dark
  - id: rejected
    title: Rejected
    when: The email or password is wrong
    image: images/a1511e7a4b6a79d8b11dc46a91fa01b3833abc72e0d4019fee63b3a596c0bec5.webp
exits:
  - to: parcel-list
    on: Tap Sign in
    when: The email and password are correct
    status: verified
  - to: welcome
    on: Tap Back
    kind: back
---

The form keeps the email after a failed attempt.
```

The text below the header says what a reader cannot see in the screenshots, including what is not known about the node. It may be empty.

The title is the name of the screen in the app. When the heading changes with the content, such as the name of a contact, write what the screen is: `Contact`.

### Node fields

| Field | Required | Value |
|---|---|---|
| `id` | yes | the file name without `.md` |
| `title` | yes | name of the node for people |
| `kind` | yes | `screen`: a full screen of the app<br>`dialog`: a sheet, alert or modal over a screen<br>`gate`: a decision without UI<br>`system`: UI of the operating system, such as a permission prompt<br>`external`: a place outside the app, such as a website |
| `flow` | yes | id of a flow in `flows.yaml` |
| `status` | no, `draft` | `draft`: incomplete, or known only from a supplied screenshot<br>`inferred`: written from reading the code, not observed in the running app<br>`verified`: observed in the running app<br>`deprecated`: no longer in the app |
| `visibility` | no, `internal` | `internal` or `public`: whether it may be shown outside the team |
| `aliases` | no | former ids of the node |
| `source` | no | code behind the node: `file` (required, path in the repository of the app), `preview` (name of the preview in the file), `platform` (id from `flows.yaml`) |
| `owner` | no | person or team responsible for the node |
| `depends_on` | no | feature flags, Remote Config keys and APIs the node depends on; use the same identifier in every node |
| `links` | no | related pages: `title` and `url` (both required, `http://` or `https://`) |
| `states` | no | see below; `screen`, `dialog` and `system` should have at least one, `gate` and `external` need none |
| `exits` | no | edges that leave the node, see below; an `external` node has none, because the user returns to the screen they left |
| `meta` | no | map for anything else you need; the tools ignore it |

### State fields

A state is one look of the same node, such as an empty and a filled list. A node with one look has one state, `default`. Other data or another selected option is not a new state; different content or different actions are.

| Field | Required | Value |
|---|---|---|
| `id` | yes | unique within the node |
| `title` | no | name of the state for people |
| `image` | no | `images/<sha256>.webp` |
| `when` | no | condition under which the node looks like this |
| `variants` | no | more screenshots of the same state: `image` (required) and at least one of `platform` (id from `flows.yaml`), `locale` (such as `en` or `pt-BR`) and `theme` (`light` or `dark`) |

### Edge fields

| Field | Required | Value |
|---|---|---|
| `to` | yes | id of an existing node, never an alias |
| `on` | no | what triggers the transition, such as `Tap Continue` |
| `when` | no | condition under which the trigger leads to this node |
| `kind` | no, `main` | `main`: the expected way forward<br>`skip`: past an optional step<br>`error`: after a failure<br>`back`: to an earlier node, also from the last screen of a flow to its start |
| `status` | no, `inferred` | `inferred`: not observed in the running app, whether read from the code or from a screenshot<br>`verified`: the transition was observed in the running app |

### Rules for values

- Ids consist of lowercase letters, digits and single hyphens: `parcel-list`.
- `when` without a space is the id of a condition in `flows.yaml`; with a space it is free text. Name a condition when more than one place uses it.
- A field that is not in the tables is an error, except inside `meta`.
- Quote text that YAML would read as a number or a boolean, and text that contains `: ` or ` #`.

## Images

Unless you were given screenshots, capture them yourself with the tools you have: a simulator, an emulator, UI previews or a running build. This repository has no tool for it, and you must not add one to the repository of the app.

To add a screenshot:

1. Convert it to WebP with a tool that is installed. Examples:

   ```bash
   cwebp -q 85 shot.png -o shot.webp
   python3 -c "from PIL import Image; Image.open('shot.png').convert('RGB').save('shot.webp', quality=85)"
   ```

2. Compute the SHA-256 of the WebP file, not of the original: `shasum -a 256 shot.webp`, or `sha256sum shot.webp` on Linux.
3. Move it to `images/<sha256>.webp`.
4. Reference it from a state or a variant: `image: images/<sha256>.webp`.

If the name is wrong, `lint` prints the expected one. When you replace a screenshot, delete the old file; `lint` warns about images that nothing references. Images are stored in Git LFS: run `git lfs install` before you commit one; running it again does no harm.

## Do not

- Do not add coordinates or layout hints. The map is laid out automatically.
- Do not add authors, dates or versions. Git has them.
- Do not put personal data in screenshots. Use test accounts or preview data.
- Do not translate: write titles, conditions and descriptions in the language of the app. That is no reason to set `language` in `flows.yaml`.
