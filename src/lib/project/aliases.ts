import { readFile } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import type { Aliases } from "./components-json.ts";
import { exists } from "./detect.ts";
import { parseJsonc } from "./jsonc.ts";

/** One `compilerOptions.paths` entry, its targets made absolute. */
type PathMapping = { pattern: string; targets: string[] };

const TSCONFIGS = ["tsconfig.json", "tsconfig.app.json"];

/**
 * The project's TypeScript path mappings: `tsconfig.json`'s, then
 * `tsconfig.app.json`'s (Vite keeps them there, Angular CLI in the first).
 * Comments and trailing commas are allowed, as TypeScript allows them.
 */
export async function readPathMappings(root: string): Promise<PathMapping[]> {
    const mappings: PathMapping[] = [];
    for (const name of TSCONFIGS) {
        const file = join(root, name);
        let text: string;
        try {
            text = await readFile(file, "utf8");
        } catch {
            continue;
        }
        const config = parseJsonc(text) as {
            compilerOptions?: {
                baseUrl?: string;
                paths?: Record<string, string[]>;
            };
        };
        const options = config?.compilerOptions;
        if (!options?.paths) continue;
        const base = resolve(dirname(file), options.baseUrl ?? ".");
        for (const [pattern, targets] of Object.entries(options.paths)) {
            if (mappings.some((known) => known.pattern === pattern)) continue;
            mappings.push({
                pattern,
                targets: targets.map((target) => resolve(base, target)),
            });
        }
    }
    return mappings;
}

/** The directory an alias maps to through the path mappings, or `undefined`. */
function mapped(alias: string, mappings: PathMapping[]): string | undefined {
    let best: { length: number; dir: string } | undefined;
    for (const { pattern, targets } of mappings) {
        const [target] = targets;
        if (target === undefined) continue;
        if (pattern.endsWith("*")) {
            const prefix = pattern.slice(0, -1);
            const exact = prefix.replace(/\/$/, "");
            const rest =
                alias === exact
                    ? ""
                    : alias.startsWith(prefix)
                      ? alias.slice(prefix.length)
                      : undefined;
            if (rest === undefined || (best && best.length >= prefix.length))
                continue;
            best = {
                length: prefix.length,
                dir: target.includes("*")
                    ? resolve(target.replace("*", rest))
                    : join(target, rest),
            };
        } else if (pattern === alias) {
            return target;
        }
    }
    return best?.dir;
}

export type AliasDirs = {
    components: string;
    ui: string;
    lib: string;
    hooks: string;
    /** Where a plain target goes: the folder the aliases' common root maps to, else `src/` when the project has one, else the root. */
    src: string;
    /** Aliases no path mapping knows, with the folder used and the mapping to add. */
    notes: string[];
};

/** `#/components` → `#`: the sigil-rooted prefix of an alias, when it has one. */
function aliasRoot(alias: string): string | undefined {
    return /^([#@~])\//.exec(alias)?.[1];
}

/**
 * The folder each alias writes to. A path mapping of the project's tsconfig
 * decides (`"#/*": ["./src/*"]`); an alias none maps falls back to the
 * project's source root (`src/` when it has one, else the project root, in
 * every framework) and is reported, so the project can add the mapping its
 * imports need. A plain target (`components/blocks/…`) goes where the
 * aliases' common root (`#/`, `@/`) points, so the imports the registry's
 * files make through that root (`#/components/blocks/…`) find it.
 */
export async function resolveAliasDirs(
    root: string,
    aliases: Required<Aliases>,
): Promise<AliasDirs> {
    const mappings = await readPathMappings(root);
    const hasSrc = await exists(join(root, "src"));
    const sourceRoot = hasSrc ? join(root, "src") : root;
    const missing = new Set<string>();
    const dirOf = (alias: string): string => {
        const found = mapped(alias, mappings);
        if (found) return found;
        const sigil = aliasRoot(alias);
        if (sigil) {
            missing.add(sigil);
            return join(sourceRoot, alias.slice(sigil.length + 1));
        }
        return resolve(root, alias);
    };
    const dirs = {
        components: dirOf(aliases.components),
        ui: dirOf(aliases.ui),
        lib: dirOf(aliases.lib),
        hooks: dirOf(aliases.hooks),
    };
    const common = aliases.components.replace(/\/components$/, "");
    const plain =
        common === aliases.components
            ? sourceRoot
            : (mapped(common, mappings) ?? sourceRoot);
    const target = `./${relative(root, sourceRoot) || "."}/*`.replace(
        "/./",
        "/",
    );
    const notes = [...missing].map(
        (sigil) =>
            `No tsconfig path maps "${sigil}/": add "paths": { "${sigil}/*": ["${target}"] } to compilerOptions in tsconfig.json so the copied imports resolve.`,
    );
    return { ...dirs, src: plain, notes };
}
