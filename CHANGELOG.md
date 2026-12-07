# fragiola

## 0.3.1

### Patch Changes

- [#29](https://github.com/fragiola/cli/pull/29) [`93448e2`](https://github.com/fragiola/cli/commit/93448e2bbb5f998d1e4d390ce35a8587e6c9b415) Thanks [@maurodesouza](https://github.com/maurodesouza)! - `fragiola add` in an Angular project without a `#/*` path mapping now writes under `src/` and suggests `"#/*": ["./src/*"]`, as in Vue and React and as Fragiola UI's installation docs say; it suggested `./src/app/*`, which broke the build of a block whose files go under `src/`. A plain target (a block's `components/blocks/…`) now goes where the aliases' root maps, so it sits beside the components its `#/components/blocks/…` imports name.

## 0.3.0

### Minor Changes

- [#26](https://github.com/fragiola/cli/pull/26) [`a4904dd`](https://github.com/fragiola/cli/commit/a4904dd3fc489c6b1dbf8c1504fb34127a43c44e) Thanks [@maurodesouza](https://github.com/maurodesouza)! - `fragiola add <items...>` installs Fragiola UI items from fragiola.com's registry for the project's framework, the way shadcn does in React and shadcn-vue in Vue: Angular (and Vue and React) projects get each item and its registry dependencies, with the registry's `#/` imports rewritten to the project's aliases, its npm packages through the project's package manager, and its CSS. It detects the framework (`--framework` overrides it), reads or creates `components.json`, keeps locally changed files unless `--overwrite`, and `--dry-run` lists what would happen.
  
  `fragiola mcp` reads the agent index's `registry.frameworks` and each component's `install` (site contract v1.10): `get_component` takes `framework` and gives that framework's add command, files and packages, or every framework's command without it; `get_install_command` gives each framework's `components.json` entry and command; `list_projects` names each framework's command.

## 0.2.0

### Minor Changes

- [#21](https://github.com/fragiola/cli/pull/21) [`1a06aba`](https://github.com/fragiola/cli/commit/1a06abae9c32076924e119609ab222b305cf0ffb) Thanks [@maurodesouza](https://github.com/maurodesouza)! - `fragiola mcp` answers for one project, one framework and one kind:
  
  - `get_docs` and `get_api` take `framework`: a page comes with that framework's code alone (the agent index's new `frameworkMarkdown`), the API list with that adapter's pages, an API page of another adapter points to the framework's own reference, and a library with no adapter for the framework says so. An adapter package given as the project (`@fragiola/dockable-vue`) says the framework too.
  - `get_docs` and `get_api` take `heading` (one part of a page, by its text or link anchor), and `get_docs` takes `section` (one section of the page list).
  - `search_fragiola` matches a query word by word, also searches the projects and the examples, and takes `project`.
  - `get_component` and `get_install_command` take `kind` for a name that is both a library and a Fragiola UI component; the install answer no longer offers the Fragiola UI component to a framework it is not written for.
  - API pages are tagged with the packages their section names, never the core alone for an adapter page; the server instructions no longer state that every library keeps its state in a model.
  - `get_api` names the API pages that exist when a page is not found, and `get_docs` answers an example id with where the example runs.

## 0.1.1

### Patch Changes

- [#15](https://github.com/fragiola/cli/pull/15) [`a99aa7c`](https://github.com/fragiola/cli/commit/a99aa7c4940f2a7ca5b4e017e3df3337498fc12d) Thanks [@maurodesouza](https://github.com/maurodesouza)! - Fix three bugs. `get_install_command` no longer repeats a library's install lines when two items name it (`dockable` and `@fragiola/dockable-react`), and the agent index is parsed once per fetch instead of on every read. `fragiola mcp --cwd <dir> init` now writes the client's config in `<dir>` (`init`'s own `--cwd` still wins). `fragiola mcp init --cwd <dir>` fails when `<dir>` is not an existing directory, instead of creating it.

- [#15](https://github.com/fragiola/cli/pull/15) [`32db14a`](https://github.com/fragiola/cli/commit/32db14a91ca71d8ab0119c3ce102d415cf3a2d65) Thanks [@maurodesouza](https://github.com/maurodesouza)! - The server instructions and the README no longer say Fragiola UI is built on Base UI: it comes on two bases, Fragiola Primitives (the default) and Base UI. The agent index's `registry.bases`, which fragiola.com already emits, is now part of the documented contract and of the exported schema (optional).

## 0.1.0

### Minor Changes

- [#7](https://github.com/fragiola/cli/pull/7) [`22684d3`](https://github.com/fragiola/cli/commit/22684d3b37408c7b17c8d9cbe24b1f7c4b09debf) Thanks [@maurodesouza](https://github.com/maurodesouza)! - The first release: `fragiola mcp`, an MCP server (stdio) that gives AI agents Fragiola UI's source components and the Fragiola libraries' docs and APIs, read from fragiola.com, and `fragiola mcp init --client <claude|cursor|vscode|opencode|codex>`, which writes the client's configuration. `fragiola/mcp` exports the same server.
