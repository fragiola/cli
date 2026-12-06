import fuzzysort from "fuzzysort";
import { ContentError } from "./errors.ts";
import type { ContentClient } from "./fetcher.ts";
import type {
    AgentIndex,
    Component,
    ComponentGroup,
    Example,
    Package,
    Page,
    Project,
    ProjectKind,
    RegistryItem,
} from "./schema.ts";

/** One thing an agent can use: a Fragiola UI component, or a library entry. */
export type CatalogEntry =
    | { kind: "registry"; project: Project; component: Component }
    | { kind: "library"; project: Project; page: Page | undefined };

export type SearchHit =
    | {
          type: "component";
          entry: CatalogEntry & { kind: "registry" };
          score: number;
      }
    | { type: "page"; project: Project; page: Page; score: number }
    | { type: "project"; project: Project; score: number }
    | { type: "example"; project: Project; example: Example; score: number };

/** What a name given by an agent refers to. */
export type Resolved =
    | { type: "component"; project: Project; component: Component }
    | { type: "library"; project: Project; packages: Package[] }
    | { type: "api-page"; project: Project; page: Page };

export type KindFilter = ProjectKind | "all";

const NAMESPACE_PREFIX = /^@fragiola\//;

/** Lowercase, without the `@fragiola/` namespace and surrounding slashes. */
function normalize(name: string): string {
    return name
        .trim()
        .toLowerCase()
        .replace(NAMESPACE_PREFIX, "")
        .replace(/^\/+|\/+$/g, "");
}

/** The last segment of a page path: `api/tab` → `tab`. */
export function leaf(path: string): string {
    return path.split("/").at(-1) ?? path;
}

/** The framework of an adapter package: the index's, else the name's suffix (`-react`). */
export function packageFramework(pkg: Package): string | undefined {
    if (pkg.role !== "adapter") return undefined;
    return pkg.framework ?? pkg.name.match(/-([a-z]+)$/)?.[1];
}

/** The frameworks a project can be used with: its adapters', else the ones it lists. */
export function projectFrameworks(project: Project): string[] {
    const adapters = project.packages
        .map(packageFramework)
        .filter((name): name is string => name !== undefined);
    const all = adapters.length > 0 ? adapters : project.frameworks;
    return [...new Set(all)].sort();
}

/** The words of a search query, lowercase. */
function termsOf(query: string): string[] {
    return query
        .toLowerCase()
        .split(/[^a-z0-9@/.-]+/)
        .map((term) => term.replace(/^[/.-]+|[/.-]+$/g, ""))
        .filter((term) => term.length > 1);
}

/** A word without its plural ending, to compare "dependencies" with "dependency". */
function singular(word: string): string {
    if (word.length > 4 && word.endsWith("ies")) return `${word.slice(0, -3)}y`;
    if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss"))
        return word.slice(0, -1);
    return word;
}

/** Words that say nothing about what is searched for. */
const STOP_WORDS = new Set([
    "an",
    "and",
    "are",
    "for",
    "how",
    "in",
    "is",
    "it",
    "my",
    "of",
    "on",
    "or",
    "the",
    "there",
    "to",
    "with",
]);

/**
 * The queries the MCP tools ask of the agent index. Every answer comes from the
 * index (and the files it points to); nothing about a component is hard-coded.
 */
