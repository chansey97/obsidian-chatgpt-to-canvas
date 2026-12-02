import { closeSync, lstatSync, mkdirSync, openSync, readdirSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { checkRelativePath, readPackage } from "./assets.js";
import type { Raw } from "./model.js";
import type { Canvas } from "./phaseCanvas.js";

export const canvasFilename = "chatgpt-to-canvas.canvas";

export function write(raw: Raw, canvas: Canvas, files: Record<string, string>, resources: Set<string>, outputPath: string, warningLines?: string[]): void {
    const output = resolve(outputPath);
    const existing = lstatSync(output, { throwIfNoEntry: false });
    if (existing && (!existing.isDirectory() || readdirSync(output).length)) {
        throw new Error(`Output must be a new or empty directory: ${output}`);
    }
    for (const name of resources) {
        checkRelativePath(name);
        if (!raw.members.has(name)) throw new Error(`Resource is outside the input package: ${name}`);
    }
    const assets = resources.size ? readPackage(raw.inputPath, name => resources.has(name)).contents : new Map<string, Uint8Array>();
    const createdFiles: string[] = [];
    const createdDirs: string[] = [];

    function makeDirectory(path: string): void {
        const entry = lstatSync(path, { throwIfNoEntry: false });
        if (entry) {
            if (!entry.isDirectory()) throw new Error(`Expected a directory: ${path}`);
            return;
        }
        makeDirectory(dirname(path));
        mkdirSync(path);
        createdDirs.push(path);
    }

    function save(name: string, data: string | Uint8Array): void {
        checkRelativePath(name);
        if (process.platform === "win32" && name.split("/").some(part =>
            part.includes(":") || /[. ]$|^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i.test(part))) {
            throw new Error(`Cannot write this package path on Windows: ${name}`);
        }
        const path = join(output, name);
        makeDirectory(dirname(path));
        const fd = openSync(path, "wx");
        createdFiles.push(path);
        try {
            writeFileSync(fd, data);
        } finally {
            closeSync(fd);
        }
    }

    try {
        save(canvasFilename, JSON.stringify(canvas, null, 2) + "\n");
        for (const [name, text] of Object.entries(files)) save(name, text);
        for (const name of resources) {
            const bytes = assets.get(name);
            if (!bytes) throw new Error(`Resource is missing from the input package: ${name}`);
            save(name, bytes);
        }
        if (warningLines) {
            save("chatgpt-to-canvas.log", warningLines.length ? warningLines.join("\n") + "\n" : "Warnings: 0\n");
        }
    } catch (error) {
        for (const path of createdFiles.reverse()) unlinkSync(path);
        for (const path of createdDirs.reverse()) {
            try {
                rmdirSync(path);
            } catch (cleanupError) {
                // A concurrent writer may have added a file. Only remove empty directories we created.
                if ((cleanupError as NodeJS.ErrnoException).code !== "ENOTEMPTY") throw cleanupError;
            }
        }
        throw error;
    }
}
