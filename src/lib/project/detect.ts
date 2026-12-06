import { readFile, stat } from "node:fs/promises";
import { dirname, join } from "node:path";

export type PackageJson = {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
    packageManager?: string;
};

export async function exists(path: string): Promise<boolean> {
    return stat(path).then(
        () => true,
        () => false,
    );
}

/** The project's `package.json`, or an empty one when it has none. */
export async function readPackageJson(root: string): Promise<PackageJson> {
    try {
        return JSON.parse(
            await readFile(join(root, "package.json"), "utf8"),
        ) as PackageJson;
    } catch {
        return {};
    }
}

/** Every package the project lists, dependencies and devDependencies. */
export function declaredPackages(pkg: PackageJson): Set<string> {
    return new Set([
        ...Object.keys(pkg.dependencies ?? {}),
        ...Object.keys(pkg.devDependencies ?? {}),
    ]);
}

/**
 * The project's framework: Angular from `angular.json` or `@angular/core`, then
 * Vue from `vue`, then React from `react`; `undefined` when none is found.
 */
export async function detectFramework(
    root: string,
    pkg: PackageJson,
): Promise<string | undefined> {
    const packages = declaredPackages(pkg);
    if (
        (await exists(join(root, "angular.json"))) ||
        packages.has("@angular/core")
    )
        return "angular";
    if (packages.has("vue")) return "vue";
    if (packages.has("react")) return "react";
    return undefined;
}

export type PackageManager = "pnpm" | "npm" | "yarn" | "bun";

const LOCKFILES: [string, PackageManager][] = [
    ["pnpm-lock.yaml", "pnpm"],
    ["bun.lock", "bun"],
    ["bun.lockb", "bun"],
    ["yarn.lock", "yarn"],
    ["package-lock.json", "npm"],
];

/**
 * The package manager of the project: the nearest lockfile upward (a monorepo
 * keeps it at its root), then the `packageManager` field, then npm.
 */
export async function detectPackageManager(
    root: string,
    pkg: PackageJson,
): Promise<PackageManager> {
    let dir = root;
    for (;;) {
        for (const [file, manager] of LOCKFILES) {
            if (await exists(join(dir, file))) return manager;
        }
        const parent = dirname(dir);
        if (parent === dir) break;
        dir = parent;
    }
    const named = pkg.packageManager?.split("@")[0];
    if (named === "pnpm" || named === "yarn" || named === "bun") return named;
    return "npm";
}

/** The arguments that add packages with a package manager, as dependencies or dev ones. */
export function addArguments(
    manager: PackageManager,
    packages: string[],
    dev: boolean,
): string[] {
    const verb = manager === "npm" ? "install" : "add";
    const flag = manager === "bun" ? "--dev" : "-D";
    return [verb, ...(dev ? [flag] : []), ...packages];
}

/** `@scope/name@1.2.0` → `@scope/name`: the package a dependency spec names. */
export function packageName(spec: string): string {
    const at = spec.indexOf("@", 1);
    return at === -1 ? spec : spec.slice(0, at);
}