export function createCatalog(client: ContentClient) {
    const index = (): Promise<AgentIndex> => client.index();

    async function projects(kind: KindFilter = "all"): Promise<Project[]> {
        const { projects } = await index();
        return kind === "all"
            ? projects
            : projects.filter((project) => project.kind === kind);
    }

    async function project(slug: string): Promise<Project> {
        const all = await projects();
        const wanted = normalize(slug);
        const found = all.find(
            (candidate) =>
                candidate.slug === wanted ||
                candidate.packages.some(
                    (pkg) => normalize(pkg.name) === wanted,
                ),
        );
        if (!found) {
            throw new ContentError(
                "NOT_FOUND",
                `There is no Fragiola project "${slug}".`,
                {
                    suggestion: `The projects are: ${all.map((candidate) => candidate.slug).join(", ")}.`,
                },
            );
        }
        return found;
    }

    /**
     * The project a tool was asked about and the framework the call is for: the `framework`
     * given, else the one of an adapter package given as the project
     * (`@fragiola/dockable-angular`). `supported` is false for a framework the project is not
     * available in.
     */
    async function scope(
        slug: string,
        framework?: string,
    ): Promise<{
        project: Project;
        framework: string | undefined;
        supported: boolean;
    }> {
        const owner = await project(slug);
        const wanted = framework?.trim().toLowerCase() || undefined;
        if (wanted) {
            return {
                project: owner,
                framework: wanted,
                supported: projectFrameworks(owner).includes(wanted),
            };
        }
        const named = normalize(slug);
        const adapter = owner.packages.find(
            (pkg) => normalize(pkg.name) === named,
        );
        return {
            project: owner,
            framework: adapter ? packageFramework(adapter) : undefined,
            supported: true,
        };
    }

    /** An example of a project by its id, with or without the `examples/` prefix. */
    async function example(
        slug: string,
        id: string,
    ): Promise<{ project: Project; example: Example } | undefined> {
        const owner = await project(slug);
        const wanted = normalize(id).replace(/^examples\//, "");
        const found = owner.examples.find(
            (candidate) => candidate.id === wanted,
        );
        return found ? { project: owner, example: found } : undefined;
    }

    async function entries(
        filter: {
            kind?: KindFilter;
            project?: string;
            group?: ComponentGroup;
        } = {},
    ): Promise<CatalogEntry[]> {
        const scope = filter.project
            ? [await project(filter.project)]
            : await projects(filter.kind);
        const result: CatalogEntry[] = [];
        for (const current of scope) {
            if (
                filter.kind &&
                filter.kind !== "all" &&
                current.kind !== filter.kind
            )
                continue;
            if (current.kind === "registry") {
                for (const component of current.components) {
                    if (filter.group && component.group !== filter.group)
                        continue;
                    result.push({
                        kind: "registry",
                        project: current,
                        component,
                    });
                }
                continue;
            }
            if (filter.group) continue;
            const api = current.pages.filter((page) => page.api);
            if (api.length === 0) {
                result.push({
                    kind: "library",
                    project: current,
                    page: undefined,
                });
            } else {
                for (const page of api)
                    result.push({ kind: "library", project: current, page });
            }
        }
        return result;
    }

    /**
     * A page of `owner` by its exact path or, when the input has no `/`, by its
     * last segment if exactly one page ends with it. Several matches are an
     * error that lists them, never a silent pick.
     */
    function findPage(owner: Project, pages: Page[], input: string): Page {
        const wanted = normalize(input).replace(/^docs\//, "");
        const exact = pages.find((candidate) => candidate.path === wanted);
        if (exact) return exact;
        const matches = wanted.includes("/")
            ? []
            : pages.filter((candidate) => leaf(candidate.path) === wanted);
        if (matches.length === 1 && matches[0]) return matches[0];
        if (matches.length > 1) {
            throw new ContentError(
                "AMBIGUOUS",
                `"${input}" matches ${matches.length} pages of ${owner.title}: ${matches.map((candidate) => candidate.path).join(", ")}.`,
                {
                    suggestion:
                        "Call again with the full path of the page you need.",
                },
            );
        }
        throw new ContentError(
            "NOT_FOUND",
            `${owner.title} has no docs page "${input}".`,
            {
                suggestion: `Call get_docs with project "${owner.slug}" and no path to list its pages.`,
            },
        );
    }

    async function page(
        slug: string,
        path: string,
    ): Promise<{ project: Project; page: Page }> {
        const owner = await project(slug);
        return { project: owner, page: findPage(owner, owner.pages, path) };
    }

    /** An API page of a library, else any of its pages (same matching rules as `page`). */
    async function apiPage(
        slug: string,
        name: string,
    ): Promise<{ project: Project; page: Page }> {
        const owner = await project(slug);
        const api = owner.pages.filter((candidate) => candidate.api);
        try {
            return { project: owner, page: findPage(owner, api, name) };
        } catch (error) {
            if (error instanceof ContentError && error.code === "AMBIGUOUS")
                throw error;
        }
        try {
            return { project: owner, page: findPage(owner, owner.pages, name) };
        } catch (error) {
            if (!(error instanceof ContentError) || error.code !== "NOT_FOUND")
                throw error;
            // Say what exists: the API pages, or that the library has none.
            throw new ContentError(
                "NOT_FOUND",
                `${owner.title} has no API page "${name}".`,
                {
                    suggestion:
                        api.length === 0
                            ? `${owner.title} has no API reference pages: its concept and guide pages document it. Call get_docs with project "${owner.slug}" and no path to list them.`
                            : `Its API pages: ${api.map((candidate) => candidate.path).join(", ")}. Call get_api with project "${owner.slug}" and no name for their descriptions.`,
                },
            );
        }
    }

    /** A page's Markdown: for one framework when the index has that copy, else the whole page. */
    function markdown(target: Page, framework?: string): Promise<string> {
        const own = framework
            ? target.frameworkMarkdown?.[framework]
            : undefined;
        return client.text(own ?? target.markdown);
    }

    async function overview(): Promise<string> {
        const { overview } = await index();
        return client.text(overview);
    }

    function registryItem(component: Component): Promise<RegistryItem> {
        return client.registryItem(component.item);
    }

    /**
     * Everything a name given by an agent can mean, most specific first. A name
     * can match both kinds (`dockable` is a library and a Fragiola UI component
     * built on it), and the agent should see both.
     */
    async function resolve(name: string): Promise<Resolved[]> {
        const all = await projects();
        const raw = name.trim().toLowerCase();
        const wanted = normalize(raw);
        const found: Resolved[] = [];

        // `dockable/tab`, `ui/select`: an entry inside one project.
        const [head, ...rest] = wanted.split("/");
        const owner =
            head && rest.length > 0
                ? all.find((candidate) => candidate.slug === head)
                : undefined;
        if (owner) {
            const path = rest.join("/");
            const component = owner.components.find(
                (candidate) => candidate.name === path,
            );
            if (component)
                found.push({ type: "component", project: owner, component });
            if (owner.kind === "library") {
                const match = await apiPage(owner.slug, path).catch(
                    (error: unknown) => {
                        if (
                            error instanceof ContentError &&
                            error.code === "NOT_FOUND"
                        )
                            return undefined;
                        throw error;
                    },
                );
                if (match)
                    found.push({
                        type: "api-page",
                        project: owner,
                        page: match.page,
                    });
            }
            return found;
        }

        // `@fragiola/dockable-react`, `dockable`: a library, or one of its packages.
        for (const candidate of all) {
            if (candidate.kind !== "library") continue;
            // A bare slug is the whole library; a package name (scoped or not) is that package.
            if (candidate.slug === wanted && !raw.startsWith("@")) {
                found.push({
                    type: "library",
                    project: candidate,
                    packages: candidate.packages,
                });
                continue;
            }
            const packages = candidate.packages.filter(
                (pkg) =>
                    pkg.name.toLowerCase() === raw ||
                    normalize(pkg.name) === wanted,
            );
            if (packages.length > 0)
                found.push({ type: "library", project: candidate, packages });
        }

        // `select`, `@fragiola/select`: a Fragiola UI component.
        for (const candidate of all) {
            const component = candidate.components.find(
                (item) => item.name === wanted,
            );
            if (component)
                found.push({
                    type: "component",
                    project: candidate,
                    component,
                });
        }
        return found;
    }

    /**
     * Search over components, docs pages, projects and examples. The whole query is matched
     * first, as one fuzzy string (a name, a phrase of a title). A query of several words is then
     * matched word by word: entries holding every word, then entries holding most of them.
     */
    async function search(
        query: string,
        kind: KindFilter = "all",
        limit = 0,
        only?: string,
    ): Promise<SearchHit[]> {
        const scoped = only ? [await project(only)] : await projects(kind);
        const scopeList = scoped.filter(
            (owner) => kind === "all" || owner.kind === kind,
        );
        type Candidate = {
            hit: (score: number) => SearchHit;
            name: string;
            title: string;
            description: string;
            /** what the entry is, in words a query may use ("example", "library") */
            what: string;
            bonus: number;
        };
        const candidates: Candidate[] = [];
        for (const owner of scopeList) {
            candidates.push({
                hit: (score) => ({ type: "project", project: owner, score }),
                name: owner.slug,
                title: owner.title,
                description: `${owner.description} ${owner.keywords.join(" ")}`,
                what:
                    owner.kind === "registry"
                        ? "project components source code"
                        : "project library package",
                bonus: 0,
            });
            for (const component of owner.components) {
                candidates.push({
                    hit: (score) => ({
                        type: "component",
                        entry: { kind: "registry", project: owner, component },
                        score,
                    }),
                    name: component.name,
                    title: component.title ?? "",
                    description: component.description ?? "",
                    what: "component",
                    // A component outranks a page with the same score: it is what the agent asked for.
                    bonus: 0.05,
                });
            }
            for (const current of owner.pages) {
                candidates.push({
                    hit: (score) => ({
                        type: "page",
                        project: owner,
                        page: current,
                        score,
                    }),
                    name: `${owner.slug} ${current.path}`,
                    title: current.title,
                    description: current.description ?? "",
                    what: `docs page ${current.section}`,
                    bonus: 0,
                });
            }
            for (const current of owner.examples) {
                candidates.push({
                    hit: (score) => ({
                        type: "example",
                        project: owner,
                        example: current,
                        score,
                    }),
                    name: `${owner.slug} ${current.id}`,
                    title: current.title,
                    description: current.description ?? "",
                    what: `example ${current.level ?? ""}`,
                    bonus: -0.01,
                });
            }
        }

        const keys = ["name", "title", "description"];
        const seen = new Set<Candidate>();
        // one pass per type of entry, as scores are relative to the list searched
        const types = ["component", "page", "project", "example"] as const;
        const hits: SearchHit[] = types
            .flatMap((type) =>
                fuzzysort
                    .go(
                        query,
                        candidates.filter(
                            (candidate) => candidate.hit(0).type === type,
                        ),
                        { keys, threshold: 0.3 },
                    )
                    .map((result) => {
                        seen.add(result.obj);
                        return result.obj.hit(result.score + result.obj.bonus);
                    }),
            )
            .sort((a, b) => b.score - a.score);

        const terms = termsOf(query).filter((term) => !STOP_WORDS.has(term));
        if (terms.length > 1) {
            const byTerms: {
                matched: number;
                score: number;
                hit: SearchHit;
            }[] = [];
            const found: {
                candidate: Candidate;
                terms: Map<string, number>;
            }[] = [];
            /** how many entries hold each word: a word few entries hold says more */
            const holders = new Map<string, number>();
            for (const candidate of candidates) {
                const heading =
                    `${candidate.name} ${candidate.title}`.toLowerCase();
                const words = new Set(
                    termsOf(
                        `${heading} ${candidate.description} ${candidate.what}`,
                    ).map(singular),
                );
                const held = new Map<string, number>();
                for (const term of terms) {
                    // a word of the entry ("dependencies" for "dependency"), or its start
                    // ("drag" in "dragging")
                    const word = singular(term);
                    const exact = words.has(word);
                    const stem =
                        !exact &&
                        word.length > 3 &&
                        [...words].some(
                            (other) =>
                                other.startsWith(word) ||
                                (other.length > 3 && word.startsWith(other)),
                        );
                    if (!exact && !stem) continue;
                    // a word of the name or the title says more than one of the description
                    held.set(
                        term,
                        (exact ? 1 : 0.6) + (heading.includes(word) ? 0.5 : 0),
                    );
                    holders.set(term, (holders.get(term) ?? 0) + 1);
                }
                if (held.size > 0) found.push({ candidate, terms: held });
            }
            // entries holding both words of a pair, or at least half of a longer query's; the
            // ones holding the rarest words first
            const floor = terms.length <= 3 ? 2 : Math.ceil(terms.length / 2);
            for (const entry of found) {
                if (seen.has(entry.candidate) || entry.terms.size < floor)
                    continue;
                let score = 0;
                for (const [term, weight] of entry.terms)
                    score +=
                        weight *
                        Math.log(
                            1 + candidates.length / (holders.get(term) ?? 1),
                        );
                byTerms.push({
                    matched: entry.terms.size,
                    score: score + entry.candidate.bonus,
                    hit: entry.candidate.hit(0),
                });
            }
            const top = Math.max(1, ...byTerms.map((entry) => entry.score));
            hits.push(
                ...byTerms
                    .sort((a, b) => b.score - a.score || b.matched - a.matched)
                    .map((entry) => ({
                        ...entry.hit,
                        score: entry.score / top / 10,
                    })),
            );
        }
        return limit > 0 ? hits.slice(0, limit) : hits;
    }

    return {
        index,
        projects,
        project,
        scope,
        example,
        entries,
        page,
        apiPage,
        markdown,
        overview,
        registryItem,
        resolve,
        search,
    };
}

export type Catalog = ReturnType<typeof createCatalog>;
