import { Command } from "commander";
import { addCommand } from "./commands/add.ts";
import { mcpCommand } from "./commands/mcp.ts";
import { pkg } from "./lib/package.ts";

/** Builds the `fragiola` program. Subcommands are registered here. */
export function createProgram(): Command {
    const program = new Command()
        .name("fragiola")
        .description(
            "The Fragiola CLI. Gives AI agents Fragiola UI (source components) and the Fragiola libraries (npm packages) through an MCP server, and adds Fragiola UI items to Angular, Vue and React projects.",
        )
        .version(pkg.version, "-v, --version", "print the version")
        .enablePositionalOptions();

    program.addCommand(mcpCommand());
    program.addCommand(addCommand());

    return program;
}
