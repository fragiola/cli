/**
 * What an agent is told when it connects (the initialize `instructions`), and
 * the start of `get_fragiola_overview`. It is about Fragiola as a whole; what
 * exists comes from the agent index.
 */
export const instructions = `Fragiola (https://fragiola.com) is an ecosystem of components and libraries for the web. It has TWO KINDS of components, consumed in different ways. Always tell them apart:

1. Fragiola UI: SOURCE CODE (kind "registry").
   - Components distributed through the shadcn registry, built on headless primitives and Tailwind v4. They come on two bases with the same catalog: Fragiola Primitives (the default) and Base UI.
   - They are copied into the project, which owns and edits them. There is no npm package to import.
   - Setup: add the "@fragiola" registry to components.json, then run \`npx shadcn@latest add @fragiola/<name>\` (React). Each framework has its own registry and command: Vue \`npx shadcn-vue@latest add @fragiola/<name>\` (with Vue's registry entry), Angular \`npx fragiola@latest add <name>\` (no setup). get_component and get_install_command with framework give the exact one.
   - Styling uses six palette roles (base, soft, line, contrast, accent, ring), never fixed colours. Elements are swapped with the \`render\` prop, never \`asChild\`.
   - Groups: component (ui), atom, family (shared style), lib (helpers), theme, palette.

2. Libraries: NPM PACKAGES (kind "library").
   - Headless libraries such as @fragiola/dockable (dockable panels), @fragiola/data-grid (data grid) and @fragiola/grid-layout (dashboard grid layout).
   - Each has a framework-free core, @fragiola/<x>, and one adapter per framework (@fragiola/<x>-react, -vue, -angular, …). Install ONLY the adapter for the project's framework: it depends on the core, and the app imports from the adapter as the library's docs show. Never install several adapters, nor the core next to an adapter.
   - They ship behaviour and accessibility, never CSS. Style them through their data-* and ARIA attributes, or with Fragiola UI.
   - Most keep their state in a model: changes are commands (model.run), and questions go through can, check, get and is. A library's own docs say when it works differently: read them before assuming a model.

Tools:
- get_fragiola_overview: start here. What Fragiola is and every project.
- list_projects: the projects, their kind and how to install each.
- list_components: browse components (filter by kind, project or group).
- search_fragiola: find a project, component, docs page or example by name or topic (project narrows it).
- get_component: details of named components or libraries. For Fragiola UI, include_code returns the source; kind keeps one when a name is both.
- get_docs: a project's page list (section narrows it), or one page as Markdown (framework: that framework alone; heading: one part).
- get_api: a library's API reference pages (framework: that adapter's; heading: one part).
- get_install_command: the exact commands to add components or install libraries.

Working in one framework? Pass framework to get_docs, get_api, get_component and get_install_command: the answers then carry that framework alone.

Before writing code with a Fragiola component, read its docs (get_component or get_docs). Never invent props or APIs.`;
