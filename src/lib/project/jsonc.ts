/**
 * Parses JSON with comments and trailing commas (`tsconfig.json`, Angular's
 * included). Strings are kept as they are; `undefined` when it is not valid.
 */
export function parseJsonc(text: string): unknown {
    let out = "";
    let i = 0;
    while (i < text.length) {
        const char = text[i] as string;
        if (char === '"') {
            let end = i + 1;
            while (end < text.length && text[end] !== '"') {
                end += text[end] === "\\" ? 2 : 1;
            }
            out += text.slice(i, end + 1);
            i = end + 1;
        } else if (char === "/" && text[i + 1] === "/") {
            while (i < text.length && text[i] !== "\n") i++;
        } else if (char === "/" && text[i + 1] === "*") {
            const end = text.indexOf("*/", i + 2);
            i = end === -1 ? text.length : end + 2;
        } else {
            out += char;
            i++;
        }
    }
    try {
        return JSON.parse(out.replace(/,(\s*[}\]])/g, "$1"));
    } catch {
        return undefined;
    }
}
