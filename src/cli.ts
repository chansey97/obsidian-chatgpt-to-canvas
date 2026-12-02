#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { convert } from "./core/pipeline.js";

const help = `Usage: chatgpt-to-canvas-cli INPUT [-o OUTPUT] [--mode {text,file}] [--vault-prefix PATH] [--write-log]

Convert a ChatGPT Exporter ZIP or extracted directory to an Obsidian canvas.

  -o, --output PATH        New or empty output directory (default: output)
      --mode text|file     Embed text or create a Markdown file per card (default: text)
      --vault-prefix PATH  Vault-relative location of the output in file mode
      --write-log          Save warnings beside the canvas after a successful export
  -h, --help               Show this help
  -v, --version            Show the version`;

function main(): void {
    const { values, positionals } = parseArgs({
        allowPositionals: true,
        options: {
            output: { type: "string", short: "o", default: "output" },
            mode: { type: "string", default: "text" },
            "vault-prefix": { type: "string", default: "" },
            "write-log": { type: "boolean", default: false },
            help: { type: "boolean", short: "h" },
            version: { type: "boolean", short: "v" },
        },
    });
    if (values.help) {
        console.log(help);
        return;
    }
    if (values.version) {
        console.log(JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version);
        return;
    }
    if (positionals.length !== 1) throw new Error("Expected one input ZIP or extracted directory. See --help for usage.");
    if (values.mode !== "text" && values.mode !== "file") throw new Error('Expected --mode to be "text" or "file".');
    convert(positionals[0], values.output, { mode: values.mode, vaultPrefix: values["vault-prefix"], writeLog: values["write-log"] });
}

try {
    main();
} catch (error) {
    console.error("Error: " + (error instanceof Error ? error.message : String(error)));
    process.exitCode = 1;
}
