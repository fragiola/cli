# The agent index (version 1)

fragiola.com publishes an **agent index**: the machine-readable view of the site that `fragiola mcp`
reads. `fragiola/www` emits it at build time from the project exports it already syncs. This file
is the contract between the two repositories, and `src/content/schema.ts` matches it field for
field.

Every path below is relative to the **base URL**: `https://fragiola.com` by default, or
`FRAGIOLA_URL` when it is set (tests, a local `pnpm serve` of www).

## Endpoints

| path                         | content                                                                |
| ---------------------------- | ---------------------------------------------------------------------- |
| `/agents/index.json`         | the index (below)                                                      |
| `/agents/overview.md`        | an overview of the ecosystem written for agents                        |
| `/agents/<slug>/<path>.md`   | one docs page as Markdown: `# <title>`, the description, then the body |
| `/r/index.json`              | the shadcn registry index (already published by www)                   |
| `/r/<name>.json`             | one shadcn registry item, with its file contents                       |
| `/r/<framework>/<name>.json` | the same item in another framework's registry (`registry.frameworks`)  |
| `/llms.txt`                  | the [llms.txt](https://llmstxt.org) entry point (not read by the CLI)  |

## Two kinds of projects

| `kind`       | what it is                                                                                                    | how it is consumed                                                                                                                          |
| ------------ | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `"registry"` | **Fragiola UI**: components distributed as **source code** through the shadcn registry. No npm package.       | `npx shadcn@latest add @fragiola/<name>` once `components.json` lists the `@fragiola` registry. The code is the project's own from then on. |
| `"library"`  | A headless **npm library**: a framework-free core `@fragiola/<x>` and adapters such as `@fragiola/<x>-react`. | `npm install` only the adapter for the project's framework (it depends on the core and re-exports it), then import from it.                 |

## `/agents/index.json`

```json
{
    "version": 1,
    "site": "https://fragiola.com",
    "overview": "/agents/overview.md",
    "registry": {
        "namespace": "@fragiola",
        "index": "/r/index.json",
        "item": "/r/{name}.json",
        "componentsJson": {
            "@fragiola": { "url": "https://fragiola.com/r/{name}.json" }
        },
        "bases": [
            {
                "name": "primitives",
                "title": "Fragiola Primitives",
                "default": true,
                "index": "/r/index.json",
                "item": "/r/{name}.json",
                "componentsJson": {
                    "@fragiola": { "url": "https://fragiola.com/r/{name}.json" }
                }
            },
            {
                "name": "base",
                "title": "Base UI",
                "default": false,
                "index": "/r/base/index.json",
                "item": "/r/base/{name}.json",
                "componentsJson": {
                    "@fragiola": {
                        "url": "https://fragiola.com/r/base/{name}.json"
                    }
                }
            }
        ],
        "frameworks": [
            {
                "framework": "react",
                "default": true,
                "index": "/r/index.json",
                "item": "/r/{name}.json",
                "command": "npx shadcn@latest add @fragiola/{name}"
            },
            {
                "framework": "vue",
                "default": false,
                "index": "/r/vue/index.json",
                "item": "/r/vue/{name}.json",
                "command": "npx shadcn-vue@latest add @fragiola/{name}",
                "componentsJson": {
                    "@fragiola": {
                        "url": "https://fragiola.com/r/vue/{name}.json"
                    }
                }
            },
            {
                "framework": "angular",
                "default": false,
                "index": "/r/angular/index.json",
                "item": "/r/angular/{name}.json",
                "command": "npx fragiola@latest add {name}"
            }
        ]
    },
    "projects": [
        {
            "slug": "dockable",
            "title": "Dockable",
            "description": "Headless dockable panels: tabs, tabsets, splitters, borders and popouts.",
            "kind": "library",
            "packages": [
                { "name": "@fragiola/dockable", "role": "core" },
                {
                    "name": "@fragiola/dockable-react",
                    "role": "adapter",
                    "framework": "react"
                }
            ],
            "frameworks": ["react"],
            "repository": "https://github.com/fragiola/dockable",
            "keywords": [],
            "docs": "/dockable/docs/",
            "pages": [
                {
                    "path": "api/tab",
                    "title": "Tab",
                    "description": "The tab primitive.",
                    "section": "API: primitives (@fragiola/dockable-react)",
                    "api": true,
                    "url": "/dockable/docs/api/tab/",
                    "markdown": "/agents/dockable/api/tab.md",
                    "frameworkMarkdown": {
                        "react": "/agents/dockable/api/tab.react.md"
                    }
                }
            ],
            "examples": [
                {
                    "id": "ide",
                    "title": "IDE layout",
                    "description": "…",
                    "level": "apps",
                    "url": "/dockable/examples/ide/"
                }
            ],
            "components": []
        }
    ]
}
```

### Root

| field      | type        | required | notes                                              |
| ---------- | ----------- | -------- | -------------------------------------------------- |
| `version`  | `1`         | yes      | the major version of this contract                 |
| `site`     | string      | yes      | the canonical origin of the site                   |
| `overview` | path        | yes      | the Markdown overview                              |
| `registry` | object      | no       | present when a project publishes a shadcn registry |
| `projects` | `Project[]` | yes      | in the order of `projects.json`                    |

### `registry`

| field            | type                       | notes                                                      |
| ---------------- | -------------------------- | ---------------------------------------------------------- |
| `namespace`      | string                     | `@fragiola`                                                |
| `index`          | path                       | the registry index                                         |
| `item`           | path with `{name}`         | one item                                                   |
| `componentsJson` | `{ [namespace]: { url } }` | the `registries` entry a project adds to `components.json` |
| `bases`          | `Base[]`, optional         | the bases Fragiola UI is published on (below)              |
| `frameworks`     | `Framework[]`, optional    | the frameworks Fragiola UI is published for (below)        |

`index`, `item` and `componentsJson` are those of the default base, in the first framework.

### `Base`

Fragiola UI publishes the same catalog on more than one headless base, each with its own registry
files.

| field            | type                       | required | notes                                                   |
| ---------------- | -------------------------- | -------- | ------------------------------------------------------- |
| `name`           | string                     | yes      | the base's id (`primitives`, `base`)                    |
| `title`          | string                     | yes      | its name (`Fragiola Primitives`, `Base UI`)             |
| `default`        | boolean                    | yes      | `true` for the one base the `registry` fields point to  |
| `index`          | path                       | yes      | the registry index of this base                         |
| `item`           | path with `{name}`         | yes      | one item of this base                                   |
| `componentsJson` | `{ [namespace]: { url } }` | yes      | the `registries` entry for `components.json`, this base |

The bases belong to the first framework only: the other frameworks have one registry each.

### `Framework`

Fragiola UI publishes the same items, under the same names, for more than one framework (site
contract v1.10): React through shadcn, Vue through shadcn-vue, Angular through `fragiola add`.
Present only when the registry declares its frameworks; without it, the registry is one, the UI
project's first framework's, installed with `npx shadcn@latest add <namespace>/<name>`.

| field            | type                       | required | notes                                                                                                     |
| ---------------- | -------------------------- | -------- | --------------------------------------------------------------------------------------------------------- |
| `framework`      | string                     | yes      | `react`, `vue`, `angular`, …: in order, the first first                                                   |
| `default`        | boolean                    | yes      | `true` for the first, the one the `registry` fields point to (its registry is `/r/`)                      |
| `index`          | path                       | yes      | the framework's registry index (`/r/<framework>/index.json` for all but the first)                        |
| `item`           | path with `{name}`         | yes      | one item of the framework (`/r/<framework>/{name}.json` for all but the first)                            |
| `command`        | string with `{name}`       | yes      | the command that installs one item, the namespace filled in: `npx shadcn-vue@latest add @fragiola/{name}` |
| `componentsJson` | `{ [namespace]: { url } }` | no       | the `registries` entry the command needs in `components.json`; absent when it needs none                  |

A command that names the namespace (shadcn, shadcn-vue) reads it from `components.json`: the entry
points the namespace at that framework's registry. `fragiola add` reads the registry from this
index itself, so Angular's entry has none. The first framework needs only `registry.componentsJson`.

### `Project`

| field         | type                        | required  | notes                                                |
| ------------- | --------------------------- | --------- | ---------------------------------------------------- |
| `slug`        | string                      | yes       | the site path (`/<slug>/`)                           |
| `title`       | string                      | yes       |                                                      |
| `description` | string                      | yes       |                                                      |
| `kind`        | `"registry"` \| `"library"` | yes       | see [Two kinds of projects](#two-kinds-of-projects)  |
| `packages`    | `Package[]`                 | no (`[]`) | empty for `registry`                                 |
| `frameworks`  | string[]                    | no (`[]`) | from the project's `project.json`                    |
| `repository`  | URL                         | no        |                                                      |
| `keywords`    | string[]                    | no (`[]`) |                                                      |
| `docs`        | path                        | yes       | the project's docs root                              |
| `pages`       | `Page[]`                    | no (`[]`) | every docs page except the landing, in sidebar order |
| `examples`    | `Example[]`                 | no (`[]`) | metadata only, no code                               |
| `components`  | `Component[]`               | no (`[]`) | only for `registry`                                  |

### `Package`

| field       | type                    | required | notes                     |
| ----------- | ----------------------- | -------- | ------------------------- |
| `name`      | string                  | yes      | the npm name              |
| `role`      | `"core"` \| `"adapter"` | yes      |                           |
| `framework` | string                  | no       | for adapters (`react`, …) |

### `Page`

| field               | type                    | required | notes                                                                                  |
| ------------------- | ----------------------- | -------- | -------------------------------------------------------------------------------------- |
| `path`              | string                  | yes      | the page path under the docs root, without slashes (`api/tab`)                         |
| `title`             | string                  | yes      |                                                                                        |
| `description`       | string                  | no       |                                                                                        |
| `section`           | string                  | yes      | the sidebar section label                                                              |
| `api`               | boolean                 | yes      | `true` when `section` starts with `API`                                                |
| `url`               | path                    | yes      | the HTML page                                                                          |
| `markdown`          | path                    | yes      | the Markdown page, with every framework's blocks, each labelled                        |
| `frameworkMarkdown` | `{ [framework]: path }` | no       | the page for one framework, by framework (below); only on a page with framework blocks |

### `Example`

| field         | type   | required |
| ------------- | ------ | -------- |
| `id`          | string | yes      |
| `title`       | string | yes      |
| `description` | string | no       |
| `level`       | string | no       |
| `url`         | path   | yes      |

### `Component` (Fragiola UI)

| field         | type                                                               | required | notes                                                                                |
| ------------- | ------------------------------------------------------------------ | -------- | ------------------------------------------------------------------------------------ |
| `name`        | string                                                             | yes      | the registry name (`select`); added as `@fragiola/<name>`                            |
| `type`        | string                                                             | yes      | the registry type (`registry:ui`, `registry:lib`, `registry:file`, `registry:theme`) |
| `group`       | `component` \| `atom` \| `family` \| `lib` \| `theme` \| `palette` | yes      | from the item's file targets (`@ui/`, `@components/atoms/`, `@components/families/`) |
| `title`       | string                                                             | no       |                                                                                      |
| `description` | string                                                             | no       |                                                                                      |
| `docs`        | string \| `null`                                                   | yes      | the path of its docs page in the project's `pages`, or `null`                        |
| `item`        | path                                                               | yes      | its `/r/<name>.json`                                                                 |
| `install`     | `{ [framework]: { command, item } }`                               | no       | how it is installed in each framework (below); only with `registry.frameworks`       |

`install` has one entry per framework of `registry.frameworks`, in that order:

```json
"install": {
    "react": { "command": "npx shadcn@latest add @fragiola/button", "item": "/r/button.json" },
    "vue": { "command": "npx shadcn-vue@latest add @fragiola/button", "item": "/r/vue/button.json" },
    "angular": { "command": "npx fragiola@latest add button", "item": "/r/angular/button.json" }
}
```

`command` is ready to run; `item` is the item in that framework's registry.

## Markdown pages

Each docs page (except the landing) is published as Markdown at its `markdown` path:

1. `# <title>`, then the description as a paragraph.
2. The body, with the site's MDX vocabulary lowered to Markdown:
   - `<Example id>` becomes a link to the example;
   - `<InstallCommand item>` becomes `npx shadcn@latest add @fragiola/<item>` (in one framework's
     page, that framework's `command`);
   - `<Callout>` becomes a blockquote with its title;
   - `<Tabs>`/`<Tab>` become one sub-heading per tab;
   - `<Steps>`/`<Step>` become a numbered list;
   - `<Cards>`/`<Card>` become a list of links;
   - `<Framework>` keeps its content, labelled with the framework.
3. Links are absolute URLs on the site.

### One framework's page

A page that has `<Framework>` blocks is also published once per framework of its project, and its
entry names those files in `frameworkMarkdown`:

```json
"frameworkMarkdown": {
    "react": "/agents/dockable/guides/persistence.react.md",
    "vue": "/agents/dockable/guides/persistence.vue.md"
}
```

- Each file is the page with only that framework's `<Framework>` content, in place and without its
  label; everything outside `<Framework>` is the same as in `markdown`.
- The keys are the project's `frameworks`. A framework with no block on the page still has its
  file (the page without any framework block).
- A page without `<Framework>` blocks has no `frameworkMarkdown`: its `markdown` is already the
  same for every framework.
- A reader takes the path from the field and never builds it. Without the field, or without the
  framework in it, it reads `markdown`.

## Compatibility

- A reader accepts any `version: 1` index and **ignores fields it does not know**. New optional
  fields do not change the version.
- Removing or renaming a field, or changing its meaning, is a new major version. A CLI that
  receives a newer major version than it reads says so and asks to upgrade (`fragiola@latest`).
- The output is deterministic: the same exports give the same bytes (no timestamps).
