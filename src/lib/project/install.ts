import { spawn } from "node:child_process";
import type { PackageManager } from "./detect.ts";

/** Runs a package manager in the project; its output goes to stderr, never stdout. */
export type InstallRunner = (
    manager: PackageManager,
    args: string[],
    cwd: string,
) => Promise<void>;

export const runInstall: InstallRunner = (manager, args, cwd) =>
    new Promise((resolve, reject) => {
        const child = spawn(manager, args, {
            cwd,
            stdio: ["ignore", process.stderr, process.stderr],
            shell: process.platform === "win32",
        });
        child.on("error", (error) =>
            reject(
                new Error(
                    `Could not run ${manager}: ${error.message}. Install the packages by hand: ${manager} ${args.join(" ")}`,
                ),
            ),
        );
        child.on("exit", (code) =>
            code === 0
                ? resolve()
                : reject(
                      new Error(
                          `${manager} ${args.join(" ")} failed (exit code ${code}). The files are written; install the packages by hand.`,
                      ),
                  ),
        );
    });
