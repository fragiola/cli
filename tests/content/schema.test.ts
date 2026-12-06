import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
    agentIndexSchema,
    registryItemSchema,
} from "../../src/content/schema.ts";
import { FIXTURE_SITE } from "../helpers/server.ts";

const read = (path: string): unknown =>
    JSON.parse(readFileSync(join(FIXTURE_SITE, path), "utf8"));

describe("the agent index schema", () => {
    it("parses the fixture index and drops unknown fields", () => {
        const index = agentIndexSchema.parse(read("agents/index.json"));
        expect(
            index.projects.map((project) => [project.slug, project.kind]),
        ).toEqual([
            ["ui", "registry"],
            ["dockable", "library"],
            ["grid-layout", "library"],
            ["tree", "library"],
        ]);
        expect(index.projects[0]).not.toHaveProperty("futureField");
    });

    it("keeps the registry's frameworks and each component's install (v1.10), optional both", () => {
        const fixture = read("agents/index.json") as {
            registry: Record<string, unknown>;
            projects: { components: Record<string, unknown>[] }[];
        };
        const index = agentIndexSchema.parse(fixture);
        expect(
            index.registry?.frameworks?.map((entry) => [
                entry.framework,
                entry.default,
                entry.item,
                entry.command,
                entry.componentsJson !== undefined,
            ]),
        ).toEqual([
            [
                "react",
                true,
                "/r/{name}.json",
                "npx shadcn@latest add @fragiola/{name}",
                false,
            ],
            [
                "vue",
                false,
                "/r/vue/{name}.json",
                "npx shadcn-vue@latest add @fragiola/{name}",
                true,
            ],
            [
                "angular",
                false,
                "/r/angular/{name}.json",
                "npx fragiola@latest add {name}",
                false,
            ],
        ]);
        expect(index.projects[0]?.components[0]?.install?.angular).toEqual({
            command: "npx fragiola@latest add select",
            item: "/r/angular/select.json",
        });
        const { frameworks: _, ...without } = fixture.registry;
        const older = agentIndexSchema.parse({
            ...fixture,
            registry: without,
            projects: fixture.projects.map((project) => ({
                ...project,
                components: project.components.map(
                    ({ install: __, ...rest }) => rest,
                ),
            })),
        });
        expect(older.registry?.frameworks).toBeUndefined();
        expect(older.projects[0]?.components[0]?.install).toBeUndefined();
    });

    it("keeps the registry's bases, and parses a registry without them", () => {
        const fixture = read("agents/index.json") as {
            registry: Record<string, unknown>;
        };
        const index = agentIndexSchema.parse(fixture);
        expect(
            index.registry?.bases?.map((base) => [
                base.name,
                base.title,
                base.default,
                base.item,
            ]),
        ).toEqual([
            ["primitives", "Fragiola Primitives", true, "/r/{name}.json"],
            ["base", "Base UI", false, "/r/base/{name}.json"],
        ]);
        const { bases: _bases, ...withoutBases } = fixture.registry;
        const older = agentIndexSchema.parse({
            ...fixture,
            registry: withoutBases,
        });
        expect(older.registry?.namespace).toBe("@fragiola");
        expect(older.registry?.bases).toBeUndefined();
        expect(
            agentIndexSchema.safeParse({
                ...fixture,
                registry: { ...fixture.registry, bases: [{ name: "base" }] },
            }).success,
        ).toBe(false);
    });

    it("fills the optional lists with empty arrays", () => {
        const index = agentIndexSchema.parse({
            version: 1,
            site: "https://fragiola.com",
            overview: "/agents/overview.md",
            projects: [
                {
                    slug: "x",
                    title: "X",
                    description: "",
                    kind: "library",
                    docs: "/x/docs/",
                },
            ],
        });
        expect(index.projects[0]).toMatchObject({
            packages: [],
            pages: [],
            examples: [],
            components: [],
        });
    });

    it("rejects an unknown kind and an unknown group", () => {
        const index = read("agents/index.json") as {
            projects: Record<string, unknown>[];
        };
        const badKind = structuredClone(index);
        (badKind.projects[0] as Record<string, unknown>).kind = "plugin";
        expect(agentIndexSchema.safeParse(badKind).success).toBe(false);

        const badGroup = structuredClone(index) as {
            projects: { components: { group: string }[] }[];
        };
        (badGroup.projects[0]?.components[0] as { group: string }).group =
            "block";
        expect(agentIndexSchema.safeParse(badGroup).success).toBe(false);
    });

    it("parses every fixture registry item", () => {
        const item = registryItemSchema.parse(read("r/select.json"));
        expect(item.registryDependencies).toEqual([
            "@fragiola/clickable",
            "@fragiola/popup",
        ]);
        expect(item.files[0]?.content).toContain("export function Select");
    });
});
