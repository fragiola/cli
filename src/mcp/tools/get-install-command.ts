import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { Catalog } from "../../content/catalog.ts";
import { kindOnlyField } from "../fields.ts";
import { formatInstall } from "../format.ts";
import { tool } from "../tool.ts";

export function registerGetInstallCommand(
    server: McpServer,
    catalog: Catalog,
): void {
    server.registerTool(
        "get_install_command",
        {
            title: "Get install commands",
            description:
                "The exact commands to add Fragiola UI components (per framework: the components.json registry entry plus `npx shadcn@latest add @fragiola/…` in React, `npx shadcn-vue@latest add @fragiola/…` in Vue, `npx fragiola@latest add …` in Angular) and to install Fragiola libraries: one line per framework, each the adapter alone (`npm install @fragiola/<x>-react`), which brings the core. Pass framework to get only that one. Mixed names give both, separated; kind keeps one when a name is both a library and a Fragiola UI component.",
            inputSchema: z.object({
                items: z
                    .array(z.string().min(1))
                    .min(1)
                    .describe(
                        'Component, library or package names, e.g. ["select", "sidebar", "dockable"].',
                    ),
                framework: z
                    .string()
                    .min(1)
                    .optional()
                    .describe(
                        'The project\'s framework, e.g. "react", "vue" or "angular": libraries then give only that adapter.',
                    ),
                kind: kindOnlyField,
            }),
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        tool("get_install_command", async ({ items, framework, kind }) => {
            const index = await catalog.index();
            const resolved = await Promise.all(
                items.map(async (name) => ({
                    name,
                    found: (await catalog.resolve(name)).filter(
                        (match) => !kind || match.project.kind === kind,
                    ),
                })),
            );
            return formatInstall(resolved, index.registry, framework);
        }),
    );
}
