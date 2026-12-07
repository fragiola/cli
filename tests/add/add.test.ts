import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { type AddOptions, addItems } from "../../src/commands/add.ts";
import { createContentClient } from "../../src/content/fetcher.ts";
import { startServer, type TestServer } from "../helpers/server.ts";

const PROJECTS = fileURLToPath(
    new URL("../fixtures/projects/", import.meta.url),
);

let site: TestServer;
let dirs: string[] = [];

beforeAll(async () => {
    site = await startServer();
});
afterAll(() => site.close());
afterEach(async () => {
    await Promise.all(
        dirs.map((dir) => rm(dir, { recursive: true, force: true })),
    );
    dirs = [];
});

/** A scratch copy of a fixture project (`angular`, `vue`, `vite-react`). */
async function project(name: string): Promise<string> {
    const dir = await mkdtemp(join(tmpdir(), `fragiola-add-${name}-`));
    dirs.push(dir);
    await cp(join(PROJECTS, name), dir, { recursive: true });
    return dir;
}

type Call = { manager: string; args: string[]; cwd: string };

async function add(
    cwd: string,
    items: string[],
    extra: Partial<AddOptions> = {},
) {
    const calls: Call[] = [];
    const printed: string[] = [];
    const result = await addItems({
        items,
        cwd,
        client: createContentClient({ baseUrl: site.url }),
        install: async (manager, args, at) => {
            calls.push({ manager, args, cwd: at });
        },
        print: (report) => printed.push(report),
        ...extra,
    });
    return { result, calls, printed };
}

const read = (dir: string, path: string) => readFile(join(dir, path), "utf8");

