import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { Catalog } from "../../content/catalog.ts";
import {
    kindField,
    limitField,
    offsetField,
    projectFilterField,
    windowOf,
} from "../fields.ts";
import { formatSearch } from "../format.ts";
import { tool } from "../tool.ts";

export function registerSearchFragiola(
    server: McpServer,
    catalog: Catalog,
): void {
    server.registerTool(
        "search_fragiola",
        {
            title: "Search Fragiola",
            description:
                'Search over the projects, Fragiola UI components, every docs page (concepts, guides, API) and the examples. Use it to find the right project, component, page or example for a need ("select", "drag and drop", "gantt task dependencies"): a few words work better than a sentence. project keeps one project\'s results. Results say the kind and the tool to call next.',
            inputSchema: z.object({
                query: z
                    .string()
                    .min(1)
                    .describe(
                        "What to look for: a component name, a feature or a topic.",
                    ),
                kind: kindField,
                project: projectFilterField,
                limit: limitField,
                offset: offsetField,
            }),
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        tool("search_fragiola", async (args) => {
            const index = await catalog.index();
            const hits = await catalog.search(
                args.query,
                args.kind ?? "all",
                0,
                args.project,
            );
            return formatSearch(
                args.query,
                hits,
                windowOf(args),
                index.registry?.namespace,
                index.site,
                args.project ? await catalog.project(args.project) : undefined,
            );
        }),
    );
}
