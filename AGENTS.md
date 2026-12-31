# screengraph Project Rules

## Language

All code, comments, documentation, commit messages and pull requests are written in English.

## Project Structure

- `spec/format.md` - the specification of the format
- `schema/` - JSON Schemas of `flows.yaml` and the node header
- `examples/parcel/` - valid graph of a fictional app
- `examples/invalid/<case>/` - graphs that each break one rule; the directory name is the finding code
- `src/` - the command-line tool; it reads fields and allowed values from `schema/` and does not repeat them
- `viewer/` - browser code of the website that `build` writes, bundled into `dist/viewer/`; it reads the data described in `src/viewer-data.ts`
- `template/` - starting point of a graph repository, copied by its users; `template/AGENTS.md` is written for the agent of such a repository and sets no rules for this one
- `assets/` - screenshots of the viewer for `README.md`; take them again when its look changes
- `test/` - checks of the examples against the schemas, of the built command-line tool, of the template and of the parts of the viewer that need no browser

A change of the format updates the specification, the schemas, the examples and `template/AGENTS.md` in the same pull request.

## Public Repository

Everything here is public. Examples show only the fictional app: no screenshots, names or internal details of a real one.

## Images

Images under `examples/`, `assets/` and `template/` are stored in Git LFS. Run `git lfs install` once per machine before adding one, and `git lfs pull` before running the tests. Name an image of an example `<sha256>.webp` after the output of `shasum -a 256 <file>`.

## Commands

```bash
npm ci     # install dependencies
npm test   # type-check, build to dist/ and run all tests
```

Run both before opening a pull request and quote the result of the tests. The tests do not cover the viewer in a browser: after a change in `viewer/`, build `examples/parcel` with `--out` and check it there.

## Release

Raise `version` in `package.json` and the version of `screengraph` in `template/package.json` through one pull request, then push the tag `v<version>` on `main`. The Publish workflow publishes it to npm. Never run `npm publish` locally.

## Code Review Rules

### Review Mindset
- Focus on bugs, regressions, risk areas and missing guards.
- Comment only when something requires attention; no praise, no per-change summaries.

### What to Look For
- A change of the format that does not update `spec/format.md`, `schema/` and `examples/` together, or leaves them contradicting each other.
- An invalid example that breaks more than one rule, or whose directory name differs from its finding code.
- Content that comes from a real app, or an image that is not in Git LFS.
- Missing tests for new or changed logic; test ballast (tests that duplicate another test or exercise a library itself) flagged with a proposal to delete or merge.
- TODOs, commented-out code, console output, or new dependencies not justified in the PR.

### Severity Levels
- **Blocker**: Must be fixed before merge (breaks functionality, fails the tests, security holes).
- **Major**: High-risk or correctness issues that need resolution but may have workarounds.
- **Minor**: Low-risk problems or incomplete implementations that should be addressed soon.
- **Nitpick**: Only mention if it improves clarity or consistency; skip entirely if not meaningful.

### Response Structure
```markdown
## Findings
- **<Severity>** `<path>:<line>` – concise problem statement, impact, and proposed fix
- Repeat per issue; omit section if truly no findings

## Questions
- Use when clarification is required to validate assumptions

## Summary
- Optional; provide only if it adds value (e.g., scope overview, residual risks)
```

### If No Findings
- State explicitly: `No findings. Risks: <brief note on any remaining uncertainty>`

## Commits and Pull Requests

- Commit messages and PR titles follow Conventional Commits (`type: description`, lowercase, present tense, under 72 characters).
- Branches are named `type/short-kebab-description`.
