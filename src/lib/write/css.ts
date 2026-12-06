import type { RegistryItem } from "../../content/schema.ts";

/** One top-level entry of a CSS range: a block (`prelude { … }`) or a statement (`… ;`). */
type Entry =
    | {
          kind: "block";
          prelude: string;
          start: number;
          open: number;
          close: number;
      }
    | { kind: "statement"; text: string; start: number; end: number };

const squash = (text: string) =>
    text
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/\s+/g, " ")
        .trim();

/** The entries of `text` between `from` and `to`, at that range's top level. */
function entries(text: string, from: number, to: number): Entry[] {
    const found: Entry[] = [];
    let start = from;
    let i = from;
    while (i < to) {
        const char = text[i];
        if (char === "/" && text[i + 1] === "*") {
            const end = text.indexOf("*/", i + 2);
            i = end === -1 ? to : end + 2;
            continue;
        }
        if (char === '"' || char === "'") {
            let end = i + 1;
            while (end < to && text[end] !== char)
                end += text[end] === "\\" ? 2 : 1;
            i = end + 1;
            continue;
        }
        if (char === "{") {
            let depth = 1;
            let j = i + 1;
            while (j < to && depth > 0) {
                if (text[j] === "{") depth++;
                else if (text[j] === "}") depth--;
                if (depth > 0) j++;
            }
            found.push({
                kind: "block",
                prelude: squash(text.slice(start, i)),
                start,
                open: i,
                close: j,
            });
            i = j + 1;
            start = i;
            continue;
        }
        if (char === ";") {
            found.push({
                kind: "statement",
                text: squash(text.slice(start, i)),
                start,
                end: i,
            });
            start = i + 1;
        }
        i++;
    }
    return found;
}

const pad = (depth: number) => "    ".repeat(depth);

/** Inserts `chunk` as the last line before `close` (the block's `}`, or the end of the file). */
function insertBefore(
    text: string,
    close: number,
    chunk: string,
    depth: number,
): string {
    let at = close;
    while (at > 0 && /\s/.test(text[at - 1] as string)) at--;
    const head = text.slice(0, at);
    const tail = text.slice(close);
    const lead = head === "" ? "" : "\n";
    const closing =
        depth === 0
            ? tail === ""
                ? "\n"
                : tail
            : `\n${pad(depth - 1)}${tail}`;
    return `${head}${lead}${chunk}${closing}`;
}

type Range = { from: number; to: number; depth: number };

/** The range inside the block `prelude` in `range`, created at its end when missing. */
function block(text: string, range: Range, prelude: string): [string, Range] {
    const match = entries(text, range.from, range.to).find(
        (entry) => entry.kind === "block" && entry.prelude === squash(prelude),
    );
    if (match?.kind === "block")
        return [
            text,
            { from: match.open + 1, to: match.close, depth: range.depth + 1 },
        ];
    const chunk = `${range.depth === 0 && text.trim() !== "" ? "\n" : ""}${pad(range.depth)}${prelude} {\n${pad(range.depth)}}`;
    const next = insertBefore(text, range.to, chunk, range.depth);
    const grown = next.length - text.length;
    return block(next, { ...range, to: range.to + grown }, prelude);
}

/** Sets `property: value` in the range: replaced in place, else added last. */
function declare(
    text: string,
    range: Range,
    property: string,
    value: string,
): string {
    const match = entries(text, range.from, range.to).find(
        (entry) =>
            entry.kind === "statement" && entry.text.startsWith(`${property}:`),
    );
    if (match?.kind === "statement") {
        const current = match.text.slice(property.length + 1).trim();
        if (current === value.trim()) return text;
        const colon = text.indexOf(":", text.indexOf(property, match.start));
        return `${text.slice(0, colon + 1)} ${value}${text.slice(match.end)}`;
    }
    return insertBefore(
        text,
        range.to,
        `${pad(range.depth)}${property}: ${value};`,
        range.depth,
    );
}

/** Adds an at-rule statement (`@plugin "x"`) unless the range has it: top-level ones after the last one there. */
function statement(text: string, range: Range, rule: string): string {
    const all = entries(text, range.from, range.to);
    if (
        all.some(
            (entry) =>
                entry.kind === "statement" && entry.text === squash(rule),
        )
    )
        return text;
    if (range.depth === 0) {
        const last = all
            .filter(
                (entry) =>
                    entry.kind === "statement" && entry.text.startsWith("@"),
            )
            .at(-1);
        const at = last?.kind === "statement" ? last.end + 1 : 0;
        return `${text.slice(0, at)}${at > 0 ? "\n" : ""}${rule};${at > 0 ? "" : "\n"}${text.slice(at)}`;
    }
    return insertBefore(
        text,
        range.to,
        `${pad(range.depth)}${rule};`,
        range.depth,
    );
}

function apply(
    text: string,
    range: Range,
    rules: Record<string, unknown>,
): string {
    let result = text;
    for (const [key, value] of Object.entries(rules)) {
        const end = (current: string, before: string) =>
            range.to + (current.length - before.length);
        if (typeof value === "string") {
            if (range.depth === 0) continue;
            const before = result;
            result = declare(result, range, key, value);
            range = { ...range, to: end(result, before) };
        } else if (value && typeof value === "object") {
            const before = result;
            const nested = value as Record<string, unknown>;
            if (key.startsWith("@") && Object.keys(nested).length === 0) {
                result = statement(result, range, key);
            } else {
                const [opened, inner] = block(result, range, key);
                result = apply(opened, inner, nested);
            }
            range = { ...range, to: end(result, before) };
        }
    }
    return result;
}

/**
 * Merges an item's `cssVars` and `css` into a stylesheet the way shadcn does:
 * `theme` variables in `@theme inline`, `light` in `:root`, `dark` in `.dark`,
 * then `css` (at-rules and selectors, nested). An existing declaration is
 * updated in place, so merging twice changes nothing.
 */
export function mergeCss(
    text: string,
    item: Pick<RegistryItem, "css" | "cssVars">,
): string {
    const rules: Record<string, unknown> = {};
    const vars = item.cssVars;
    const prefixed = (values: Record<string, string>) =>
        Object.fromEntries(
            Object.entries(values).map(([key, value]) => [
                key.startsWith("--") ? key : `--${key}`,
                value,
            ]),
        );
    if (vars?.theme) rules["@theme inline"] = prefixed(vars.theme);
    if (vars?.light) rules[":root"] = prefixed(vars.light);
    if (vars?.dark) rules[".dark"] = prefixed(vars.dark);
    let result = apply(text, { from: 0, to: text.length, depth: 0 }, rules);
    if (item.css)
        result = apply(
            result,
            { from: 0, to: result.length, depth: 0 },
            item.css,
        );
    return result;
}

/** Whether an item has CSS to merge. */
export function hasCss(item: Pick<RegistryItem, "css" | "cssVars">): boolean {
    const vars = item.cssVars;
    return Boolean(
        (item.css && Object.keys(item.css).length > 0) ||
            (vars && (vars.theme || vars.light || vars.dark)),
    );
}
