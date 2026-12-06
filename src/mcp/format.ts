import {
    type CatalogEntry,
    leaf,
    packageFramework,
    projectFrameworks,
    type Resolved,
    type SearchHit,
} from "../content/catalog.ts";
import { ContentError } from "../content/errors.ts";
import type {
    Component,
    Example,
    Package,
    Page,
    Project,
    Registry,
    RegistryItem,
} from "../content/schema.ts";

/**
 * Every text the tools return. Pure functions, plain Markdown, stable output:
 * agents read it, so each item says whether it is source code or an npm
 * library, and what to call or run next.
 */

export const SHADCN_ADD = "npx shadcn@latest add";

export type Window = { offset: number; limit: number };

export const DEFAULT_LIMIT = 100;

/** The slice of `items` the window asks for (`limit: 0` means everything). */
export function paginate<T>(items: T[], window: Window): T[] {
    const end = window.limit > 0 ? window.offset + window.limit : undefined;
    return items.slice(window.offset, end);
}

function pageFooter(total: number, shown: number, window: Window): string {
    if (shown === 0) return "";
    const first = window.offset + 1;
    const last = window.offset + shown;
    const lines = [`Showing ${first}–${last} of ${total}.`];
    if (last < total)
        lines.push(
            `More items available. Use offset: ${last} to see the next ones.`,
        );
    return lines.join("\n");
}

export function absolute(site: string, path: string): string {
    return /^https?:\/\//.test(path)
        ? path
        : `${site.replace(/\/+$/, "")}${path}`;
}

/** `@fragiola/select`: the name a Fragiola UI component is added with. */
export function registryName(
    component: Component,
    namespace = "@fragiola",
): string {
    return `${namespace}/${component.name}`;
}

export function addCommand(names: string[]): string {
    return `${SHADCN_ADD} ${names.join(" ")}`;
}

/**
 * One way to add a Fragiola UI item: in one framework (v1.10's
 * `registry.frameworks`), or, for an index without frameworks, the shadcn
 * command (`framework` undefined).
 */
export interface UiInstall {
    framework: string | undefined;
    /** The command for this one item, ready to run. */
    command: string;
    /** The command with `{name}` for any item. */
    template: string;
    /** The item in that framework's registry. */
    item: string;
    /** The `components.json` entry the command needs, if any. */
    componentsJson: Record<string, { url: string }> | undefined;
}

/** The command for several items: the template's `{name}` word once per item. */
export function commandFor(template: string, names: string[]): string {
    return template
        .split(" ")
        .flatMap((word) =>
            word.includes("{name}")
                ? names.map((name) => word.replaceAll("{name}", name))
                : [word],
        )
        .join(" ");
}

/**
 * How a Fragiola UI component is added, by framework, from the agent index: its
 * `install` (v1.10), else the registry's frameworks, else the one shadcn
 * command. `framework` keeps that framework's line, none when the registry is
 * not published for it (an index without frameworks keeps its one line).
 */
export function uiInstalls(
    component: Component,
    registry: Registry | undefined,
    framework?: string,
): UiInstall[] {
    const namespace = registry?.namespace ?? "@fragiola";
    const frameworks = registry?.frameworks ?? [];
    if (frameworks.length === 0 && !component.install) {
        return [
            {
                framework: undefined,
                command: addCommand([registryName(component, namespace)]),
                template: `${SHADCN_ADD} ${namespace}/{name}`,
                item: component.item,
                componentsJson: registry?.componentsJson ?? {
                    [namespace]: { url: "https://fragiola.com/r/{name}.json" },
                },
            },
        ];
    }
    const names = component.install
        ? Object.keys(component.install)
        : frameworks.map((entry) => entry.framework);
    const lines = names.map((name): UiInstall => {
        const entry = frameworks.find((known) => known.framework === name);
        const given = component.install?.[name];
        const template =
            entry?.command ??
            given?.command.replace(component.name, "{name}") ??
            `${SHADCN_ADD} ${namespace}/{name}`;
        return {
            framework: name,
            command: given?.command ?? commandFor(template, [component.name]),
            template,
            item:
                given?.item ??
                entry?.item.replace("{name}", component.name) ??
                component.item,
            componentsJson:
                entry?.componentsJson ??
                (entry?.default ? registry?.componentsJson : undefined),
        };
    });
    if (framework === undefined) return lines;
    const wanted = framework.trim().toLowerCase();
    return lines.filter((line) => line.framework === wanted);
}

/** The frameworks Fragiola UI is published for, for "its frameworks: …". */
export function uiFrameworks(
    component: Component,
    registry: Registry | undefined,
): string[] {
    return uiInstalls(component, registry).flatMap((line) =>
        line.framework ? [line.framework] : [],
    );
}