describe("fragiola add in an Angular project", () => {
    it("writes the item and its registry dependencies, installs their packages and keeps the alias", async () => {
        const dir = await project("angular");
        const { result, calls, printed } = await add(dir, ["button"]);

        expect(result.framework).toBe("angular");
        expect(result.items).toEqual(["cn", "clickable", "button"]);
        expect(result.files).toEqual([
            { path: "src/app/lib/cn.ts", action: "create" },
            { path: "src/app/components/atoms/clickable.ts", action: "create" },
            { path: "src/app/components/ui/button.ts", action: "create" },
        ]);
        expect(await read(dir, "src/app/components/ui/button.ts")).toContain(
            'import { Clickable } from "#/components/atoms/clickable";',
        );
        // clsx is already a dependency; pnpm from the lockfile
        expect(calls).toEqual([
            {
                manager: "pnpm",
                args: ["add", "@fragiola/primitives-angular@0.3.0"],
                cwd: dir,
            },
            {
                manager: "pnpm",
                args: ["add", "-D", "tw-animate-css"],
                cwd: dir,
            },
        ]);
        // components.json with Angular's defaults, and no registries entry (the command resolves it)
        const config = JSON.parse(await read(dir, "components.json"));
        expect(config.aliases.components).toBe("#/components");
        expect(config.tailwind.css).toBe("src/styles.css");
        expect(config.registries).toBeUndefined();
        // the CSS the way shadcn adds it
        const css = await read(dir, "src/styles.css");
        expect(css).toContain(
            '@import "tailwindcss";\n@plugin "tw-animate-css";',
        );
        expect(css).toContain(
            "@theme inline {\n    --radius-button: 0.5rem;\n}",
        );
        expect(css).toContain(":root {\n    --button: oklch(0.55 0.2 260);\n}");
        expect(css).toContain(
            ".dark {\n    --button: oklch(0.75 0.15 260);\n}",
        );
        expect(css).toContain(
            "@layer components {\n    .fr-button {\n        cursor: pointer;\n    }\n}",
        );
        expect(printed[0]).toContain(
            `Fragiola UI for angular, from ${site.url}/r/angular/{name}.json`,
        );
        expect(site.requests).toContain("/r/angular/button.json");
    });

    it("changes nothing the second time, and keeps a changed file unless --overwrite", async () => {
        const dir = await project("angular");
        await add(dir, ["button"]);
        const css = await read(dir, "src/styles.css");
        const config = await read(dir, "components.json");

        // the packages are in package.json now
        const pkg = JSON.parse(await read(dir, "package.json"));
        pkg.dependencies["@fragiola/primitives-angular"] = "0.3.0";
        pkg.devDependencies = { "tw-animate-css": "1.0.0" };
        await writeFile(join(dir, "package.json"), JSON.stringify(pkg));

        const again = await add(dir, ["button"]);
        expect(again.result.files.map((file) => file.action)).toEqual([
            "unchanged",
            "unchanged",
            "unchanged",
        ]);
        expect(again.result.css?.action).toBe("unchanged");
        expect(again.result.componentsJson).toBe("existing");
        expect(again.calls).toEqual([]);
        expect(await read(dir, "src/styles.css")).toBe(css);
        expect(await read(dir, "components.json")).toBe(config);

        await writeFile(
            join(dir, "src/app/components/ui/button.ts"),
            "// mine\n",
        );
        const kept = await add(dir, ["button"]);
        expect(kept.result.files[2]).toEqual({
            path: "src/app/components/ui/button.ts",
            action: "keep",
        });
        expect(kept.printed[0]).toContain(
            "Kept 1 file that differs from the registry: src/app/components/ui/button.ts. Run again with --overwrite to replace it.",
        );
        expect(await read(dir, "src/app/components/ui/button.ts")).toBe(
            "// mine\n",
        );

        const replaced = await add(dir, ["button"], { overwrite: true });
        expect(replaced.result.files[2]?.action).toBe("overwrite");
        expect(await read(dir, "src/app/components/ui/button.ts")).toContain(
            "export class Button",
        );
    });

    it("--dry-run writes nothing and lists files and packages in a stable order", async () => {
        const dir = await project("angular");
        const { result, calls, printed } = await add(dir, ["button", "cn"], {
            dryRun: true,
        });
        expect(calls).toEqual([]);
        await expect(read(dir, "components.json")).rejects.toThrow();
        await expect(read(dir, "src/app/lib/cn.ts")).rejects.toThrow();
        expect(await read(dir, "src/styles.css")).toBe(
            '@import "tailwindcss";\n',
        );
        expect(result.items).toEqual(["cn", "clickable", "button"]);
        expect(printed[0]).toBe(
            [
                "Dry run: nothing was written or installed.",
                "",
                `Fragiola UI for angular, from ${site.url}/r/angular/{name}.json`,
                "Items (dependencies first): cn, clickable, button",
                "",
                "components.json: create (angular defaults)",
                "",
                "Files:",
                "- create: src/app/lib/cn.ts",
                "- create: src/app/components/atoms/clickable.ts",
                "- create: src/app/components/ui/button.ts",
                "",
                "CSS: update: src/styles.css",
                "",
                "Dependencies: pnpm add @fragiola/primitives-angular@0.3.0",
                "Dev dependencies: pnpm add -D tw-animate-css",
            ].join("\n"),
        );
    });

    it("follows the aliases components.json and the tsconfig paths give", async () => {
        const dir = await project("angular");
        await writeFile(
            join(dir, "tsconfig.json"),
            '{ "compilerOptions": { "baseUrl": "./", "paths": { "@app/*": ["src/app/*"], "@shared/*": ["libs/shared/*"] } } }',
        );
        await writeFile(
            join(dir, "components.json"),
            JSON.stringify({
                tailwind: { css: "src/styles.css" },
                aliases: {
                    components: "@app/components",
                    ui: "@shared/ui",
                    lib: "@shared/lib",
                },
            }),
        );
        const { result } = await add(dir, ["button"]);
        expect(result.files.map((file) => file.path)).toEqual([
            "libs/shared/lib/cn.ts",
            "src/app/components/atoms/clickable.ts",
            "libs/shared/ui/button.ts",
        ]);
        const button = await read(dir, "libs/shared/ui/button.ts");
        expect(button).toContain('from "@app/components/atoms/clickable"');
        expect(button).toContain('from "@shared/lib/cn"');
        expect(result.notes).toEqual([]);
    });

    it("says which tsconfig path to add when the alias is not mapped", async () => {
        const dir = await project("angular");
        await writeFile(
            join(dir, "tsconfig.json"),
            '{ "compilerOptions": {} }',
        );
        const { result, printed } = await add(dir, ["cn"]);
        // The same root Fragiola UI's installation docs map, and the one a
        // plain target (components/blocks/…) is written under.
        expect(result.files).toEqual([
            { path: "src/lib/cn.ts", action: "create" },
        ]);
        expect(printed[0]).toContain(
            'Note: No tsconfig path maps "#/": add "paths": { "#/*": ["./src/*"] } to compilerOptions in tsconfig.json',
        );
    });
});

