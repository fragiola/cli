import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname, join, relative, resolve, sep } from "node:path";
import { Command, Option } from "commander";
import { type ContentClient, createContentClient } from "../content/fetcher.ts";
import { resolveAliasDirs } from "../lib/project/aliases.ts";
import {
    COMPONENTS_JSON,
    type ComponentsJson,
    createComponentsJson,
    detectCssFile,
    projectAliases,
    readComponentsJson,
    writeComponentsJson,
} from "../lib/project/components-json.ts";
import {
    addArguments,
    declaredPackages,
    detectFramework,
    detectPackageManager,
    type PackageManager,
    packageName,
    readPackageJson,
} from "../lib/project/detect.ts";
import { type InstallRunner, runInstall } from "../lib/project/install.ts";
import {
    registryFrameworks,
    resolveRegistry,
    walkItems,
} from "../lib/registry/resolve.ts";
import { hasCss, mergeCss } from "../lib/write/css.ts";
import { rewriteImports } from "../lib/write/rewrite.ts";
import { targetPath } from "../lib/write/targets.ts";

export type AddOptions = {
    /** Item names: `button`, `@fragiola/button`, or an item URL. */
    items: string[];
    /** The project directory (it must exist). */
    cwd: string;
    /** The project's framework; detected from the project when absent. */
    framework?: string | undefined;
    /** Replace files that differ from the registry's. */
    overwrite?: boolean | undefined;
    /** Say what would happen; write and install nothing. */
    dryRun?: boolean | undefined;
    /** The site reader (tests point it at the fixture site). */
    client?: ContentClient;
    /** Runs the package manager (tests record the calls instead). */
    install?: InstallRunner;
    /** Where the report goes (stdout by default). */
    print?: (report: string) => void;
};

export type FileAction = "create" | "overwrite" | "unchanged" | "keep";

export type AddResult = {
    framework: string;
    items: string[];
    componentsJson: "create" | "existing";
    files: { path: string; action: FileAction }[];
    css:
        | { path: string; action: "create" | "update" | "unchanged" }
        | undefined;
    packageManager: PackageManager;
    dependencies: string[];
    devDependencies: string[];
    notes: string[];
    report: string;
};

const display = (root: string, path: string) =>
    relative(root, path).split(sep).join("/");

async function readText(path: string): Promise<string | undefined> {
    try {
        return await readFile(path, "utf8");
    } catch {
        return undefined;
    }
}

/** The packages to install: each once (the first spec wins), not already declared, by name. */
function toInstall(specs: string[], declared: Set<string>): string[] {
    const byName = new Map<string, string>();
    for (const spec of specs) {
        const name = packageName(spec);
        if (!declared.has(name) && !byName.has(name)) byName.set(name, spec);
    }
    return [...byName.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([, spec]) => spec);
}

/**
 * `fragiola add`: installs Fragiola UI items from the registry of the
 * project's framework, the way shadcn's `add` does: every registry dependency
 * once, files at their targets with the registry's imports rewritten to the
 * project's aliases, the npm packages, and the CSS. A file that differs from
 * the registry's is kept unless `overwrite`. No prompts.
 */