/** `npm install …` and `pnpm add …` for a set of packages. */
export function installCommands(packages: string[]): [string, string] {
    const list = packages.join(" ");
    return [`npm install ${list}`, `pnpm add ${list}`];
}

/** One way to install a library: for one framework (its adapter), or without one (the core). */
export interface LibraryInstall {
    /** `react`, `vue`, …; undefined for the core alone */
    framework: string | undefined;
    package: string;
}

/**
 * How a library is installed, the way its docs say: the adapter for the project's framework, which
 * depends on the core and re-exports it, never the core and adapters together. One line per
 * adapter, then the core alone for framework-free use. `packages` are the ones asked for (a
 * package name narrows to it); `framework` keeps only that framework's adapter.
 */
export function libraryInstalls(
    packages: Package[],
    framework?: string,
): LibraryInstall[] {
    const adapters: LibraryInstall[] = packages
        .filter((pkg) => pkg.role === "adapter")
        .map((pkg) => ({
            framework: pkg.framework ?? frameworkOf(pkg.name),
            package: pkg.name,
        }));
    const core: LibraryInstall[] = packages
        .filter((pkg) => pkg.role === "core")
        .map((pkg) => ({ framework: undefined, package: pkg.name }));
    // A core asked for by name stays the core: a framework narrows adapters only.
    if (framework !== undefined && adapters.length > 0) {
        const wanted = framework.trim().toLowerCase();
        return adapters.filter(
            (line) => line.framework?.toLowerCase() === wanted,
        );
    }
    return [...adapters, ...core];
}

/** `@fragiola/dockable-react` → `react`: the adapter's framework when the index omits it. */
function frameworkOf(name: string): string | undefined {
    return name.match(/-([a-z]+)$/)?.[1];
}

/** `react` / `no framework (the core alone)`: the label of an install line. */
export function installLabel(line: LibraryInstall): string {
    return line.framework ?? "no framework (the core alone)";
}

/** The adapters' frameworks of a library, for "it has: react, vue". */
export function adapterFrameworks(packages: Package[]): string[] {
    return libraryInstalls(packages)
        .map((line) => line.framework)
        .filter((name): name is string => name !== undefined);
}

const ADAPTER_NOTE =
    "Install the adapter for the project's framework: it depends on the core, so one install is enough, and the app imports from the adapter as the library's docs show. Never install several adapters, nor the core next to an adapter.";

/** The packages a section label names: `API: primitives (@fragiola/x-react, @fragiola/x-vue)`. */
export function sectionPackages(section: string): string[] {
    const inside = section.match(/\(([^)]*)\)/)?.[1] ?? "";
    return inside.match(/@[\w./-]+/g) ?? [];
}

/** The adapter package of a project for a framework. */
export function adapterPackage(
    project: Project,
    framework: string | undefined,
): string | undefined {
    if (!framework) return undefined;
    return project.packages.find((pkg) => packageFramework(pkg) === framework)
        ?.name;
}

/**
 * The packages a page documents: the ones its section label names, narrowed to the framework's
 * adapter when the label names it. An API section naming no package is about the adapters (a
 * core section names the core), so it is the framework's adapter, else every package.
 */
export function pagePackages(
    project: Project,
    page: Page | undefined,
    framework?: string,
): string[] {
    const named = page ? sectionPackages(page.section) : [];
    const adapter = adapterPackage(project, framework);
    if (named.length > 0)
        return adapter && named.includes(adapter) ? [adapter] : named;
    if (adapter) return [adapter];
    if (page?.api) return project.packages.map((pkg) => pkg.name);
    const core =
        project.packages.find((pkg) => pkg.role === "core") ??
        project.packages[0];
    return core ? [core.name] : [];
}

/**
 * The API page of a project for one framework, when it has one: the page named after the
 * framework (`api/vue`, `api/primitives/angular`), else the only page of a section that names
 * that adapter alone.
 */
export function frameworkApiPage(
    project: Project,
    framework: string | undefined,
): Page | undefined {
    if (!framework) return undefined;
    const api = project.pages.filter((page) => page.api);
    const byName = api.find((page) => leaf(page.path) === framework);
    if (byName) return byName;
    const adapter = adapterPackage(project, framework);
    if (!adapter) return undefined;
    const own = api.filter((page) => {
        const named = sectionPackages(page.section);
        return named.length === 1 && named[0] === adapter;
    });
    return own.length === 1 ? own[0] : undefined;
}

