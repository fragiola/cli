# fragiola

## 0.1.1

### Patch Changes

- [#15](https://github.com/fragiola/cli/pull/15) [`a99aa7c`](https://github.com/fragiola/cli/commit/a99aa7c4940f2a7ca5b4e017e3df3337498fc12d) Thanks [@maurodesouza](https://github.com/maurodesouza)! - Fix three bugs. `get_install_command` no longer repeats a library's install lines when two items name it (`dockable` and `@fragiola/dockable-react`), and the agent index is parsed once per fetch instead of on every read. `fragiola mcp --cwd <dir> init` now writes the client's config in `<dir>` (`init`'s own `--cwd` still wins). `fragiola mcp init --cwd <dir>` fails when `<dir>` is not an existing directory, instead of creating it.

- [#15](https://github.com/fragiola/cli/pull/15) [`32db14a`](https://github.com/fragiola/cli/commit/32db14a91ca71d8ab0119c3ce102d415cf3a2d65) Thanks [@maurodesouza](https://github.com/maurodesouza)! - The server instructions and the README no longer say Fragiola UI is built on Base UI: it comes on two bases, Fragiola Primitives (the default) and Base UI. The agent index's `registry.bases`, which fragiola.com already emits, is now part of the documented contract and of the exported schema (optional).

## 0.1.0

### Minor Changes

- [#7](https://github.com/fragiola/cli/pull/7) [`22684d3`](https://github.com/fragiola/cli/commit/22684d3b37408c7b17c8d9cbe24b1f7c4b09debf) Thanks [@maurodesouza](https://github.com/maurodesouza)! - The first release: `fragiola mcp`, an MCP server (stdio) that gives AI agents Fragiola UI's source components and the Fragiola libraries' docs and APIs, read from fragiola.com, and `fragiola mcp init --client <claude|cursor|vscode|opencode|codex>`, which writes the client's configuration. `fragiola/mcp` exports the same server.
