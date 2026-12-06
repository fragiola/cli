import { ContentError } from "../../content/errors.ts";
import { type ContentClient, DEFAULT_BASE_URL } from "../../content/fetcher.ts";
import type { AgentIndex, RegistryItem } from "../../content/schema.ts";
import type { ComponentsJson } from "../project/components-json.ts";

/** Where one framework's Fragiola UI items are read from. */
export type RegistrySource = {
    framework: string;
    namespace: string;
    /** The item URL with `{name}`: `https://fragiola.com/r/angular/{name}.json`. */
    template: string;
    /** The `components.json` entry the framework's own command needs, if any. */
    componentsJson: Record<string, { url: string }> | undefined;
    /** The frameworks the registry is published for, for messages. */
    frameworks: string[];
};

/** The registry's frameworks, the first first; one (the UI project's first) before v1.10. */
export function registryFrameworks(index: AgentIndex): string[] {
    const declared = index.registry?.frameworks?.map(
        (entry) => entry.framework,
    );
    if (declared && declared.length > 0) return declared;
    const ui = index.projects.find((project) => project.kind === "registry");
    return [ui?.frameworks[0] ?? "react"];
}

function entryUrl(entry: string | { url: string } | undefined) {
    return typeof entry === "string" ? entry : entry?.url;
}

/**
 * The framework's registry, from the agent index (`registry.frameworks`), or
 * the URL `components.json` configures for the namespace. A fragiola.com URL
 * follows `FRAGIOLA_URL`, as every read of the site does.
 */
export function resolveRegistry(
    index: AgentIndex,
    client: ContentClient,
    framework: string,
    config: ComponentsJson | undefined,
): RegistrySource {
    const registry = index.registry;
    if (!registry)
        throw new Error(
            `${client.baseUrl} publishes no Fragiola UI registry in its agent index.`,
        );
    const frameworks = registryFrameworks(index);
    if (!frameworks.includes(framework))
        throw new Error(
            `Fragiola UI is not published for ${framework}. Its frameworks: ${frameworks.join(", ")}. Pass one with --framework.`,
        );
    const entry = registry.frameworks?.find(
        (candidate) => candidate.framework === framework,
    );
    const item = entry?.item ?? registry.item;
    // The first framework's entry is the registry's own (its paths are `registry`'s).
    const componentsJson =
        entry?.componentsJson ??
        (!entry || entry.default ? registry.componentsJson : undefined);
    const configured = entryUrl(config?.registries?.[registry.namespace]);
    return {
        framework,
        namespace: registry.namespace,
        template: configured ? onSite(configured, client) : client.url(item),
        componentsJson,
        frameworks,
    };
}

/** A fragiola.com URL on the site actually read (`FRAGIOLA_URL`, else unchanged). */
export function onSite(url: string, client: ContentClient): string {
    return url.startsWith(`${DEFAULT_BASE_URL}/`)
        ? `${client.baseUrl}${url.slice(DEFAULT_BASE_URL.length)}`
        : url;
}

export type ResolvedItem = { url: string; item: RegistryItem };

/** The URL of an item reference: `button`, `@fragiola/button`, `@other/x` or a full URL. */
function referenceUrl(
    reference: string,
    source: RegistrySource,
    config: ComponentsJson | undefined,
    client: ContentClient,
): string {
    if (/^https?:\/\//.test(reference)) return reference;
    const scoped = /^(@[^/]+)\/(.+)$/.exec(reference);
    if (!scoped) return source.template.replace("{name}", reference);
    const [, namespace = "", name = ""] = scoped;
    if (namespace === source.namespace)
        return source.template.replace("{name}", name);
    const other = entryUrl(config?.registries?.[namespace]);
    if (!other)
        throw new Error(
            `"${reference}" needs the ${namespace} registry, which components.json does not list under "registries".`,
        );
    return onSite(other, client).replace("{name}", name);
}

/**
 * The items and every registry dependency, each once, dependencies before the
 * items that need them, in a stable order (depth first, in declared order).
 */
export async function walkItems(
    names: string[],
    source: RegistrySource,
    config: ComponentsJson | undefined,
    client: ContentClient,
): Promise<ResolvedItem[]> {
    const done = new Map<string, ResolvedItem>();
    const visiting = new Set<string>();
    const visit = async (reference: string): Promise<void> => {
        const url = referenceUrl(reference, source, config, client);
        if (done.has(url) || visiting.has(url)) return;
        visiting.add(url);
        let item: RegistryItem;
        try {
            item = await client.registryItem(url);
        } catch (error) {
            if (error instanceof ContentError && error.code === "NOT_FOUND")
                throw new Error(
                    `No item "${reference}" in Fragiola UI's ${source.framework} registry (${url}). Check the name: list_components in fragiola mcp lists them.`,
                );
            throw error;
        }
        for (const dependency of item.registryDependencies) {
            await visit(dependency);
        }
        visiting.delete(url);
        done.set(url, { url, item });
    };
    for (const name of names) await visit(name);
    return [...done.values()];
}
