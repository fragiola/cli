<div align="center" id="top">
  <img src=".github/assets/cover.png" width="900" alt="Fragiola CLI" />

  <a href="https://fragiola.com/ai/docs/mcp/">Docs</a> &#xa0; | &#xa0; <a href="https://www.npmjs.com/package/fragiola">npm</a>
</div>

<div align="center">
  <h1>Fragiola CLI</h1>
  <h3>Give your AI agent all of Fragiola through MCP, and add Fragiola UI to any Angular, Vue or React project.</h3>
</div>

<p align="center">
  <a href="https://github.com/fragiola/cli/fork" target="_blank">
    <img src="https://img.shields.io/github/forks/fragiola/cli?" alt="Badge showing the total of project forks"/>
  </a>

  <a href="https://github.com/fragiola/cli/stargazers" target="_blank">
    <img src="https://img.shields.io/github/stars/fragiola/cli?" alt="Badge showing the total of project stars"/>
  </a>

  <a href="https://github.com/fragiola/cli/commits/main" target="_blank">
    <img src="https://img.shields.io/github/commit-activity/m/fragiola/cli?" alt="Badge showing average commit frequency per month"/>
  </a>

  <a href="https://github.com/fragiola/cli/commits/main" target="_blank">
    <img src="https://img.shields.io/github/last-commit/fragiola/cli?" alt="Badge showing when the last commit was made"/>
  </a>

  <a href="https://github.com/fragiola/cli/issues" target="_blank">
    <img src="https://img.shields.io/github/issues/fragiola/cli?" alt="Badge showing the total of project issues"/>
  </a>

  <a href="https://github.com/fragiola/cli/pulls" target="_blank">
    <img src="https://img.shields.io/github/issues-pr/fragiola/cli?" alt="Badge showing the total of project pull-requests"/>
  </a>

  <a href="https://www.npmjs.com/package/fragiola" target="_blank">
    <img src="https://img.shields.io/npm/v/fragiola?color=cb3837" alt="Badge showing the published package version"/>
  </a>

  <a href="https://www.npmjs.com/package/fragiola" target="_blank">
    <img src="https://img.shields.io/npm/dm/fragiola?color=cb3837" alt="Badge showing the package downloads per month"/>
  </a>

  <a href="https://github.com/fragiola/cli/blob/main/LICENSE" target="_blank">
    <img src="https://img.shields.io/github/license/fragiola/cli?color=f85149" alt="Badge showing project license type"/>
  </a>
</p>

<p align="center">
  <a href="#dart-about">About</a> &#xa0; | &#xa0;
  <a href="#sparkles-features">Features</a> &#xa0; | &#xa0;
  <a href="#inbox_tray-installation">Installation</a> &#xa0; | &#xa0;
  <a href="#wrench-usage">Usage</a> &#xa0; | &#xa0;
  <a href="#electric_plug-mcp-server">MCP server</a> &#xa0; | &#xa0;
  <a href="https://fragiola.com/ai/docs/mcp/">Docs</a> &#xa0; | &#xa0;
  <a href="#stethoscope-troubleshooting">Troubleshooting</a> &#xa0; | &#xa0;
  <a href="#hammer_and_wrench-development">Development</a> &#xa0; | &#xa0;
  <a href="#memo-license">License</a>
</p>

## :dart: About ##

AI coding agents guess when they do not know a library: they invent props, mix up packages and install the wrong thing. **An agent working with Fragiola needs the real catalog, the real docs and the real install commands, for the framework it is in.** 🤔

