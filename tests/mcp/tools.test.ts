import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { agentIndexSchema } from "../../src/content/schema.ts";
import { instructions, toolNames } from "../../src/mcp/index.ts";
import { type Connected, connect } from "../helpers/mcp.ts";
import { startServer, type TestServer } from "../helpers/server.ts";

let site: TestServer;
let mcp: Connected;

beforeAll(async () => {
    site = await startServer();
    mcp = await connect(site.url);
});

afterAll(async () => {
    await mcp.close();
    await site.close();
});

describe("the server", () => {
    it("registers the eight tools, each with a description and an object input schema", async () => {
        const { tools } = await mcp.client.listTools();
        expect(tools.map((tool) => tool.name)).toEqual([...toolNames]);
        for (const tool of tools) {
            expect(tool.description?.length).toBeGreaterThan(40);
            expect(tool.inputSchema.type).toBe("object");
        }
    });

    it("sends instructions that name both kinds and how each is consumed", () => {
        const sent = mcp.client.getInstructions();
        expect(sent).toBe(instructions);
        expect(sent).toContain("SOURCE CODE");
        expect(sent).toContain("NPM PACKAGES");
        expect(sent).toContain("npx shadcn@latest add @fragiola/<name>");
        expect(sent).toContain("@fragiola/<x>-react");
        expect(sent).toContain(
            "two bases with the same catalog: Fragiola Primitives (the default) and Base UI",
        );
        expect(sent).not.toContain("built on Base UI");
    });
});

describe("get_fragiola_overview", () => {
    it("returns the instructions, the overview and the projects", async () => {
        const { text, isError } = await mcp.call("get_fragiola_overview");
        expect(isError).toBe(false);
        expect(text).toContain("# Fragiola for agents");
        expect(text).toContain(
            "Fragiola is an ecosystem of components and libraries",
        );
        expect(text).toContain(
            "## Fragiola UI (`ui`): Fragiola UI: source code",
        );
        expect(text).toContain(
            "## Dockable (`dockable`): library: npm packages",
        );
    });
});

describe("list_projects", () => {
    it("lists every project with how to install it", async () => {
        const { text } = await mcp.call("list_projects");
        expect(text).toContain("Fragiola has 4 projects.");
        expect(text).toContain(
            [
                "- Install (one line, for the project's framework; the adapter brings the core):",
                "  - react: `npm install @fragiola/dockable-react`",
                "  - vue: `npm install @fragiola/dockable-vue`",
                "  - angular: `npm install @fragiola/dockable-angular`",
                "  - no framework (the core alone): `npm install @fragiola/dockable`",
            ].join("\n"),
        );
        expect(text).toContain(
            "API pages: none; the concepts and guides document it",
        );
    });

    it("filters by kind", async () => {
        const { text } = await mcp.call("list_projects", { kind: "registry" });
        expect(text).toContain("Fragiola has 1 projects.");
        expect(text).not.toContain("Dockable (`dockable`)");
    });
});

describe("list_components", () => {
    it("lists both kinds, tagged", async () => {
        const { text } = await mcp.call("list_components");
        expect(text).toContain("Found 14 Fragiola components.");
        expect(text).toContain("[ui · source code]");
        expect(text).toContain(
            "[library · @fragiola/grid-layout, @fragiola/grid-layout-react]",
        );
    });

    it("filters and paginates", async () => {
        expect(
            (await mcp.call("list_components", { group: "atom" })).text,
        ).toContain("- clickable (atom)");
        const page = await mcp.call("list_components", {
            kind: "registry",
            limit: 2,
            offset: 2,
        });
        expect(page.text).toContain("Showing 3–4 of 6.");
        expect(page.text).toContain("Use offset: 4");
        expect(
            (
                await mcp.call("list_components", {
                    kind: "library",
                    group: "theme",
                })
            ).text,
        ).toBe("No components match these filters.");
    });

    it("reports an unknown project", async () => {
        const { text, isError } = await mcp.call("list_components", {
            project: "scheduler",
        });
        expect(isError).toBe(true);
        expect(text).toContain("Error (NOT_FOUND)");
        expect(text).toContain("ui, dockable, grid-layout");
    });

    it("rejects invalid input", async () => {
        const { isError } = await mcp.call("list_components", {
            kind: "plugin",
        });
        expect(isError).toBe(true);
    });
});

