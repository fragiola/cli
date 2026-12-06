import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { Catalog } from "../../content/catalog.ts";
import { ContentError } from "../../content/errors.ts";
import { frameworkField, projectField } from "../fields.ts";
import {
    formatExample,
    formatPage,
    formatPageList,
    formatUnsupported,
} from "../format.ts";
import { tool } from "../tool.ts";

export function registerGetDocs(server: McpServer, catalog: Catalog): void {
    server.registerTool(
        "get_docs",
        {
            title: "Read Fragiola docs",
            description:
                "Without path: the docs pages of a project, grouped by section (getting started, concepts, guides, API, …); section keeps one of them. With path: that page as Markdown, with its fragiola.com URL; framework gives the page for that framework alone, heading only one part of it. Covers Fragiola UI (architecture, palettes, every component) and every library (concepts, layouts, guides).",
            inputSchema: z.object({
                project: projectField,
                path: z
                    .string()
                    .optional()
                    .describe(
                        'A page path from the list ("concepts/model", "fields/select"); its last segment is enough when it is unique.',
                    ),
                framework: frameworkField,
                section: z
                    .string()
                    .min(1)
                    .optional()
                    .describe(
                        'Without path: only the sections whose name starts with this ("getting started", "guides", "api").',
                    ),
                heading: z
                    .string()
                    .min(1)
                    .optional()
                    .describe(
                        'With path: only the part of the page under this heading, by its text or its link anchor ("Common props", "common-props").',
                    ),
            }),
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        tool(
            "get_docs",
            async ({ project, path, framework, section, heading }) => {
                const index = await catalog.index();
                const scope = await catalog.scope(project, framework);
                if (scope.framework && !scope.supported)
                    return formatUnsupported(scope.project, scope.framework);
                if (!path)
                    return formatPageList(scope.project, index.site, section);
                let found: Awaited<ReturnType<Catalog["page"]>>;
                try {
                    found = await catalog.page(project, path);
                } catch (error) {
                    // An example id is not a docs page, but it is something: say where it runs.
                    const example =
                        error instanceof ContentError &&
                        error.code === "NOT_FOUND"
                            ? await catalog.example(project, path)
                            : undefined;
                    if (!example) throw error;
                    return formatExample(
                        example.project,
                        example.example,
                        index.site,
                    );
                }
                return formatPage(
                    found.project,
                    found.page,
                    await catalog.markdown(found.page, scope.framework),
                    index.site,
                    { framework: scope.framework, heading },
                );
            },
        ),
    );
}
