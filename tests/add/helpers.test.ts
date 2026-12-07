import { execFile } from "node:child_process";
import { cp, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";
import { resolveAliasDirs } from "../../src/lib/project/aliases.ts";
import { defaultAliases } from "../../src/lib/project/components-json.ts";
import {
    addArguments,
    detectPackageManager,
    packageName,
} from "../../src/lib/project/detect.ts";
import { parseJsonc } from "../../src/lib/project/jsonc.ts";
import { mergeCss } from "../../src/lib/write/css.ts";
import { rewriteImports } from "../../src/lib/write/rewrite.ts";
import { targetPath } from "../../src/lib/write/targets.ts";
import { startServer } from "../helpers/server.ts";

describe("rewriteImports", () => {
    const aliases = {
        components: "@app/components",
        ui: "@ui",
        lib: "@app/lib",
        utils: "@app/lib/utils",
        hooks: "@app/hooks",
    };

    it("maps #/ and @/ imports to the project's aliases, the longest folder first", () => {
        const source = [
            'import { Button } from "#/components/ui/button";',
            "import { Clickable } from '@/components/atoms/clickable';",
            'export { cn } from "#/lib/cn";',
            'const later = import("#/hooks/use-x");',
            'import "#/styles/base.css";',
            'import { x } from "@scope/package";',
            'const text = "#/components/not-an-import";',
        ].join("\n");
        expect(rewriteImports(source, aliases)).toBe(
            [
                'import { Button } from "@ui/button";',
                "import { Clickable } from '@app/components/atoms/clickable';",
                'export { cn } from "@app/lib/cn";',
                'const later = import("@app/hooks/use-x");',
                'import "@app/styles/base.css";',
                'import { x } from "@scope/package";',
                'const text = "#/components/not-an-import";',
            ].join("\n"),
        );
    });

    it("leaves the registry's imports alone when the aliases are the same", () => {
        const source = 'import { cn } from "#/lib/cn";\n';
        expect(rewriteImports(source, defaultAliases("angular"))).toBe(source);
    });
});

describe("targetPath", () => {
    const root = "/p";
    const dirs = {
        components: "/p/src/components",
        ui: "/p/src/components/ui",
        lib: "/p/src/lib",
        hooks: "/p/src/hooks",
        src: "/p/src",
        notes: [],
    };
    const at = (file: { path: string; type?: string; target?: string }) =>
        targetPath(file, root, dirs);

    it("places files as shadcn does", () => {
        expect(at({ path: "x/dialog.tsx", target: "@ui/dialog.tsx" })).toBe(
            "/p/src/components/ui/dialog.tsx",
        );
        expect(
            at({
                path: "x/parts.tsx",
                target: "@components/families/layer/parts.tsx",
            }),
        ).toBe("/p/src/components/families/layer/parts.tsx");
        expect(at({ path: "x/global.css", target: "styles/global.css" })).toBe(
            "/p/src/styles/global.css",
        );
        expect(at({ path: "x/a.css", target: "src/a.css" })).toBe(
            "/p/src/a.css",
        );
        expect(
            at({ path: "x/popout.html", target: "~/public/popout.html" }),
        ).toBe("/p/public/popout.html");
        expect(at({ path: "x/use-x.ts", type: "registry:hook" })).toBe(
            "/p/src/hooks/use-x.ts",
        );
        expect(at({ path: "x/cn.ts", type: "registry:lib" })).toBe(
            "/p/src/lib/cn.ts",
        );
    });

    it("refuses a target outside the project", () => {
        expect(() => at({ path: "x", target: "~/../etc/passwd" })).toThrow(
            "outside the project",
        );
    });
});

describe("mergeCss", () => {
    const item = {
        cssVars: { light: { primary: "red" } },
        css: { "@layer base": { body: { color: "var(--primary)" } } },
    };

    it("adds once, updates a variable in place, and keeps everything else", () => {
        const start =
            '@import "tailwindcss";\n\n:root {\n    --primary: blue; /* mine */\n    --other: 1px;\n}\n';
        const once = mergeCss(start, item);
        expect(once).toBe(
            '@import "tailwindcss";\n\n:root {\n    --primary: red; /* mine */\n    --other: 1px;\n}\n\n@layer base {\n    body {\n        color: var(--primary);\n    }\n}\n',
        );
        expect(mergeCss(once, item)).toBe(once);
    });
});

describe("project helpers", () => {
    it("parses tsconfig files with comments and trailing commas", () => {
        expect(
            parseJsonc('/* a */ { "a": "//not a comment", // b\n "b": [1,], }'),
        ).toEqual({
            a: "//not a comment",
            b: [1],
        });
        expect(parseJsonc("{ nope")).toBeUndefined();
    });

    it("finds the nearest lockfile upward, as in a monorepo", async () => {
        const root = await mkdtemp(join(tmpdir(), "fragiola-pm-"));
        try {
            const app = join(root, "apps", "web");
            await mkdir(app, { recursive: true });
            await writeFile(join(root, "bun.lock"), "");
            expect(
                await detectPackageManager(app, {
                    packageManager: "pnpm@11.0.0",
                }),
            ).toBe("bun");
            await writeFile(join(app, "package-lock.json"), "{}");
            expect(await detectPackageManager(app, {})).toBe("npm");
        } finally {
            await rm(root, { recursive: true, force: true });
        }
    });

    it("builds each manager's add command and reads package names from specs", () => {
        expect(addArguments("npm", ["a"], true)).toEqual([
            "install",
            "-D",
            "a",
        ]);
        expect(addArguments("bun", ["a"], true)).toEqual(["add", "--dev", "a"]);
        expect(packageName("@fragiola/primitives-react@0.3.0")).toBe(
            "@fragiola/primitives-react",
        );
        expect(packageName("clsx@2.1.1")).toBe("clsx");
        expect(packageName("clsx")).toBe("clsx");
    });
});

describe("the fragiola add binary", () => {
    it("prints a dry run to stdout", async () => {
        const site = await startServer();
        const dir = await mkdtemp(join(tmpdir(), "fragiola-add-bin-"));
        try {
            await cp(
                fileURLToPath(
                    new URL("../fixtures/projects/angular/", import.meta.url),
                ),
                dir,
                {
                    recursive: true,
                },
            );
            const bin = fileURLToPath(
                new URL("../../dist/cli.mjs", import.meta.url),
            );
            const { stdout } = await promisify(execFile)(
                "node",
                [bin, "add", "cn", "--dry-run", "--cwd", dir],
                { env: { ...process.env, FRAGIOLA_URL: site.url } },
            );
            expect(stdout).toContain(
                "Dry run: nothing was written or installed.",
            );
            expect(stdout).toContain("- create: src/app/lib/cn.ts");
        } finally {
            await rm(dir, { recursive: true, force: true });
            await site.close();
        }
    });
});

describe("resolveAliasDirs", () => {
    const block = {
        path: "x/dashboard-01.ts",
        target: "components/blocks/dashboard-01/dashboard-01.ts",
    };
    const inProject = async (tsconfig: string | undefined) => {
        const root = await mkdtemp(join(tmpdir(), "fragiola-dirs-"));
        await mkdir(join(root, "src"));
        if (tsconfig) await writeFile(join(root, "tsconfig.json"), tsconfig);
        return root;
    };

    it("puts every alias and a plain target under src/ when #/ is not mapped, and suggests ./src/*", async () => {
        const root = await inProject(undefined);
        try {
            const dirs = await resolveAliasDirs(
                root,
                defaultAliases("angular"),
            );
            expect(dirs.components).toBe(join(root, "src/components"));
            expect(dirs.lib).toBe(join(root, "src/lib"));
            expect(targetPath(block, root, dirs)).toBe(
                join(
                    root,
                    "src/components/blocks/dashboard-01/dashboard-01.ts",
                ),
            );
            expect(dirs.notes).toEqual([
                'No tsconfig path maps "#/": add "paths": { "#/*": ["./src/*"] } to compilerOptions in tsconfig.json so the copied imports resolve.',
            ]);
        } finally {
            await rm(root, { recursive: true, force: true });
        }
    });

    it("writes a plain target where #/ maps, beside the components its imports name", async () => {
        const root = await inProject(
            '{ "compilerOptions": { "paths": { "#/*": ["./src/app/*"] } } }',
        );
        try {
            const dirs = await resolveAliasDirs(
                root,
                defaultAliases("angular"),
            );
            expect(dirs.components).toBe(join(root, "src/app/components"));
            // dashboard-01 imports "#/components/blocks/dashboard-01/…".
            expect(targetPath(block, root, dirs)).toBe(
                join(
                    root,
                    "src/app/components/blocks/dashboard-01/dashboard-01.ts",
                ),
            );
            expect(dirs.notes).toEqual([]);
        } finally {
            await rm(root, { recursive: true, force: true });
        }
    });
});