describe("search_fragiola", () => {
    it("finds components and pages", async () => {
        const { text } = await mcp.call("search_fragiola", { query: "select" });
        expect(text).toContain("- select (component)");
        expect(text).toContain('get_component { names: ["select"] }');
        expect(text).toContain("Fragiola UI › Fields › Select");
    });

    it("says when nothing matches", async () => {
        const { text, isError } = await mcp.call("search_fragiola", {
            query: "zzzzqqq",
        });
        expect(isError).toBe(false);
        expect(text).toContain(
            "No Fragiola components, docs pages, projects or examples match",
        );
    });
});

describe("get_component", () => {
    it("describes a Fragiola UI component as source code, with its docs", async () => {
        const { text } = await mcp.call("get_component", {
            names: ["@fragiola/select"],
        });
        expect(text).toContain(
            "## Select (Fragiola UI `select`) [ui · source code]",
        );
        expect(text).toContain("not an npm package");
        expect(text).toContain(
            "- Registry dependencies (added with it): @fragiola/clickable, @fragiola/popup",
        );
        expect(text).toContain("### Documentation");
        expect(text).toContain("Call again with include_code: true");
        expect(text).not.toContain("export function Select");
    });

    it("includes the source with include_code", async () => {
        const { text } = await mcp.call("get_component", {
            names: ["select"],
            include_code: true,
        });
        expect(text).toContain("```tsx\nexport function Select()");
    });

    it("describes a library as npm packages, and shows both kinds for a shared name", async () => {
        const { text } = await mcp.call("get_component", {
            names: ["dockable"],
        });
        expect(text).toContain('"dockable" names 2 things, in both kinds.');
        expect(text).toContain(
            "## Dockable (`dockable`) [library · @fragiola/dockable, @fragiola/dockable-react, @fragiola/dockable-vue, @fragiola/dockable-angular]",
        );
        expect(text).toContain(
            "## Dockable (Fragiola UI `dockable`) [ui · source code]",
        );
    });

    it("returns a library's API page by <library>/<page>", async () => {
        const { text } = await mcp.call("get_component", {
            names: ["dockable/tab"],
        });
        expect(text).toContain(
            "Source: https://fragiola.com/dockable/docs/api/tab/",
        );
        expect(text).toContain("# Tab");
    });

    it("lists the names it cannot find", async () => {
        const { text, isError } = await mcp.call("get_component", {
            names: ["select", "spaceship"],
        });
        expect(isError).toBe(false);
        expect(text).toContain(
            'No Fragiola component, library or package is named "spaceship"',
        );
    });
});

describe("get_component isolation", () => {
    it("keeps the other names' results when one of them fails", async () => {
        const partial = await startServer((request, response) => {
            if (request.url !== "/r/clickable.json") return false;
            response.writeHead(500, "Internal Server Error").end();
            return true;
        });
        const client = await connect(partial.url);
        try {
            const { text, isError } = await client.call("get_component", {
                names: ["clickable", "select"],
            });
            expect(isError).toBe(false);
            expect(text).toContain("clickable: Error (HTTP)");
            expect(text).toContain("## Select (Fragiola UI `select`)");
        } finally {
            await client.close();
            await partial.close();
        }
    });
});

