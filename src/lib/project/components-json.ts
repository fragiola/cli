import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { exists } from "./detect.ts";

/** The `components.json` fields `add` reads: shadcn's and shadcn-vue's shape. */
export type ComponentsJson = {
    $schema?: string;
    tailwind?: { css?: string; [key: string]: unknown };
    aliases?: Aliases;
    registries?: Record<string, string | { url: string }>;
    [key: string]: unknown;
};

export type Aliases = {
    components?: string;
    ui?: string;
    lib?: string;
    utils?: string;
    hooks?: string;
};

export const COMPONENTS_JSON = "components.json";

/** The project's `components.json`, or `undefined` when it has none. */
export async function readComponentsJson(
    root: string,
): Promise<ComponentsJson | undefined> {
    const file = join(root, COMPONENTS_JSON);
    let text: string;
    try {
        text = await readFile(file, "utf8");
    } catch {
        return undefined;
    }
    try {
        const parsed: unknown = JSON.parse(text);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed))
            return parsed as ComponentsJson;
    } catch {
        // said below
    }
    throw new Error(
        `${file} is not valid JSON. Fix it or remove it, then run the command again.`,
    );
}

export async function writeComponentsJson(
    root: string,
    config: ComponentsJson,
): Promise<void> {
    await writeFile(
        join(root, COMPONENTS_JSON),
        `${JSON.stringify(config, null, 4)}\n`,
        "utf8",
    );
}

/** The aliases a framework's project uses by default: `#/` in Angular, `@/` elsewhere. */
export function defaultAliases(framework: string): Required<Aliases> {
    const root = framework === "angular" ? "#" : "@";
    return {
        components: `${root}/components`,
        ui: `${root}/components/ui`,
        lib: `${root}/lib`,
        utils: `${root}/lib/utils`,
        hooks: `${root}/hooks`,
    };
}

/** The project's aliases: its `components.json`'s, completed from the framework's defaults. */
export function projectAliases(
    framework: string,
    config: ComponentsJson | undefined,
): Required<Aliases> {
    const given = config?.aliases ?? {};
    const defaults = defaultAliases(framework);
    const components = given.components ?? defaults.components;
    // An alias not given sits beside `components`, under the same root.
    const root = components.replace(/\/components$/, "");
    const beside = (folder: string, fallback: string) =>
        root === components ? fallback : `${root}/${folder}`;
    const lib = given.lib ?? beside("lib", defaults.lib);
    return {
        components,
        ui: given.ui ?? `${components}/ui`,
        lib,
        utils: given.utils ?? `${lib}/utils`,
        hooks: given.hooks ?? beside("hooks", defaults.hooks),
    };
}

const CSS_CANDIDATES = [
    "src/styles.css",
    "src/style.css",
    "src/index.css",
    "src/app.css",
    "src/assets/main.css",
    "src/assets/index.css",
    "app/globals.css",
    "src/app/globals.css",
    "styles/globals.css",
];

/** The project's Tailwind CSS file: the first one found, else the framework's usual one. */
export async function detectCssFile(
    root: string,
    framework: string,
): Promise<string> {
    for (const candidate of CSS_CANDIDATES) {
        if (await exists(join(root, candidate))) return candidate;
    }
    return framework === "angular" ? "src/styles.css" : "src/index.css";
}

/**
 * A minimal `components.json` for a project without one, in the shape its
 * framework's CLI reads: shadcn's for React, shadcn-vue's for Vue, and the same
 * fields for Angular. `registries` is the entry the framework's command needs.
 */
export function createComponentsJson(
    framework: string,
    css: string,
    registries: Record<string, { url: string }> | undefined,
): ComponentsJson {
    const tailwind = {
        config: "",
        css,
        baseColor: "neutral",
        cssVariables: true,
    };
    const shared = {
        tailwind,
        aliases: defaultAliases(framework),
        ...(registries ? { registries } : {}),
    };
    if (framework === "react")
        return {
            $schema: "https://ui.shadcn.com/schema.json",
            style: "new-york",
            rsc: false,
            tsx: true,
            ...shared,
        };
    if (framework === "vue")
        return {
            $schema: "https://shadcn-vue.com/schema.json",
            style: "new-york",
            typescript: true,
            ...shared,
        };
    return shared;
}