export async function addItems(options: AddOptions): Promise<AddResult> {
    if (options.items.length === 0)
        throw new Error("Name at least one item: fragiola add <items...>.");
    const root = resolve(options.cwd);
    const isDirectory = await stat(root).then(
        (stats) => stats.isDirectory(),
        () => false,
    );
    if (!isDirectory)
        throw new Error(
            `${root} is not a directory. Run fragiola add in the project, or point --cwd at it.`,
        );
    const client = options.client ?? createContentClient();
    const index = await client.index();
    const pkg = await readPackageJson(root);
    const framework =
        options.framework?.trim().toLowerCase() ||
        (await detectFramework(root, pkg));
    if (!framework)
        throw new Error(
            `Could not tell the project's framework (no angular.json, and package.json lists none of @angular/core, vue or react). Pass it with --framework: ${registryFrameworks(index).join(", ")}.`,
        );
    const existing = await readComponentsJson(root);
    const source = resolveRegistry(index, client, framework, existing);
    const config: ComponentsJson =
        existing ??
        createComponentsJson(
            framework,
            await detectCssFile(root, framework),
            source.componentsJson,
        );
    const aliases = projectAliases(framework, config);
    const dirs = await resolveAliasDirs(root, framework, aliases);
    const resolved = await walkItems(options.items, source, existing, client);
    const items = resolved.map(({ item }) => item);

    // Files, in item order (dependencies first), each path once.
    const files: { path: string; content: string; action: FileAction }[] = [];
    const notes = [...dirs.notes];
    for (const item of items) {
        for (const file of item.files) {
            if (file.content === undefined) {
                notes.push(
                    `${item.name}: ${file.path} has no content in the registry and was not written.`,
                );
                continue;
            }
            const path = targetPath(file, root, dirs);
            if (files.some((known) => known.path === path)) continue;
            const content = rewriteImports(file.content, aliases);
            const current = await readText(path);
            const action: FileAction =
                current === undefined
                    ? "create"
                    : current === content
                      ? "unchanged"
                      : options.overwrite
                        ? "overwrite"
                        : "keep";
            files.push({ path, content, action });
        }
    }

    // CSS, merged item by item into the Tailwind file.
    let css:
        | {
              path: string;
              content: string;
              action: "create" | "update" | "unchanged";
          }
        | undefined;
    const styled = items.filter(hasCss);
    if (styled.length > 0) {
        const cssFile = join(
            root,
            config.tailwind?.css ?? (await detectCssFile(root, framework)),
        );
        const current = await readText(cssFile);
        const merged = styled.reduce(
            (text, item) => mergeCss(text, item),
            current ?? "",
        );
        css = {
            path: cssFile,
            content: merged,
            action:
                current === undefined
                    ? "create"
                    : merged === current
                      ? "unchanged"
                      : "update",
        };
    }

    // npm packages the project does not list yet.
    const declared = declaredPackages(pkg);
    const dependencies = toInstall(
        items.flatMap((item) => item.dependencies),
        declared,
    );
    const devDependencies = toInstall(
        items.flatMap((item) => item.devDependencies),
        new Set([...declared, ...dependencies.map(packageName)]),
    );
    const packageManager = await detectPackageManager(root, pkg);

    if (!options.dryRun) {
        if (!existing) await writeComponentsJson(root, config);
        for (const file of files) {
            if (file.action !== "create" && file.action !== "overwrite")
                continue;
            await mkdir(dirname(file.path), { recursive: true });
            await writeFile(file.path, file.content, "utf8");
        }
        if (css && css.action !== "unchanged") {
            await mkdir(dirname(css.path), { recursive: true });
            await writeFile(css.path, css.content, "utf8");
        }
        const install = options.install ?? runInstall;
        if (dependencies.length > 0)
            await install(
                packageManager,
                addArguments(packageManager, dependencies, false),
                root,
            );
        if (devDependencies.length > 0)
            await install(
                packageManager,
                addArguments(packageManager, devDependencies, true),
                root,
            );
    }

    const result: Omit<AddResult, "report"> = {
        framework,
        items: items.map((item) => item.name),
        componentsJson: existing ? "existing" : "create",
        files: files.map(({ path, action }) => ({
            path: display(root, path),
            action,
        })),
        css: css
            ? { path: display(root, css.path), action: css.action }
            : undefined,
        packageManager,
        dependencies,
        devDependencies,
        notes,
    };
    const report = formatAdd(result, source.template, options.dryRun ?? false);
    (options.print ?? ((text) => process.stdout.write(`${text}\n`)))(report);
    return { ...result, report };
}

const VERBS: Record<FileAction, string> = {
    create: "create",
    overwrite: "overwrite",
    unchanged: "unchanged",
    keep: "keep (changed locally)",
};

/** The report: plain text for agents and people, in a stable order. */
export function formatAdd(
    result: Omit<AddResult, "report">,
    template: string,
    dryRun: boolean,
): string {
    const lines: string[] = [];
    if (dryRun) lines.push("Dry run: nothing was written or installed.", "");
    lines.push(
        `Fragiola UI for ${result.framework}, from ${template}`,
        `Items (dependencies first): ${result.items.join(", ")}`,
        "",
        result.componentsJson === "create"
            ? `${COMPONENTS_JSON}: create (${result.framework} defaults)`
            : `${COMPONENTS_JSON}: existing`,
        "",
        "Files:",
        ...result.files.map((file) => `- ${VERBS[file.action]}: ${file.path}`),
    );
    if (result.css)
        lines.push("", `CSS: ${result.css.action}: ${result.css.path}`);
    const install = (packages: string[], dev: boolean) =>
        packages.length === 0
            ? "none to install"
            : `${result.packageManager} ${addArguments(result.packageManager, packages, dev).join(" ")}`;
    lines.push(
        "",
        `Dependencies: ${install(result.dependencies, false)}`,
        `Dev dependencies: ${install(result.devDependencies, true)}`,
    );
    const kept = result.files.filter((file) => file.action === "keep");
    if (kept.length > 0)
        lines.push(
            "",
            `Kept ${kept.length} file${kept.length === 1 ? "" : "s"} that differ${kept.length === 1 ? "s" : ""} from the registry: ${kept.map((file) => file.path).join(", ")}. Run again with --overwrite to replace ${kept.length === 1 ? "it" : "them"}.`,
        );
    if (result.notes.length > 0)
        lines.push("", ...result.notes.map((note) => `Note: ${note}`));
    return lines.join("\n");
}

/** `fragiola add <items...>`: installs Fragiola UI items in the project. */
export function addCommand(): Command {
    return new Command("add")
        .description(
            "Add Fragiola UI items (source code) to the project from fragiola.com's registry for its framework (Angular, Vue or React), with their registry dependencies, npm packages and CSS.",
        )
        .argument("<items...>", "item names, e.g. button dialog")
        .addOption(
            new Option(
                "-f, --framework <framework>",
                "the project's framework (default: detected from angular.json and package.json)",
            ),
        )
        .option(
            "-o, --overwrite",
            "replace files that differ from the registry's",
        )
        .option(
            "-d, --dry-run",
            "list what would be written and installed, and change nothing",
        )
        .option("-c, --cwd <dir>", "the project directory", process.cwd())
        .action(
            async (
                items: string[],
                options: {
                    framework?: string;
                    overwrite?: boolean;
                    dryRun?: boolean;
                    cwd: string;
                },
            ) => {
                await addItems({ items, ...options });
            },
        );
}
