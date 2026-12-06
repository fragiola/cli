import { basename, isAbsolute, join, normalize, relative } from "node:path";
import type { AliasDirs } from "../project/aliases.ts";

type File = {
    path: string;
    type?: string | undefined;
    target?: string | undefined;
};

/**
 * The absolute path a registry file is written to, the way shadcn places it:
 * `@ui/`, `@components/`, `@lib/` and `@hooks/` under those aliases' folders,
 * `~/` at the project root, any other target under `src/` when the project
 * has one (else the root), and a file
 * without a target by its type (`registry:ui` in the ui folder, …).
 */
export function targetPath(file: File, root: string, dirs: AliasDirs): string {
    const target = file.target;
    let path: string;
    if (target) {
        const prefixed = /^@(ui|components|lib|hooks)\/(.*)$/.exec(target);
        if (prefixed) {
            const [, alias = "", rest = ""] = prefixed;
            path = join(
                dirs[alias as "ui" | "components" | "lib" | "hooks"],
                rest,
            );
        } else if (target.startsWith("~/")) {
            path = join(root, target.slice(2));
        } else {
            // As shadcn does: a project with src/ keeps the files under it.
            path = target.startsWith("src/")
                ? join(root, target)
                : join(dirs.src, target);
        }
    } else {
        const name = basename(file.path);
        const dir =
            file.type === "registry:ui"
                ? dirs.ui
                : file.type === "registry:lib"
                  ? dirs.lib
                  : file.type === "registry:hook"
                    ? dirs.hooks
                    : dirs.components;
        path = join(dir, name);
    }
    const inside = relative(root, normalize(path));
    if (inside.startsWith("..") || isAbsolute(inside))
        throw new Error(
            `The file ${file.path} targets ${target ?? path}, outside the project. Nothing was written.`,
        );
    return normalize(path);
}
