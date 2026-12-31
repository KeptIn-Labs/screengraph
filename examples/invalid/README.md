# Invalid examples

Each directory is a minimal graph that breaks exactly one rule of the [specification](../../spec/format.md). The directory name is the code of the finding. The field `-` stands for the whole file. "Schema" says whether a JSON Schema validator alone rejects the file.

| Case | Broken rule | File | Field | Schema |
|---|---|---|---|---|
| `yaml-parse` | The header is valid YAML. | `nodes/start.md` | `-` (unclosed quote on line 3) | no, not parsed |
| `missing-header` | A node file starts with a YAML header. | `nodes/start.md` | `-` | no, not parsed |
| `missing-field` | A node has a `title`. | `nodes/start.md` | `title` | yes |
| `unknown-field` | Fields outside `meta` are known (`titel` instead of `title`). | `nodes/welcome.md` | `states[0].titel` | yes |
| `invalid-value` | `kind` is one of the allowed values (`modal` is not). | `nodes/start.md` | `kind` | yes |
| `invalid-id` | An id has only lowercase letters, digits and single hyphens. | `nodes/Sign_In.md` | `id` | yes |
| `id-mismatch` | `id` equals the file name without `.md`. | `nodes/start.md` | `id` | no |
| `duplicate-id` | An alias differs from the ids of all nodes (`start` is the id of `nodes/start.md`). | `nodes/welcome.md` | `aliases[0]` | no |
| `unsupported-schema` | `schema` is a supported version. | `flows.yaml` | `schema` | yes |
| `invalid-language` | `language` is a BCP 47 tag (`cs-CZ`, not `cs_CZ`). | `flows.yaml` | `language` | yes |
| `invalid-start` | `start` names a node of the flow (there is no node `welcome`). | `flows.yaml` | `flows.main.start` | no |
| `dangling-exit` | `to` names an existing node. | `nodes/start.md` | `exits[0].to` | no |
| `alias-in-exit` | `to` names a node by its id, not by an alias. | `nodes/start.md` | `exits[0].to` | no |
| `unknown-flow` | `flow` is defined in `flows.yaml`. | `nodes/start.md` | `flow` | no |
| `unknown-condition` | A `when` without whitespace is defined in `flows.yaml`. | `nodes/start.md` | `exits[0].when` | no |
| `unknown-platform` | The platform of a variant is defined in `flows.yaml`. | `nodes/welcome.md` | `states[0].variants[0].platform` | no |
| `missing-image-file` | A referenced image exists in `images/`. | `nodes/welcome.md` | `states[0].image` | no |
| `image-hash-mismatch` | The name of an image is the SHA-256 of its content. | `nodes/welcome.md` | `states[0].image` | no |
| `state-without-image` | A state of a screen has an image or a variant. | `nodes/welcome.md` | `states[0].image` | no |
| `node-without-state` | A screen has at least one state. | `nodes/welcome.md` | `states` | no |
| `flow-without-start` | A flow with nodes has a `start`. | `flows.yaml` | `flows.main.start` | no |
| `exit-from-external` | An external node has no exits. | `nodes/website.md` | `exits` | no |
| `unsupported-language` | The viewer has labels in `language` (it has none in Klingon). | `flows.yaml` | `language` | no |
| `unreferenced-image` | Every file in `images/` is referenced by a state or a variant. | `images/53a185ca6ff4b5758c4b18604568a9a170ff913ad402e6b271da2c467b497fd1.webp` | `-` | no |
