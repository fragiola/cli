import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { Catalog } from "../../content/catalog.ts";
import { frameworkField, projectField } from "../fields.ts";
import { formatApiList, formatPage, formatUnsupported } from "../format.ts";
import { tool } from "../tool.ts";

export function registerGetApi(server: McpServer, catalog: Catalog): void {
    server.registerTool(
        "get_api",
        {
            title: "Read a library's API",
            description:
                "The API reference of a Fragiola library (npm packages): without name, its API pages grouped by package (the adapters' primitives, the core model, commands); with name, that page as Markdown (props, state, attributes). framework keeps one framework's pages and code, and points to that adapter's own reference; heading returns one part of a page. Libraries without API pages point to their concept pages.",
            inputSchema: z.object({
                project: projectField,
                name: z
                    .string()
                    .optional()
                    .describe(
                        'An API page path or its last segment ("api/tab", "tab", "model").',
                    ),
                framework: frameworkField,
                heading: z
                    .string()
                    .min(1)
                    .optional()
                    .describe(
                        'With name: only the part of the page under this heading, by its text or its link anchor ("Common props", "common-props").',
                    ),
            }),
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        tool("get_api", async ({ project, name, framework, heading }) => {
            const index = await catalog.index();
            const scope = await catalog.scope(project, framework);
            if (scope.framework && !scope.supported)
                return formatUnsupported(scope.project, scope.framework);
            if (!name) return formatApiList(scope.project, scope.framework);
            const found = await catalog.apiPage(scope.project.slug, name);
            return formatPage(
                found.project,
                found.page,
                await catalog.markdown(found.page, scope.framework),
                index.site,
                { framework: scope.framework, heading },
            );
        }),
    );
}
