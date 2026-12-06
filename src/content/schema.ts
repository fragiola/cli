import { z } from "zod";

/**
 * The agent index fragiola.com emits, version 1. `docs/agent-index.md` is the
 * contract; this file matches it field for field. Unknown fields are accepted
 * and dropped, so fragiola.com can add fields without breaking older CLIs.
 */
export const AGENT_INDEX_VERSION = 1;

/** Where the index lives, relative to the base URL. */
export const AGENT_INDEX_PATH = "/agents/index.json";

export const projectKinds = ["registry", "library"] as const;
export type ProjectKind = (typeof projectKinds)[number];

export const componentGroups = [
    "component",
    "atom",
    "family",
    "lib",
    "theme",
    "palette",
] as const;
export type ComponentGroup = (typeof componentGroups)[number];

export const packageSchema = z.object({
    name: z.string().min(1),
    role: z.enum(["core", "adapter"]),
    framework: z.string().optional(),
});

export const pageSchema = z.object({
    path: z.string().min(1),
    title: z.string().min(1),
    description: z.string().optional(),
    section: z.string(),
    api: z.boolean(),
    url: z.string().min(1),
    markdown: z.string().min(1),
    /** The page for one framework, by framework: only on a page with framework blocks. */
    frameworkMarkdown: z.record(z.string(), z.string().min(1)).optional(),
});

export const exampleSchema = z.object({
    id: z.string().min(1),
    title: z.string().min(1),
    description: z.string().optional(),
    level: z.string().optional(),
    url: z.string().min(1),
});

/** How a Fragiola UI component is installed in one framework (v1.10). */
export const componentInstallSchema = z.object({
    /** The command, ready to run: `npx shadcn-vue@latest add @fragiola/button`. */
    command: z.string().min(1),
    /** The item in that framework's registry: `/r/vue/button.json`. */
    item: z.string().min(1),
});

export const componentSchema = z.object({
    name: z.string().min(1),
    type: z.string().min(1),
    group: z.enum(componentGroups),
    title: z.string().optional(),
    description: z.string().optional(),
    docs: z.string().nullable(),
    item: z.string().min(1),
    /** Its install by framework (v1.10): only when the registry declares frameworks. */
    install: z.record(z.string(), componentInstallSchema).optional(),
});

export const projectSchema = z.object({
    slug: z.string().min(1),
    title: z.string().min(1),
    description: z.string(),
    kind: z.enum(projectKinds),
    packages: z.array(packageSchema).default([]),
    frameworks: z.array(z.string()).default([]),
    repository: z.string().optional(),
    keywords: z.array(z.string()).default([]),
    docs: z.string().min(1),
    pages: z.array(pageSchema).default([]),
    examples: z.array(exampleSchema).default([]),
    components: z.array(componentSchema).default([]),
});

const componentsJsonSchema = z.record(
    z.string(),
    z.object({ url: z.string().min(1) }),
);

/** One headless base Fragiola UI is published on, with its own registry files. */
export const registryBaseSchema = z.object({
    name: z.string().min(1),
    title: z.string().min(1),
    default: z.boolean(),
    index: z.string().min(1),
    item: z.string().includes("{name}"),
    componentsJson: componentsJsonSchema,
});

/** One framework Fragiola UI's registry is published for (v1.10), with its install command. */
export const registryFrameworkSchema = z.object({
    framework: z.string().min(1),
    /** `true` for the first framework, the one the `registry` paths point to. */
    default: z.boolean(),
    index: z.string().min(1),
    item: z.string().includes("{name}"),
    /** The command with `{name}` for the item: `npx fragiola@latest add {name}`. */
    command: z.string().includes("{name}"),
    /** The `registries` entry the command needs in components.json; absent when it needs none. */
    componentsJson: componentsJsonSchema.optional(),
});

export const registrySchema = z.object({
    namespace: z.string().min(1),
    index: z.string().min(1),
    item: z.string().includes("{name}"),
    componentsJson: componentsJsonSchema,
    bases: z.array(registryBaseSchema).optional(),
    frameworks: z.array(registryFrameworkSchema).optional(),
});

export const agentIndexSchema = z.object({
    version: z.literal(AGENT_INDEX_VERSION),
    site: z.string().min(1),
    overview: z.string().min(1),
    registry: registrySchema.optional(),
    projects: z.array(projectSchema),
});

/** A shadcn registry item (`/r/<name>.json`): the fields the tools read. */
export const registryItemSchema = z.object({
    name: z.string().min(1),
    type: z.string().min(1),
    title: z.string().optional(),
    description: z.string().optional(),
    dependencies: z.array(z.string()).default([]),
    devDependencies: z.array(z.string()).default([]),
    registryDependencies: z.array(z.string()).default([]),
    files: z
        .array(
            z.object({
                path: z.string().min(1),
                type: z.string().optional(),
                target: z.string().optional(),
                content: z.string().optional(),
            }),
        )
        .default([]),
    /** CSS `add` merges into the project's Tailwind file: at-rules and selectors, nested. */
    css: z.record(z.string(), z.unknown()).optional(),
    /** CSS variables `add` sets: `theme` in `@theme inline`, `light` in `:root`, `dark` in `.dark`. */
    cssVars: z
        .object({
            theme: z.record(z.string(), z.string()).optional(),
            light: z.record(z.string(), z.string()).optional(),
            dark: z.record(z.string(), z.string()).optional(),
        })
        .optional(),
    docs: z.string().optional(),
});

export type Package = z.infer<typeof packageSchema>;
export type Page = z.infer<typeof pageSchema>;
export type Example = z.infer<typeof exampleSchema>;
export type Component = z.infer<typeof componentSchema>;
export type Project = z.infer<typeof projectSchema>;
export type Registry = z.infer<typeof registrySchema>;
export type RegistryFramework = z.infer<typeof registryFrameworkSchema>;
export type ComponentInstall = z.infer<typeof componentInstallSchema>;
export type AgentIndex = z.infer<typeof agentIndexSchema>;
export type RegistryItem = z.infer<typeof registryItemSchema>;