describe("get_docs", () => {
    it("lists a project's pages by section", async () => {
        const { text } = await mcp.call("get_docs", { project: "dockable" });
        expect(text).toContain("## Concepts");
        expect(text).toContain("- concepts/model: The model");
    });

    it("returns one page as Markdown", async () => {
        const { text } = await mcp.call("get_docs", {
            project: "ui",
            path: "select",
        });
        expect(text).toContain(
            "Source: https://fragiola.com/ui/docs/fields/select/ (Fragiola UI › Fields)",
        );
        expect(text).toContain("# Select");
    });

    it("asks for the full path when the last segment is ambiguous", async () => {
        const { text, isError } = await mcp.call("get_docs", {
            project: "dockable",
            path: "model",
        });
        expect(isError).toBe(true);
        expect(text).toContain("Error (AMBIGUOUS)");
    });

    it("reports a missing page", async () => {
        const { text, isError } = await mcp.call("get_docs", {
            project: "ui",
            path: "nope",
        });
        expect(isError).toBe(true);
        expect(text).toContain("get_docs with project");
    });
});

describe("get_api", () => {
    it("lists and reads a library's API pages", async () => {
        expect(
            (await mcp.call("get_api", { project: "dockable" })).text,
        ).toContain("Dockable API reference (4 pages).");
        const { text } = await mcp.call("get_api", {
            project: "@fragiola/dockable",
            name: "model",
        });
        expect(text).toContain("[library · @fragiola/dockable]");
        expect(text).toContain("# Model");
    });

    it("points a library without API pages to its concepts", async () => {
        const { text } = await mcp.call("get_api", { project: "grid-layout" });
        expect(text).toContain("has no API reference pages yet");
        expect(text).toContain("concepts/model-api");
    });
});

describe("get_install_command", () => {
    it("names the other kind of a shared name", async () => {
        const { text } = await mcp.call("get_install_command", {
            items: ["dockable"],
        });
        expect(text).toContain("npm install @fragiola/dockable-vue");
        expect(text).toContain("npx shadcn@latest add @fragiola/dockable");
    });

    it("gives only the adapter asked for, or the framework's", async () => {
        const byName = await mcp.call("get_install_command", {
            items: ["@fragiola/dockable-vue"],
        });
        expect(byName.text).toContain("npm install @fragiola/dockable-vue");
        expect(byName.text).not.toContain("dockable-react");
        const byFramework = await mcp.call("get_install_command", {
            items: ["dockable", "grid-layout"],
            framework: "angular",
        });
        expect(byFramework.text).toContain(
            "npm install @fragiola/dockable-angular",
        );
        expect(byFramework.text).not.toContain("dockable-react");
        expect(byFramework.text).toContain(
            "Grid Layout has no angular adapter. Its frameworks: react.",
        );
    });

    it("separates UI components from libraries", async () => {
        const { text } = await mcp.call("get_install_command", {
            items: ["select", "grid-layout"],
        });
        expect(text).toContain("npx shadcn@latest add @fragiola/select");
        expect(text).toContain("npm install @fragiola/grid-layout-react");
        expect(text).not.toContain(
            "@fragiola/grid-layout @fragiola/grid-layout-react",
        );
    });

    it("installs a library once when two items name it", async () => {
        const { text } = await mcp.call("get_install_command", {
            items: ["dockable", "@fragiola/dockable-react", "dockable"],
        });
        for (const line of [
            "npm install @fragiola/dockable-react",
            "npm install @fragiola/dockable-vue",
            "npm install @fragiola/dockable-angular",
        ]) {
            expect(text.split("\n").filter((row) => row === line)).toEqual([
                line,
            ]);
        }
    });

    it("parses the index once, however many items a call resolves", async () => {
        const parse = vi.spyOn(agentIndexSchema, "safeParse");
        const fresh = await connect(site.url);
        try {
            await fresh.call("get_install_command", {
                items: ["dockable", "@fragiola/dockable-react", "select"],
            });
            await fresh.call("list_projects");
            expect(parse).toHaveBeenCalledTimes(1);
        } finally {
            parse.mockRestore();
            await fresh.close();
        }
    });

    it("rejects an empty list", async () => {
        expect(
            (await mcp.call("get_install_command", { items: [] })).isError,
        ).toBe(true);
    });
});