/** Whether an API page belongs to another framework than the one asked for. */
function ofOtherFramework(
    project: Project,
    page: Page,
    framework: string,
): boolean {
    const name = leaf(page.path);
    if (name === framework) return false;
    const frameworks = projectFrameworks(project);
    if (frameworks.includes(name)) return true;
    const adapters = new Set(
        project.packages
            .filter((pkg) => pkg.role === "adapter")
            .map((pkg) => pkg.name),
    );
    const named = sectionPackages(page.section).filter((pkg) =>
        adapters.has(pkg),
    );
    const own = adapterPackage(project, framework);
    return named.length > 0 && !(own !== undefined && named.includes(own));
}

/** The answer for a framework a project is not available in: what it has, and no page. */
export function formatUnsupported(project: Project, framework: string): string {
    const known = projectFrameworks(project);
    const has = known.length > 0 ? known.join(", ") : "none listed";
    return project.kind === "registry"
        ? `${project.title} is not available for ${framework}: its components are ${has} source code. Nothing of it applies to a ${framework} project.`
        : `${project.title} has no ${framework} adapter. Its frameworks: ${has}. Nothing in its docs is written for ${framework}: call again with one of those frameworks, or without framework to read the page for all of them.`;
}

export function componentTag(): string {
    return "[ui · source code]";
}

export function libraryTag(packages: string[]): string {
    return `[library · ${packages.length > 0 ? packages.join(", ") : "npm package"}]`;
}

function kindLabel(project: Project): string {
    return project.kind === "registry"
        ? "Fragiola UI: source code through the shadcn registry"
        : "library: npm packages";
}

function packageLine(packages: Package[]): string {
    return packages
        .map((pkg) =>
            pkg.role === "adapter" && pkg.framework
                ? `\`${pkg.name}\` (${pkg.framework} adapter)`
                : `\`${pkg.name}\` (${pkg.role})`,
        )
        .join(", ");
}

/** The "also a library" hint: the install of one framework, and where the others are. */
function alsoLibrary(project: Project): string {
    const [first] = libraryInstalls(project.packages);
    if (!first) return "see get_component";
    return `\`${installCommands([first.package])[0]}\` for ${installLabel(first)} (get_install_command lists every framework)`;
}

function componentsJsonSnippet(
    registries: Record<string, { url: string }>,
): string {
    return ["```json", JSON.stringify({ registries }, null, 4), "```"].join(
        "\n",
    );
}

/** The steps that add Fragiola UI items with one command: the components.json entry, then the command. */
function uiSteps(install: UiInstall, names: string[]): string[] {
    const command = ["```bash", commandFor(install.template, names), "```"];
    if (!install.componentsJson)
        return [
            "Add the components (the command copies their source and their registry dependencies; no components.json entry is needed):",
            "",
            ...command,
            "",
        ];
    return [
        "1. Add the @fragiola registry to components.json (once per project):",
        "",
        componentsJsonSnippet(install.componentsJson),
        "",
        "2. Add the components (the CLI copies their source and their registry dependencies):",
        "",
        ...command,
        "",
    ];
}

/** "Fragiola UI is not published for svelte. Its frameworks: react, vue, angular." */
export function uiUnsupported(framework: string, frameworks: string[]): string {
    return `Fragiola UI is not published for ${framework}. Its frameworks: ${frameworks.join(", ")}. Nothing of it applies to a ${framework} project.`;
}

export function formatProjects(
    projects: Project[],
    site: string,
    registry?: Registry,
): string {
    if (projects.length === 0) return "No Fragiola projects are published.";
    const lines: string[] = [`Fragiola has ${projects.length} projects.`, ""];
    for (const project of projects) {
        lines.push(
            `## ${project.title} (\`${project.slug}\`): ${kindLabel(project)}`,
            "",
        );
        if (project.description) lines.push(project.description, "");
        if (project.kind === "registry") {
            lines.push(
                `- Components: ${project.components.length} (list_components with project "${project.slug}")`,
            );
            const frameworks = registry?.frameworks ?? [];
            if (frameworks.length === 0) {
                lines.push(
                    `- Setup: add the registry to components.json, then \`${SHADCN_ADD} ${registry?.namespace ?? "@fragiola"}/<name>\``,
                );
            } else {
                lines.push(
                    "- Add, by framework (get_install_command with framework gives the setup):",
                    ...frameworks.map(
                        (entry) =>
                            `  - ${entry.framework}: \`${entry.command.replace("{name}", "<name>")}\``,
                    ),
                );
            }
        } else {
            lines.push(
                `- Packages: ${packageLine(project.packages) || "none listed"}`,
            );
            const installs = libraryInstalls(project.packages);
            if (installs.length > 0) {
                lines.push(
                    "- Install (one line, for the project's framework; the adapter brings the core):",
                    ...installs.map(
                        (line) =>
                            `  - ${installLabel(line)}: \`${installCommands([line.package])[0]}\``,
                    ),
                );
            }
            const api = project.pages.filter((page) => page.api).length;
            lines.push(
                api > 0
                    ? `- API pages: ${api} (get_api with project "${project.slug}")`
                    : `- API pages: none; the concepts and guides document it (get_docs with project "${project.slug}")`,
            );
        }
        if (project.frameworks.length > 0)
            lines.push(`- Frameworks: ${project.frameworks.join(", ")}`);
        lines.push(
            `- Docs: ${absolute(site, project.docs)} (${project.pages.length} pages, get_docs)`,
        );
        if (project.examples.length > 0)
            lines.push(`- Examples: ${project.examples.length}`);
        if (project.repository)
            lines.push(`- Repository: ${project.repository}`);
        lines.push("");
    }
    return lines.join("\n").trimEnd();
}