describe("fragiola add in Vue and React projects", () => {
    it("detects Vue and reads the registry components.json configures (on the site read)", async () => {
        const dir = await project("vue");
        const { result, calls } = await add(dir, ["@fragiola/button"]);
        expect(result.framework).toBe("vue");
        expect(result.files).toEqual([
            { path: "src/lib/cn.ts", action: "create" },
            { path: "src/components/atoms/clickable.vue", action: "create" },
            { path: "src/components/ui/button.vue", action: "create" },
        ]);
        expect(await read(dir, "src/components/ui/button.vue")).toContain(
            'import Clickable from "@/components/atoms/clickable.vue";',
        );
        expect(calls).toEqual([
            {
                manager: "npm",
                args: ["install", "clsx@2.1.1", "reka-ui"],
                cwd: dir,
            },
        ]);
        expect(result.css).toBeUndefined();
    });

    it("detects React (Vite), maps the alias through tsconfig.app.json and uses packageManager", async () => {
        const dir = await project("vite-react");
        const { result, calls } = await add(dir, ["button"]);
        expect(result.framework).toBe("react");
        expect(result.files).toEqual([
            { path: "src/components/atoms/clickable.tsx", action: "create" },
            { path: "src/lib/cn.ts", action: "create" },
            { path: "src/components/ui/button.tsx", action: "create" },
        ]);
        const button = await read(dir, "src/components/ui/button.tsx");
        expect(button).toContain(
            'import { Clickable } from "~/components/atoms/clickable";',
        );
        expect(button).toContain('import { cn } from "~/lib/cn";');
        expect(calls).toEqual([
            {
                manager: "yarn",
                args: ["add", "clsx@2.1.1", "tailwind-merge"],
                cwd: dir,
            },
        ]);
    });

    it("takes --framework over detection, and writes React's components.json with its registry", async () => {
        const dir = await project("vue");
        await rm(join(dir, "components.json"));
        const { result } = await add(dir, ["cn"], { framework: "react" });
        expect(result.framework).toBe("react");
        expect(result.files).toEqual([
            { path: "src/lib/cn.ts", action: "create" },
        ]);
        const config = JSON.parse(await read(dir, "components.json"));
        expect(config.$schema).toBe("https://ui.shadcn.com/schema.json");
        expect(config.aliases.ui).toBe("@/components/ui");
        expect(config.registries).toEqual({
            "@fragiola": { url: "https://fragiola.com/r/{name}.json" },
        });
    });

    it("fails clearly: no framework, a framework without a registry, an unknown item", async () => {
        const dir = await project("vue");
        await writeFile(join(dir, "package.json"), "{}");
        await expect(add(dir, ["button"])).rejects.toThrow(
            "Could not tell the project's framework (no angular.json, and package.json lists none of @angular/core, vue or react). Pass it with --framework: react, vue, angular.",
        );
        await expect(
            add(dir, ["button"], { framework: "svelte" }),
        ).rejects.toThrow(
            "Fragiola UI is not published for svelte. Its frameworks: react, vue, angular.",
        );
        await expect(add(dir, ["nope"], { framework: "vue" })).rejects.toThrow(
            `No item "nope" in Fragiola UI's vue registry (${site.url}/r/vue/nope.json).`,
        );
    });
});