describe("when the site is down", () => {
    it("returns an error with a suggestion instead of failing", async () => {
        const down = await startServer((_request, response) => {
            response.writeHead(503, "Service Unavailable").end();
            return true;
        });
        const offline = await connect(down.url);
        try {
            const { text, isError } = await offline.call("list_projects");
            expect(isError).toBe(true);
            expect(text).toContain("Error (HTTP)");
            expect(text).toContain("Suggestion:");
        } finally {
            await offline.close();
            await down.close();
        }
    });

    it("asks to upgrade on a newer index version", async () => {
        const newer = await startServer((request, response) => {
            if (request.url !== "/agents/index.json") return false;
            response.writeHead(200).end(JSON.stringify({ version: 2 }));
            return true;
        });
        const client = await connect(newer.url);
        try {
            const { text, isError } = await client.call(
                "get_fragiola_overview",
            );
            expect(isError).toBe(true);
            expect(text).toContain("UNSUPPORTED_VERSION");
            expect(text).toContain("fragiola@latest");
        } finally {
            await client.close();
            await newer.close();
        }
    });
});

// Agent review 2026-12-06 (fragiola/cli#20): each scenario of the review, against the fixtures.

describe("one framework (get_docs, get_api)", () => {
    it("reads a page for one framework from the index's per-framework copy", async () => {
        const all = await mcp.call("get_docs", {
            project: "dockable",
            path: "guides/persistence",
        });
        expect(all.text).toContain("**For react:**");
        expect(all.text).toContain("**For vue:**");

        const angular = await mcp.call("get_docs", {
            project: "dockable",
            path: "guides/persistence",
            framework: "angular",
        });
        expect(angular.isError).toBe(false);
        expect(angular.text).toContain("@fragiola/dockable-angular");
        expect(angular.text).not.toMatch(/\*\*For \w+:\*\*/);
        expect(angular.text).not.toMatch(/@fragiola\/dockable-(react|vue)/);
        expect(angular.text).toContain("## Restoring");
        expect(angular.text).toContain(", for angular)");

        // the adapter package as the project says the framework too
        const byPackage = await mcp.call("get_docs", {
            project: "@fragiola/dockable-vue",
            path: "guides/persistence",
        });
        expect(byPackage.text).toContain("@fragiola/dockable-vue");
        expect(byPackage.text).not.toContain("**For ");
    });

    it("returns the whole page when the index has no copy for the framework", async () => {
        const plain = await mcp.call("get_docs", {
            project: "dockable",
            path: "concepts/model",
        });
        const vue = await mcp.call("get_docs", {
            project: "dockable",
            path: "concepts/model",
            framework: "vue",
        });
        expect(vue.isError).toBe(false);
        // the same page; only the header's tag says the framework's package
        const body = (text: string) => text.split("\n").slice(1).join("\n");
        expect(body(vue.text)).toBe(body(plain.text));
        expect(vue.text.split("\n")[0]).toContain(
            "[library · @fragiola/dockable-vue]",
        );
    });

    it("says a library has no adapter for a framework, with no page", async () => {
        for (const [tool, args] of [
            ["get_docs", { path: "guides/persistence" }],
            ["get_docs", {}],
            ["get_api", { name: "tab" }],
        ] as const) {
            const { text, isError } = await mcp.call(tool, {
                project: "dockable",
                framework: "svelte",
                ...args,
            });
            expect(isError).toBe(false);
            expect(text).toContain("Dockable has no svelte adapter");
            expect(text).toContain("angular, react, vue");
            expect(text).not.toContain("```");
        }
    });

    it("points an API page of another adapter to the framework's own reference", async () => {
        const { text } = await mcp.call("get_api", {
            project: "@fragiola/dockable-angular",
            name: "tab",
        });
        expect(text).toContain("# Tab");
        expect(text).toContain(
            'get_api { project: "dockable", name: "api/angular" }',
        );
        // not on the framework's own page, nor without a framework
        const own = await mcp.call("get_api", {
            project: "dockable",
            name: "api/angular",
            framework: "angular",
        });
        expect(own.text).not.toContain("is the reference of");
        const plain = await mcp.call("get_api", {
            project: "dockable",
            name: "tab",
        });
        expect(plain.text).not.toContain("is the reference of");
    });

    it("lists one framework's API: its adapter and the shared pages", async () => {
        const { text } = await mcp.call("get_api", {
            project: "dockable",
            framework: "angular",
        });
        expect(text).toContain("API reference for angular (2 of 4 pages)");
        expect(text).toContain("- api/angular:");
        expect(text).toContain("- api/model:");
        expect(text).not.toContain("- api/tab:");
        expect(text).toContain(
            "Not listed, other frameworks: API: primitives (@fragiola/dockable-react) (2)",
        );
        // a page named after the framework stays, whatever its section says
        const vue = await mcp.call("get_api", {
            project: "tree",
            framework: "vue",
        });
        expect(vue.text).toContain("- api/vue:");
        expect(vue.text).toContain("- api/item:");
        const react = await mcp.call("get_api", {
            project: "tree",
            framework: "react",
        });
        expect(react.text).not.toContain("- api/vue:");
    });

    it("tags an adapter page with its adapters, never the core alone", async () => {
        const shared = await mcp.call("get_api", {
            project: "tree",
            name: "item",
        });
        expect(shared.text).toContain(
            "[library · @fragiola/tree-react, @fragiola/tree-vue]",
        );
        const vue = await mcp.call("get_api", {
            project: "tree",
            name: "item",
            framework: "vue",
        });
        expect(vue.text).toContain("[library · @fragiola/tree-vue]");
        // a section that names no package
        const unnamed = await mcp.call("get_api", {
            project: "tree",
            name: "toggle",
        });
        expect(unnamed.text).not.toContain("[library · @fragiola/tree]");
        const core = await mcp.call("get_api", {
            project: "dockable",
            name: "model",
        });
        expect(core.text).toContain("[library · @fragiola/dockable]");
    });
});