function entryLines(
    entry: CatalogEntry,
    namespace: string | undefined,
): string[] {
    if (entry.kind === "registry") {
        const { component } = entry;
        const about = component.description
            ? ` - ${component.description}`
            : "";
        return [
            `- ${component.name} (${component.group})${about} ${componentTag()}`,
            `  Add: \`${addCommand([registryName(component, namespace)])}\``,
        ];
    }
    const { project, page } = entry;
    if (!page) {
        return [
            `- ${project.slug}: ${project.title} - ${project.description} ${libraryTag(project.packages.map((pkg) => pkg.name))}`,
            `  Details: get_component { names: ["${project.slug}"] }`,
        ];
    }
    const about = page.description ? ` - ${page.description}` : "";
    return [
        `- ${project.slug}/${page.path}: ${page.title}${about} ${libraryTag(pagePackages(project, page))}`,
        `  Details: get_api { project: "${project.slug}", name: "${page.path}" }`,
    ];
}

export function formatEntries(
    entries: CatalogEntry[],
    window: Window,
    namespace: string | undefined,
): string {
    if (entries.length === 0) return "No components match these filters.";
    const shown = paginate(entries, window);
    if (shown.length === 0) {
        return `There are ${entries.length} components; offset ${window.offset} is past the end.`;
    }
    const ui = shown.filter((entry) => entry.kind === "registry");
    const libraries = shown.filter((entry) => entry.kind === "library");
    const lines: string[] = [
        `Found ${entries.length} Fragiola components.`,
        "",
    ];
    if (ui.length > 0) {
        lines.push(
            "## Fragiola UI: source code (copied into the project with the shadcn CLI)",
            "",
            ...ui.flatMap((entry) => entryLines(entry, namespace)),
            "",
        );
    }
    if (libraries.length > 0) {
        lines.push(
            "## Libraries: npm packages (installed and imported)",
            "",
            ...libraries.flatMap((entry) => entryLines(entry, namespace)),
            "",
        );
    }
    lines.push(pageFooter(entries.length, shown.length, window));
    return lines.join("\n").trimEnd();
}

/** An example of a project: where it runs. No tool returns an example's source. */
export function formatExample(
    project: Project,
    example: Example,
    site: string,
): string {
    const about = example.description ? `\n\n${example.description}` : "";
    return [
        `## ${example.title} (example \`${example.id}\` of ${project.title})${about}`,
        "",
        `- Live example and its code: ${absolute(site, example.url)}`,
        ...(example.level ? [`- Group: ${example.level}`] : []),
        "",
        `Examples run on the site: no tool returns their source. For code to copy, read the docs page on the same topic: get_docs { project: "${project.slug}" } lists them.`,
    ].join("\n");
}

