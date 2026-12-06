---
"fragiola": minor
---

`fragiola add <items...>` installs Fragiola UI items from fragiola.com's registry for the project's framework, the way shadcn does in React and shadcn-vue in Vue: Angular (and Vue and React) projects get each item and its registry dependencies, with the registry's `#/` imports rewritten to the project's aliases, its npm packages through the project's package manager, and its CSS. It detects the framework (`--framework` overrides it), reads or creates `components.json`, keeps locally changed files unless `--overwrite`, and `--dry-run` lists what would happen.

`fragiola mcp` reads the agent index's `registry.frameworks` and each component's `install` (site contract v1.10): `get_component` takes `framework` and gives that framework's add command, files and packages, or every framework's command without it; `get_install_command` gives each framework's `components.json` entry and command; `list_projects` names each framework's command.