describe("parts (heading, section)", () => {
    it("returns one heading's part of a page, by text or by anchor", async () => {
        for (const heading of [
            "Common props",
            "common-props",
            "#common-props",
        ]) {
            const { text, isError } = await mcp.call("get_api", {
                project: "dockable",
                name: "root",
                heading,
            });
            expect(isError).toBe(false);
            expect(text).toContain("### Common props");
            expect(text).toContain("`className`");
            expect(text).not.toContain("## State");
            expect(text).not.toContain("`model`");
        }
        // a heading holds its sub-headings
        const props = await mcp.call("get_docs", {
            project: "dockable",
            path: "api/root",
            heading: "props",
        });
        expect(props.text).toContain("`model`");
        expect(props.text).toContain("### Common props");
        expect(props.text).not.toContain("## State");
    });

    it("lists the headings when there is no such heading (never one from a code block)", async () => {
        const { text, isError } = await mcp.call("get_api", {
            project: "dockable",
            name: "root",
            heading: "Not a heading",
        });
        expect(isError).toBe(true);
        expect(text).toContain("Usage; Props; Common props; State");
    });

    it("lists one section of a project's pages", async () => {
        const { text } = await mcp.call("get_docs", {
            project: "dockable",
            section: "getting started",
        });
        expect(text).toContain("- getting-started/introduction:");
        expect(text).not.toContain("- api/tab:");
        expect(text).toContain("Other sections:");
        const missing = await mcp.call("get_docs", {
            project: "dockable",
            section: "recipes",
        });
        expect(missing.isError).toBe(true);
        expect(missing.text).toContain("Its sections: Getting started;");
    });
});