export function formatSearch(
    query: string,
    hits: SearchHit[],
    window: Window,
    namespace: string | undefined,
    site = "",
    project?: Project,
): string {
    if (hits.length === 0) {
        const where = project ? ` in ${project.title}` : "";
        const next = project
            ? `get_docs { project: "${project.slug}" } lists its pages`
            : "list_projects names every project";
        return `No Fragiola components, docs pages, projects or examples match "${query}"${where}. Try fewer or other words (the name of the feature, not a sentence); ${next}.`;
    }
    const shown = paginate(hits, window);
    if (shown.length === 0) {
        return `There are ${hits.length} results for "${query}"; offset ${window.offset} is past the end. Use a smaller offset.`;
    }
    const lines: string[] = [
        `Found ${hits.length} results for "${query}"${project ? ` in ${project.title}` : ""}.`,
        "",
    ];
    for (const hit of shown) {
        if (hit.type === "component") {
            lines.push(...entryLines(hit.entry, namespace));
            lines.push(
                `  Docs and files: get_component { names: ["${hit.entry.component.name}"] }`,
            );
            continue;
        }
        if (hit.type === "project") {
            const { project: owner } = hit;
            lines.push(
                `- ${owner.title} (\`${owner.slug}\`) - ${owner.description} [project · ${kindLabel(owner)}]`,
                owner.kind === "registry"
                    ? `  Next: list_components { project: "${owner.slug}" } · get_docs { project: "${owner.slug}" }`
                    : `  Next: get_install_command { items: ["${owner.slug}"], framework } · get_docs { project: "${owner.slug}" }`,
            );
            continue;
        }
        if (hit.type === "example") {
            const { project: owner, example } = hit;
            const about = example.description
                ? ` - ${example.description}`
                : "";
            lines.push(
                `- ${owner.title} › Example › ${example.title}${about} [example · runs on the site]`,
                `  Open: ${absolute(site, example.url)}`,
            );
            continue;
        }
        const { project: owner, page } = hit;
        const tag =
            owner.kind === "registry"
                ? "[ui docs]"
                : `[library docs · ${pagePackages(owner, page).join(", ") || owner.slug}]`;
        const about = page.description ? ` - ${page.description}` : "";
        lines.push(
            `- ${owner.title} › ${page.section} › ${page.title}${about} ${tag}`,
            `  Read: get_docs { project: "${owner.slug}", path: "${page.path}" }`,
        );
    }
    lines.push("", pageFooter(hits.length, shown.length, window));
    return lines.join("\n").trimEnd();
}

