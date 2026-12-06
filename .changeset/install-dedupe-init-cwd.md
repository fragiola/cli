---
"fragiola": patch
---

Fix three bugs. `get_install_command` no longer repeats a library's install lines when two items name it (`dockable` and `@fragiola/dockable-react`), and the agent index is parsed once per fetch instead of on every read. `fragiola mcp --cwd <dir> init` now writes the client's config in `<dir>` (`init`'s own `--cwd` still wins). `fragiola mcp init --cwd <dir>` fails when `<dir>` is not an existing directory, instead of creating it.