**`fragiola` is the Fragiola CLI: `fragiola mcp` is an [MCP](https://modelcontextprotocol.io) server that gives AI agents (Claude Code, Cursor, VS Code, Codex, OpenCode, ...) everything [fragiola.com](https://fragiola.com) documents**: which components exist, their docs, the libraries' APIs and how to install each. And `fragiola add` installs Fragiola UI components in Angular projects, and in Vue and React ones too. 🤖

**Fragiola has two kinds of components, and the server always says which one an item is:** 🧩

* **Fragiola UI**: components as **source code**, distributed through the shadcn registry (Fragiola Primitives by default, or Base UI, + Tailwind v4). React `npx shadcn@latest add @fragiola/<name>`, Vue `npx shadcn-vue@latest add @fragiola/<name>`, Angular `npx fragiola@latest add <name>`: the code is copied into the project, which owns it;
* **Libraries**: headless **npm packages**, a core `@fragiola/<x>` and adapters `@fragiola/<x>-react` (Dockable, Data Grid, Grid Layout, ...). `npm install @fragiola/<x>-react` (the adapter for your framework, which brings the core), then import from it.

&#xa0;

https://github.com/user-attachments/assets/82e33c7b-1e34-446f-a0f7-8837fa1f6284

## :sparkles: Features ##

- :robot: **An MCP server for agents**: eight tools over stdio to explore, search, read and install everything on fragiola.com.

- :zap: **One-command setup**: `fragiola mcp init` configures Claude Code, Cursor, VS Code, OpenCode or Codex in your project.

- :dart: **Framework-aware answers**: pass `react`, `vue`, `angular` or `svelte` and pages, APIs and install commands come for that framework alone.

- :mag: **Search across the site**: projects, components, every docs page and the examples, narrowed by project or kind.

- :arrows_counterclockwise: **Always current**: answers come from fragiola.com's agent index at runtime, so new components and pages show up without upgrading.

- :package: **`fragiola add`**: installs Fragiola UI items with their registry dependencies, npm packages and CSS, the way shadcn's `add` does.

- :shield: **Safe to rerun**: `mcp init` merges into your config and keeps your other servers, and `add` keeps files you changed; running either twice changes nothing.

- :jigsaw: **Embeddable**: `fragiola/mcp` exports the same server, ready for any MCP transport.

## :inbox_tray: Installation ##

Nothing to install: run it with `npx` in your project to configure your AI client.

```bash
$ npx fragiola@latest mcp init --client <client>
```

`fragiola` is not added to your dependencies: every client runs `npx fragiola@latest mcp`, so it always uses the latest server. To embed the server in your own code instead, `pnpm add fragiola` (see [Embedding](#embedding)).

* Requires [Node.js](https://nodejs.org) 24 or later on the client's `PATH`;
* The package is ESM only.

## :wrench: Usage ##

### Connect your AI client ###

```bash
$ npx fragiola@latest mcp init --client claude
```

Without `--client`, it asks which client to configure, or fails with the list when no one can answer. It merges into an existing config file and keeps your other servers. Running it again changes nothing. It never overwrites a file that is not valid JSON.

| Client | `--client` | What it does |
| --- | --- | --- |
| Claude Code | `claude` | writes `.mcp.json`. Restart Claude Code and approve the server (`/mcp` shows it) |
| Cursor | `cursor` | writes `.cursor/mcp.json`. Enable the server in Cursor Settings → MCP |
| VS Code | `vscode` | writes `.vscode/mcp.json`. Click Start next to the server, then use Copilot Chat in agent mode |
| OpenCode | `opencode` | writes `opencode.json`. Restart OpenCode |
| Codex | `codex` | prints the block for `~/.codex/config.toml`. Codex keeps its servers outside the project, so nothing is written |

Then ask your agent, for example:

- "Which Fragiola components exist for forms?"
- "Add a Fragiola select to this form, styled with the palette roles."
- "Which Fragiola library gives me dockable panels, and how do I install it?"
- "Show me Dockable's Tab primitive API."
- "Build a dashboard with @fragiola/grid-layout and Fragiola UI cards."

### Manual configuration ###

Claude Code (`.mcp.json`) and Cursor (`.cursor/mcp.json`):

```json
{
    "mcpServers": {
        "fragiola": { "command": "npx", "args": ["fragiola@latest", "mcp"] }
    }
}
```

VS Code (`.vscode/mcp.json`):

```json
{
    "servers": {
        "fragiola": { "command": "npx", "args": ["fragiola@latest", "mcp"] }
    }
}
```

OpenCode (`opencode.json`):

```json
{
    "$schema": "https://opencode.ai/config.json",
    "mcp": {
        "fragiola": {
            "type": "local",
            "command": ["npx", "fragiola@latest", "mcp"],
            "enabled": true
        }
    }
}
```

Codex (`~/.codex/config.toml`):

```toml
[mcp_servers.fragiola]
command = "npx"
args = ["fragiola@latest", "mcp"]
```

### Add Fragiola UI components ###

```bash
$ npx fragiola@latest add button dialog
```

Fragiola UI is published for each framework, under the same item names: React's registry is installed with shadcn, Vue's with shadcn-vue, and Angular's with `fragiola add`, which also works in Vue and React projects. It never asks anything:

- **Framework.** Angular from `angular.json` or `@angular/core`, then Vue from `vue`, then React from `react`. `--framework <name>` overrides it.
- **Registry.** The framework's registry from fragiola.com's agent index (`https://fragiola.com/r/angular/{name}.json`), or the URL `components.json` sets for `@fragiola` under `registries`.
- **`components.json`.** shadcn's and shadcn-vue's shape (`aliases`, `tailwind.css`, `registries`). Without one, it writes a minimal file for the framework: aliases under `#/` in Angular, under `@/` elsewhere, both resolved from `src/` (add `"#/*": ["./src/*"]` to `tsconfig.json` in Angular).
- **Files.** Each item and its registry dependencies, once each, dependencies first. A file goes to its target (`@ui/`, `@components/`, `@lib/`, `@hooks/` under the aliases' folders, which the tsconfig `paths` resolve), any other target (a block's `components/blocks/…`) under the folder the aliases' root maps to, with the registry's `#/` and `@/` imports rewritten to the project's aliases. When no `paths` entry maps an alias, it falls back to `src/` and says which one to add.
- **Changed files.** A file that differs from the registry's is kept and listed; `--overwrite` replaces it. Running the same command twice changes nothing.
- **Packages.** The items' `dependencies` and `devDependencies` the project does not list yet, with its package manager (the nearest lockfile upward: pnpm, npm, yarn or bun; then `packageManager`; else npm).
- **CSS.** `cssVars` (`theme` in `@theme inline`, `light` in `:root`, `dark` in `.dark`) and `css` merged into the `tailwind.css` file, as shadcn does.

| Option | Does |
| --- | --- |
| `-f, --framework <name>` | the project's framework (`angular`, `vue`, `react`) |
| `-o, --overwrite` | replace files that differ from the registry's |
| `-d, --dry-run` | list the files and packages, and change nothing |
| `-c, --cwd <dir>` | the project directory |

The report is plain text, in a stable order: the items, each file with what happens to it (`create`, `unchanged`, `keep (changed locally)`, `overwrite`), the CSS file and the package manager commands. An installed copy is the project's own: there is no update.

### Embedding ###

```ts
import { createServer } from "fragiola/mcp";

const server = createServer({ baseUrl: "https://fragiola.com" });
```

`createServer` returns an `McpServer` from `@modelcontextprotocol/server` (v2): connect it to any transport.

See the [documentation](https://fragiola.com/ai/docs/mcp/) for the server, its [tools](https://fragiola.com/ai/docs/mcp/tools/) and [troubleshooting](https://fragiola.com/ai/docs/mcp/troubleshooting/).

## :electric_plug: MCP server ##

```bash
$ npx fragiola@latest mcp
```

It speaks MCP over stdio. Nothing but the protocol is written to stdout. Logs go to stderr.

| Tool | Answers |
| --- | --- |
| `get_fragiola_overview` | what Fragiola is, the two kinds, every project. Start here |
| `list_projects` | the projects, their kind, packages and how to install each |
| `list_components` | Fragiola UI components and the libraries' API entries, filtered by kind, project or group, paginated |
| `search_fragiola` | search over the projects, components, every docs page and the examples, by one or several words (`project` and `kind` narrow it) |
| `get_component` | details of named components or libraries; a UI component's add command for each framework (`framework` keeps one, with that framework's files and packages); `include_code` returns a UI component's source; `kind` keeps one when a name is both a library and a UI component |
| `get_docs` | a project's page list (`section` keeps one section), or one page as Markdown (`framework`: that framework alone; `heading`: one part of the page) |
| `get_api` | a library's API reference pages (`framework`: that adapter's pages and code; `heading`: one part of a page) |
| `get_install_command` | the exact commands: for UI, each framework's `components.json` entry and command (shadcn, shadcn-vue, `fragiola add`); one `npm install <adapter>` per framework for libraries (`framework` narrows both, `kind` keeps one kind) |

An agent working in one framework passes `framework` (`react`, `vue`, `angular`, `svelte`) to `get_docs`, `get_api`, `get_component` and `get_install_command`: a Fragiola UI component comes with that framework's command, pages come with that framework's code alone, the API list with that adapter's pages, and a library with no adapter for it says so. An adapter package as the project (`@fragiola/dockable-vue`) says the framework too.

The server also sends `instructions` at initialize, so the agent knows the two kinds before it calls anything.

### Where the content comes from ###

Every answer comes from fragiola.com's **agent index** (`/agents/index.json`, the Markdown pages under `/agents/`, and the registry under `/r/`). It is fetched when a tool needs it and cached for the session, so new components and pages show up without upgrading the CLI. The format is [`docs/agent-index.md`](docs/agent-index.md).

| Variable | Default | Use |
| --- | --- | --- |
| `FRAGIOLA_URL` | `https://fragiola.com` | read another site, for example a local build of fragiola.com (`pnpm serve` in `fragiola/www`) |

## :stethoscope: Troubleshooting ##

- **The server does not respond.** Run `npx fragiola@latest mcp` in a terminal: it should wait silently for input (press Ctrl+C to stop). Check that Node.js 24 or later is on the client's `PATH`, then restart the client.
- **"does not serve the Fragiola agent index".** The server cannot read `/agents/index.json`. Check `FRAGIOLA_URL` (unset it to use fragiola.com) and the network.
- **"is not valid JSON".** `mcp init` reads plain JSON only. A config file with comments (JSONC, common in `.vscode/mcp.json` and `opencode.json`) is left untouched: add the entry by hand from [Manual configuration](#manual-configuration).
- **No tools listed.** Make sure the client enabled the `fragiola` server, and restart it after `mcp init`.
- **Outdated answers.** Responses are cached for one session: restart the server (or the client).

## :hammer_and_wrench: Development ##

Requires [Node](https://nodejs.org) 24 or newer and [pnpm](https://pnpm.io) 11.

```bash
# Clone this project
$ git clone https://github.com/fragiola/cli

# Access
$ cd cli

# Install dependencies
$ pnpm install

# Run the CLI from source
$ pnpm dev mcp

# Lint + format, and types
$ pnpm check
$ pnpm typecheck

# Build, then the unit, in-process and stdio tests (no network)
$ pnpm test

# The MCP Inspector on the built server
$ pnpm mcp:inspect

# Pack the package and smoke-test the tarball
$ pnpm check:package
```

A PR that changes what the package ships adds a changeset (`pnpm changeset`); releases are published by the release workflow ([docs/releasing.md](docs/releasing.md)).

Contributors and agents: read [AGENTS.md](AGENTS.md) first.

## :memo: License ##

This project is licensed under the MIT License. For more details, please refer to the [LICENSE](LICENSE) file.


Made with :heart: by <a href="https://github.com/fragiola" target="_blank">Fragiola</a>

&#xa0;

<a href="#top">Back to top</a>