export function formatComponent(input: {
    project: Project;
    component: Component;
    item: RegistryItem;
    docs: string | undefined;
    includeCode: boolean;
    site: string;
    registry: Registry | undefined;
    /** The project's framework: the item and its command are that framework's. */
    framework?: string | undefined;
}): string {
    const { project, component, item, docs, includeCode, site, registry } =
        input;
    const name = registryName(component, registry?.namespace);
    const installs = uiInstalls(component, registry, input.framework);
    const lines: string[] = [
        `## ${component.title ?? component.name} (Fragiola UI \`${component.name}\`) ${componentTag()}`,
        "",
        `Kind: Fragiola UI, source code from the Fragiola registry. \`${name}\` is its registry name, not an npm package: the add command copies the code into the project, which owns it.`,
        "",
    ];
    const description = item.description ?? component.description;
    if (description) lines.push(description, "");
    lines.push(`- Group: ${component.group} (${item.type})`);
    const [only] = installs;
    if (installs.length === 1 && only) {
        lines.push(
            `- Add${only.framework ? ` (${only.framework})` : ""}: \`${only.command}\``,
        );
        if (only.framework && only.componentsJson)
            lines.push(
                `- components.json, once per project: \`${JSON.stringify({ registries: only.componentsJson })}\``,
            );
    } else {
        lines.push(
            "- Add, by framework (pass framework for the project's alone):",
            ...installs.map(
                (line) =>
                    `  - ${line.framework}: \`${line.command}\`${line.componentsJson ? ` (components.json: \`${JSON.stringify({ registries: line.componentsJson })}\`)` : ""}`,
            ),
        );
    }
    if (item.registryDependencies.length > 0) {
        lines.push(
            `- Registry dependencies (added with it): ${item.registryDependencies.join(", ")}`,
        );
    }
    if (item.dependencies.length > 0)
        lines.push(
            `- npm dependencies (installed with it): ${item.dependencies.join(", ")}`,
        );
    if (item.devDependencies.length > 0)
        lines.push(
            `- npm dev dependencies: ${item.devDependencies.join(", ")}`,
        );
    if (component.docs)
        lines.push(
            `- Docs: ${absolute(site, `${project.docs}${component.docs}/`)}`,
        );
    lines.push("", `### Files (${item.files.length})`, "");
    for (const file of item.files) {
        lines.push(`- ${file.path}${file.target ? ` → ${file.target}` : ""}`);
    }
    if (includeCode) {
        for (const file of item.files) {
            if (file.content === undefined) continue;
            const language = file.path.split(".").at(-1) ?? "";
            lines.push(
                "",
                `#### ${file.path}`,
                "",
                `\`\`\`${language}`,
                file.content.trimEnd(),
                "```",
            );
        }
    } else if (item.files.length > 0) {
        lines.push("", "Call again with include_code: true for the source.");
    }
    if (docs) lines.push("", "### Documentation", "", docs.trim());
    return lines.join("\n");
}

export function formatLibrary(
    project: Project,
    packages: Package[],
    site: string,
): string {
    const names = (packages.length > 0 ? packages : project.packages).map(
        (pkg) => pkg.name,
    );
    const installs = libraryInstalls(
        packages.length > 0 ? packages : project.packages,
    );
    const api = project.pages.filter((page) => page.api);
    const lines: string[] = [
        `## ${project.title} (\`${project.slug}\`) ${libraryTag(names)}`,
        "",
        "Kind: Fragiola library, npm packages to install and import. Headless: it ships behaviour and accessibility, never CSS.",
        "",
    ];
    if (project.description) lines.push(project.description, "");
    lines.push(`- Packages: ${packageLine(project.packages) || "none listed"}`);
    if (installs.length > 0) {
        lines.push(
            "- Install (one line, for the project's framework; the adapter brings the core):",
            ...installs.map((line) => {
                const [npm, pnpm] = installCommands([line.package]);
                return `  - ${installLabel(line)}: \`${npm}\` (or \`${pnpm}\`)`;
            }),
        );
    }
    lines.push(`- Docs: ${absolute(site, project.docs)}`);
    if (project.repository) lines.push(`- Repository: ${project.repository}`);
    lines.push("");
    if (api.length > 0) {
        lines.push(
            `### API pages (${api.length})`,
            "",
            ...api.map((page) => apiLine(project, page)),
        );
    } else {
        lines.push(
            "### API",
            "",
            `${project.title} has no API reference pages. Its concepts and guides document the model and the primitives: get_docs { project: "${project.slug}" }.`,
        );
    }
    return lines.join("\n");
}

function apiLine(project: Project, page: Page): string {
    const about = page.description ? ` - ${page.description}` : "";
    return `- ${page.path}: ${page.title}${about} (${page.section}). get_api { project: "${project.slug}", name: "${page.path}" }`;
}

export function formatApiList(project: Project, framework?: string): string {
    if (project.kind === "registry") {
        return `${project.title} is source code, not a library: its components have no API package. Read a component with get_component, or its docs with get_docs { project: "${project.slug}" }.`;
    }
    const api = project.pages.filter((page) => page.api);
    if (api.length === 0) {
        const concepts = project.pages.filter((page) =>
            /concept|model|api/i.test(`${page.section} ${page.path}`),
        );
        const lines = [
            `${project.title} has no API reference pages yet. Its concept pages document the model and the primitives:`,
            "",
            ...(concepts.length > 0 ? concepts : project.pages).map(
                (page) =>
                    `- ${page.path}: ${page.title}. get_docs { project: "${project.slug}", path: "${page.path}" }`,
            ),
        ];
        return lines.join("\n");
    }
    // For one framework: its adapter's pages and the shared ones; the other adapters' are named.
    const shown = framework
        ? api.filter((page) => !ofOtherFramework(project, page, framework))
        : api;
    const hidden = api.filter((page) => !shown.includes(page));
    const sections = groupBySection(shown);
    const lines: string[] = [
        framework
            ? `${project.title} API reference for ${framework} (${shown.length} of ${api.length} pages).`
            : `${project.title} API reference (${api.length} pages).`,
        "",
    ];
    const own = frameworkApiPage(project, framework);
    if (framework && own) {
        lines.push(
            `Start with ${own.path} (${own.title}): it is the ${framework} reference. get_api { project: "${project.slug}", name: "${own.path}" }`,
            "",
        );
    }
    for (const [section, pages] of sections) {
        lines.push(
            `## ${section}`,
            "",
            ...pages.map((page) => apiLine(project, page)),
            "",
        );
    }
    if (hidden.length > 0) {
        const others = [...groupBySection(hidden)].map(
            ([section, pages]) => `${section} (${pages.length})`,
        );
        lines.push(
            `Not listed, other frameworks: ${others.join("; ")}. When a ${framework} page refers to one of them, read it by name; get_api without framework lists them all.`,
        );
    }
    return lines.join("\n").trimEnd();
}

function groupBySection(pages: Page[]): Map<string, Page[]> {
    const sections = new Map<string, Page[]>();
    for (const page of pages) {
        const list = sections.get(page.section) ?? [];
        list.push(page);
        sections.set(page.section, list);
    }
    return sections;
}

export function formatPageList(
    project: Project,
    site: string,
    section?: string,
): string {
    if (project.pages.length === 0)
        return `${project.title} has no docs pages.`;
    const groups = [...groupBySection(project.pages)];
    const wanted = section?.trim().toLowerCase();
    const shown = wanted
        ? groups.filter(([label]) => label.toLowerCase().startsWith(wanted))
        : groups;
    if (wanted && shown.length === 0) {
        throw new ContentError(
            "NOT_FOUND",
            `${project.title} has no docs section starting with "${section}".`,
            {
                suggestion: `Its sections: ${groups.map(([label]) => label).join("; ")}.`,
            },
        );
    }
    const count = shown.reduce((sum, [, pages]) => sum + pages.length, 0);
    const lines: string[] = [
        wanted
            ? `${project.title} docs, ${count} of ${project.pages.length} pages (${kindLabel(project)}). Read one with get_docs { project: "${project.slug}", path: "<path>" }.`
            : `${project.title} docs (${project.pages.length} pages, ${kindLabel(project)}). Read one with get_docs { project: "${project.slug}", path: "<path>" }.`,
        "",
    ];
    for (const [label, pages] of shown) {
        lines.push(`## ${label}`, "");
        for (const page of pages) {
            const about = page.description ? ` - ${page.description}` : "";
            lines.push(`- ${page.path}: ${page.title}${about}`);
        }
        lines.push("");
    }
    if (wanted) {
        const rest = groups
            .filter((group) => !shown.includes(group))
            .map(([label, pages]) => `${label} (${pages.length})`);
        if (rest.length > 0)
            lines.push(`Other sections: ${rest.join("; ")}.`, "");
    }
    lines.push(`Site: ${absolute(site, project.docs)}`);
    return lines.join("\n");
}

/** `Common props` / `#common-props` → `common-props`: a heading as site links name it. */
function anchorOf(text: string): string {
    return text
        .trim()
        .toLowerCase()
        .replace(/^#+\s*/, "")
        .replace(/[`*_~]/g, "")
        .replace(/[^\p{L}\p{N}\s-]/gu, "")
        .trim()
        .replace(/\s+/g, "-");
}

/**
 * The part of a Markdown page under one heading: from the heading to the next one of the same
 * or a higher level. The heading is matched by its text or its anchor. Headings inside code
 * blocks are not headings.
 */
export function pagePart(
    markdown: string,
    heading: string,
    title: string,
): string {
    const lines = markdown.split("\n");
    const headings: { line: number; level: number; text: string }[] = [];
    let fence: string | undefined;
    for (const [index, line] of lines.entries()) {
        const mark = line.match(/^\s*(`{3,}|~{3,})/)?.[1];
        if (mark) {
            if (!fence) fence = mark[0];
            else if (mark[0] === fence) fence = undefined;
            continue;
        }
        if (fence) continue;
        const found = line.match(/^(#{1,6})\s+(.+?)\s*#*$/);
        if (found?.[1] && found[2])
            headings.push({
                line: index,
                level: found[1].length,
                text: found[2],
            });
    }
    const wanted = anchorOf(heading);
    const start = headings.find((entry) => anchorOf(entry.text) === wanted);
    if (!start) {
        throw new ContentError(
            "NOT_FOUND",
            `"${title}" has no heading "${heading}".`,
            {
                suggestion: `Its headings: ${headings
                    .filter((entry) => entry.level > 1)
                    .map((entry) => entry.text)
                    .join(
                        "; ",
                    )}. Call again with one of them, or without heading for the whole page.`,
            },
        );
    }
    const next = headings.find(
        (entry) => entry.line > start.line && entry.level <= start.level,
    );
    return lines
        .slice(start.line, next?.line ?? lines.length)
        .join("\n")
        .trim();
}

export function formatPage(
    project: Project,
    page: Page,
    markdown: string,
    site: string,
    options: {
        framework?: string | undefined;
        heading?: string | undefined;
    } = {},
): string {
    const { framework, heading } = options;
    const kind =
        project.kind === "registry"
            ? componentTag()
            : libraryTag(
                  page.api
                      ? pagePackages(project, page, framework)
                      : (adapterPackage(project, framework) ?? "") !== ""
                        ? [adapterPackage(project, framework) as string]
                        : project.packages.map((pkg) => pkg.name),
              );
    const body = heading
        ? pagePart(markdown, heading, page.title)
        : markdown.trim();
    const lines = [
        `Source: ${absolute(site, page.url)} (${project.title} › ${page.section}${framework && page.frameworkMarkdown?.[framework] ? `, for ${framework}` : ""}) ${kind}`,
        "",
        body,
    ];
    // An API page read for a framework that has its own reference: say where it is.
    const own = frameworkApiPage(project, framework);
    if (
        framework &&
        page.api &&
        own &&
        own.path !== page.path &&
        sectionPackages(page.section).some((pkg) =>
            project.packages.some(
                (known) => known.name === pkg && known.role === "adapter",
            ),
        )
    ) {
        lines.push(
            "",
            "---",
            "",
            `For ${framework}, ${own.title} (${own.path}) is the reference of \`${adapterPackage(project, framework) ?? framework}\`, and says how this page's props map: get_api { project: "${project.slug}", name: "${own.path}" }.`,
        );
    }
    return lines.join("\n");
}

export function formatInstall(
    resolved: { name: string; found: Resolved[] }[],
    registry: Registry | undefined,
    framework?: string,
): string {
    const components = new Map<string, Component>();
    const libraries = new Map<
        string,
        { project: Project; packages: Package[] }
    >();
    const unknown: string[] = [];
    const alsoNamed: string[] = [];
    for (const { name, found } of resolved) {
        const first = found[0];
        if (!first) {
            unknown.push(name);
            continue;
        }
        // The first meaning is installed (a library slug or package name before
        // a component of the same name); the others are named, never dropped.
        if (first.type === "component") {
            components.set(first.component.name, first.component);
        } else {
            const { project } = first;
            const asked =
                first.type === "library" ? first.packages : project.packages;
            const entry = libraries.get(project.slug) ?? {
                project,
                packages: [],
            };
            for (const pkg of asked) {
                if (!entry.packages.some((known) => known.name === pkg.name)) {
                    entry.packages.push(pkg);
                }
            }
            libraries.set(project.slug, entry);
        }
        for (const other of found.slice(1)) {
            if (other.type === "component") {
                // A Fragiola UI component is no option for a framework it is not published for.
                const [install] = uiInstalls(
                    other.component,
                    registry,
                    framework,
                );
                if (
                    !install ||
                    (framework !== undefined &&
                        install.framework === undefined &&
                        other.project.frameworks.length > 0 &&
                        !other.project.frameworks.includes(
                            framework.trim().toLowerCase(),
                        ))
                )
                    continue;
                alsoNamed.push(
                    `"${name}" is also a Fragiola UI component (source code): \`${install.command}\`${install.framework ? ` (${install.framework}${framework ? "" : "; get_install_command with framework for another"})` : ""}.`,
                );
            } else {
                alsoNamed.push(
                    `"${name}" is also the ${other.project.title} library (npm packages): ${alsoLibrary(other.project)}.`,
                );
            }
        }
    }
    const lines: string[] = [];
    const [sample] = components.values();
    if (sample) {
        const names = [...components.keys()];
        const installs = uiInstalls(sample, registry, framework);
        lines.push("## Fragiola UI (source code)", "");
        const [only] = installs;
        if (installs.length === 0) {
            lines.push(
                uiUnsupported(framework ?? "", uiFrameworks(sample, registry)),
                "",
            );
        } else if (installs.length === 1 && only) {
            if (only.framework) lines.push(`For ${only.framework}:`, "");
            lines.push(...uiSteps(only, names));
        } else {
            lines.push(
                "Each framework has its own registry and command: use the project's (pass framework to get it alone).",
                "",
            );
            for (const install of installs) {
                lines.push(
                    `### ${install.framework}`,
                    "",
                    ...uiSteps(install, names),
                );
            }
        }
    }
    if (libraries.size > 0) {
        lines.push("## Libraries (npm packages)", "", ADAPTER_NOTE, "");
        for (const { project, packages } of libraries.values()) {
            const installs = libraryInstalls(packages, framework);
            lines.push(`### ${project.title} (\`${project.slug}\`)`, "");
            if (installs.length === 0) {
                const known = adapterFrameworks(project.packages);
                lines.push(
                    `${project.title} has no ${framework} adapter. Its frameworks: ${known.join(", ") || "none (the core alone)"}.`,
                    "",
                );
                continue;
            }
            lines.push("```bash");
            for (const line of installs) {
                const [npm, pnpm] = installCommands([line.package]);
                lines.push(`# ${installLabel(line)}`, npm, `# or: ${pnpm}`);
            }
            lines.push("```", "");
        }
    }
    if (alsoNamed.length > 0) {
        lines.push(
            "## Same name, other kind",
            "",
            ...alsoNamed.map((line) => `- ${line}`),
            "",
        );
    }
    if (unknown.length > 0) {
        lines.push(
            `Not found: ${unknown.join(", ")}. Use search_fragiola or list_components to find the right names.`,
        );
    }
    return lines.join("\n").trimEnd();
}

export function formatNotFound(names: string[]): string {
    return `No Fragiola component, library or package is named ${names.map((name) => `"${name}"`).join(", ")}. Use search_fragiola or list_components to find the right names.`;
}

export function formatError(error: unknown): string {
    if (error instanceof ContentError) {
        const lines = [`Error (${error.code}): ${error.message}`];
        if (error.suggestion) lines.push("", `Suggestion: ${error.suggestion}`);
        if (process.env.FRAGIOLA_URL)
            lines.push(
                "",
                `FRAGIOLA_URL is set to ${process.env.FRAGIOLA_URL}.`,
            );
        return lines.join("\n");
    }
    return `Error: ${error instanceof Error ? error.message : String(error)}`;
}