describe("search by terms, projects and examples", () => {
    it("finds a project and its pages from several words", async () => {
        const { text } = await mcp.call("search_fragiola", {
            query: "tree view file explorer with async loading",
        });
        expect(text).toContain("- Tree (`tree`)");
        expect(text).toContain('path: "guides/async-loading"');
    });

    it("finds an example, with its URL", async () => {
        const { text } = await mcp.call("search_fragiola", {
            query: "async loading example",
            project: "tree",
        });
        expect(text).toContain("Tree › Example › Async loading");
        expect(text).toContain("/tree/examples/async-loading/");
        expect(text).not.toContain("Dockable");
    });

    it("keeps one project's results", async () => {
        const all = await mcp.call("search_fragiola", { query: "model" });
        expect(all.text).toContain("Grid Layout ›");
        const one = await mcp.call("search_fragiola", {
            query: "model",
            project: "dockable",
        });
        expect(one.text).toContain("Dockable ›");
        expect(one.text).not.toContain("Grid Layout ›");
        expect(one.text).toContain("in Dockable");
    });

    it("keeps the first result of a one-word query", async () => {
        const { text } = await mcp.call("search_fragiola", { query: "select" });
        expect(text.split("\n")[2]).toMatch(/^- select \(component\)/);
    });
});

describe("one kind for a shared name", () => {
    it("get_component shows one kind and names the other", async () => {
        const both = await mcp.call("get_component", { names: ["dockable"] });
        expect(both.text).toContain("[ui · source code]");
        expect(both.text).toContain("[library · ");

        const library = await mcp.call("get_component", {
            names: ["dockable"],
            kind: "library",
        });
        expect(library.text).toContain("## Dockable (`dockable`) [library");
        expect(library.text).not.toContain("### Files");
        expect(library.text).toContain(
            'is also a Fragiola UI component (source code), not shown: get_component { names: ["dockable"], kind: "registry" }',
        );
    });

    it("get_install_command drops the Fragiola UI line for a framework it is not written for", async () => {
        const svelte = await mcp.call("get_install_command", {
            items: ["dockable"],
            framework: "svelte",
        });
        expect(svelte.text).toContain("Dockable has no svelte adapter.");
        expect(svelte.text).not.toContain("npx shadcn");
        expect(svelte.text).not.toContain("Fragiola UI component");
        const react = await mcp.call("get_install_command", {
            items: ["dockable"],
            framework: "react",
        });
        expect(react.text).toContain(
            "npx shadcn@latest add @fragiola/dockable",
        );
        const library = await mcp.call("get_install_command", {
            items: ["dockable"],
            framework: "react",
            kind: "library",
        });
        expect(library.text).not.toContain("npx shadcn");
    });
});

describe("errors that say what exists", () => {
    it("get_api names the API pages when there is no such page", async () => {
        const { text, isError } = await mcp.call("get_api", {
            project: "dockable",
            name: "nope",
        });
        expect(isError).toBe(true);
        expect(text).toContain('Dockable has no API page "nope"');
        expect(text).toContain(
            "Its API pages: api/root, api/tab, api/angular, api/model",
        );
        const none = await mcp.call("get_api", {
            project: "grid-layout",
            name: "root",
        });
        expect(none.text).toContain("has no API reference pages");
    });

    it("get_docs answers an example id with where the example runs", async () => {
        for (const path of ["examples/popout", "popout"]) {
            const { text, isError } = await mcp.call("get_docs", {
                project: "dockable",
                path,
            });
            expect(isError).toBe(false);
            expect(text).toContain("Popout windows");
            expect(text).toContain("/dockable/examples/popout/");
        }
    });

    it("the instructions do not claim a model for every library", () => {
        expect(instructions).not.toContain("State lives in a model");
        expect(instructions).toContain("Most keep their state in a model");
        expect(instructions).toContain("Pass framework to get_docs, get_api");
    });
});

