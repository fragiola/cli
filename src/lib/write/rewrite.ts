import type { Aliases } from "../project/components-json.ts";

/** A module specifier in an import, export, dynamic import or require. */
const SPECIFIER =
    /(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*)(["'])([#@])\/([^"'\n]*)\2/g;

/**
 * Rewrites the registry's own imports (`#/components/…`, `#/lib/…`, and the
 * `@/` the shadcn registries use) to the project's aliases, the longest
 * folder first: `components/ui` to `ui`, `components` to `components`, `lib`
 * and `hooks` to theirs, anything else under the aliases' common root.
 */
export function rewriteImports(
    content: string,
    aliases: Required<Aliases>,
): string {
    const root = aliases.components.replace(/\/components$/, "");
    const folders: [string, string][] = [
        ["components/ui", aliases.ui],
        ["components", aliases.components],
        ["lib", aliases.lib],
        ["hooks", aliases.hooks],
    ];
    return content.replace(
        SPECIFIER,
        (_match, lead: string, quote: string, sigil: string, rest: string) => {
            for (const [folder, alias] of folders) {
                if (rest === folder || rest.startsWith(`${folder}/`))
                    return `${lead}${quote}${alias}${rest.slice(folder.length)}${quote}`;
            }
            const prefix = root === aliases.components ? sigil : root;
            return `${lead}${quote}${prefix}/${rest}${quote}`;
        },
    );
}