describe("Fragiola UI by framework (agent index v1.10)", () => {
    it("get_component gives the framework's command and its own item", async () => {
        const angular = await mcp.call("get_component", {
            names: ["select"],
            framework: "angular",
        });
        expect(angular.text).toContain(
            "- Add (angular): `npx fragiola@latest add select`",
        );
        expect(angular.text).toContain("(angular)");
        expect(angular.text).toContain(
            "- registry/angular/component/select.ts",
        );
        expect(angular.text).not.toContain("npx shadcn");
        expect(site.requests).toContain("/r/angular/select.json");

        const vue = await mcp.call("get_component", {
            names: ["select"],
            framework: "vue",
        });
        expect(vue.text).toContain(
            "- Add (vue): `npx shadcn-vue@latest add @fragiola/select`",
        );
        expect(vue.text).toContain(
            '- components.json, once per project: `{"registries":{"@fragiola":{"url":"https://fragiola.com/r/vue/{name}.json"}}}`',
        );
    });

    it("get_component lists every framework's command without framework", async () => {
        const { text } = await mcp.call("get_component", { names: ["select"] });
        expect(text).toContain(
            [
                "- Add, by framework (pass framework for the project's alone):",
                '  - react: `npx shadcn@latest add @fragiola/select` (components.json: `{"registries":{"@fragiola":{"url":"https://fragiola.com/r/{name}.json"}}}`)',
                '  - vue: `npx shadcn-vue@latest add @fragiola/select` (components.json: `{"registries":{"@fragiola":{"url":"https://fragiola.com/r/vue/{name}.json"}}}`)',
                "  - angular: `npx fragiola@latest add select`",
            ].join("\n"),
        );
    });

    it("get_component says when Fragiola UI is not published for the framework", async () => {
        const { text } = await mcp.call("get_component", {
            names: ["select"],
            framework: "svelte",
        });
        expect(text).toContain(
            "select: Fragiola UI is not published for svelte. Its frameworks: react, vue, angular.",
        );
    });

    it("get_install_command gives one framework's command, or each framework's", async () => {
        const angular = await mcp.call("get_install_command", {
            items: ["select", "clickable"],
            framework: "angular",
        });
        expect(angular.text).toContain(
            "For angular:\n\nAdd the components (the command copies their source and their registry dependencies; no components.json entry is needed):\n\n```bash\nnpx fragiola@latest add select clickable\n```",
        );
        expect(angular.text).not.toContain("shadcn");

        const vue = await mcp.call("get_install_command", {
            items: ["select"],
            framework: "vue",
        });
        expect(vue.text).toContain("https://fragiola.com/r/vue/{name}.json");
        expect(vue.text).toContain(
            "npx shadcn-vue@latest add @fragiola/select",
        );

        const all = await mcp.call("get_install_command", {
            items: ["select"],
        });
        for (const line of [
            "### react",
            "npx shadcn@latest add @fragiola/select",
            "### vue",
            "npx shadcn-vue@latest add @fragiola/select",
            "### angular",
            "npx fragiola@latest add select",
        ])
            expect(all.text).toContain(line);
    });

    it("get_install_command offers the Fragiola UI component of a shared name in the framework", async () => {
        const { text } = await mcp.call("get_install_command", {
            items: ["dockable"],
            framework: "angular",
        });
        expect(text).toContain("npm install @fragiola/dockable-angular");
        expect(text).toContain(
            '"dockable" is also a Fragiola UI component (source code): `npx fragiola@latest add dockable` (angular).',
        );
    });

    it("list_projects names each framework's command", async () => {
        const { text } = await mcp.call("list_projects");
        expect(text).toContain(
            "- Add, by framework (get_install_command with framework gives the setup):\n  - react: `npx shadcn@latest add @fragiola/<name>`\n  - vue: `npx shadcn-vue@latest add @fragiola/<name>`\n  - angular: `npx fragiola@latest add <name>`",
        );
    });
});
