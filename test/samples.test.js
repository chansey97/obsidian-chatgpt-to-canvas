import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { unzipSync } from "fflate";
import { sample, tempDirectory } from "./fixtures.js";

const cli = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
const logName = "chatgpt-to-canvas.log";
const cases = [
    // code, cards, trees, edit/retry/branch labels, assets
    ["R01", 10, 2, [], 0],
    ["R02", 15, 1, ["edit", "edit"], 0],
    ["R03", 9, 1, ["retry", "retry"], 0],
    ["R04", 15, 1, ["branch", "branch", "branch"], 0],
    ["R05", 11, 1, ["branch", "branch", "edit"], 0],
    ["R06", 12, 1, ["branch", "edit", "retry"], 0],
    ["R07", 5, 1, [], 2],
    ["R08", 7, 1, [], 0],
    ["R09", 7, 1, ["branch"], 1],
];

for (const [code, count, trees, labels, assets] of cases) {
    test(`${code} exports equivalent text and file canvases through the CLI`, t => {
        const dir = tempDirectory(t);
        const input = sample(code);
        const zip = unzipSync(readFileSync(input));
        const extracted = join(dir, "extracted");
        for (const [name, bytes] of Object.entries(zip)) {
            if (name.endsWith("/")) continue;
            const path = join(extracted, name);
            mkdirSync(dirname(path), { recursive: true });
            writeFileSync(path, bytes);
        }

        function run(mode, inputPath) {
            const output = join(dir, mode);
            const child = spawnSync(process.execPath, [cli, inputPath, "-o", output, "--mode", mode,
                "--vault-prefix", "Imports/ChatGPT", "--write-log"], { encoding: "utf8" });
            assert.equal(child.status, 0, child.stderr);
            const warnings = child.stderr.trimEnd().split("\n").filter(Boolean);
            const expectedWarnings = { R07: 3, R08: 1 };
            assert.equal(warnings.length, expectedWarnings[code] ?? 0);
            assert.equal(readFileSync(join(output, logName), "utf8"), warnings.length ? child.stderr : "Warnings: 0\n");
            const canvas = JSON.parse(readFileSync(join(output, "chatgpt-to-canvas.canvas"), "utf8"));
            assert.equal(canvas.nodes.length, count);
            assert.equal(canvas.edges.length, count - trees);
            const resourceDir = join(output, "assets");
            const copied = existsSync(resourceDir) ? readdirSync(resourceDir) : [];
            assert.equal(copied.length, assets);
            for (const name of copied) {
                assert.deepEqual(readFileSync(join(resourceDir, name)), Buffer.from(zip[`assets/${name}`]));
            }
            const mdFiles = readdirSync(output).filter(name => name.endsWith(".md"));
            assert.equal(mdFiles.length, mode === "file" ? count : 0);
            return canvas;
        }

        const text = run("text", input);
        const file = run("file", extracted);
        assert.deepEqual(file.edges, text.edges);
        assert.deepEqual(text.edges.flatMap(e => e.label ? [e.label] : []).sort(), labels);
        const incoming = new Set(text.edges.map(e => e.toNode));
        assert.equal(incoming.size, text.edges.length);
        for (const [i, node] of text.nodes.entries()) {
            const { text: markdown, type, ...position } = node;
            const { file: path, type: fileType, ...filePosition } = file.nodes[i];
            assert.equal(type, "text");
            assert.equal(fileType, "file");
            assert.ok(path.startsWith("Imports/ChatGPT/"));
            assert.deepEqual(filePosition, position);
            assert.equal(readFileSync(join(dir, "file", basename(path)), "utf8"), markdown);
            assert.match(markdown, /^---\nsources:\n[\s\S]*?\n---\n\n\d{1,2}\/\d{1,2}\/\d{4}, \d{1,2}:\d{2}:\d{2} [AP]M\n\n## (?:Conversation root|You|ChatGPT)(?:\n|$)/);
            assert.equal(!incoming.has(node.id), markdown.includes("\n## Conversation root"));
        }
        if (code === "R02") {
            for (const version of ["v0", "v1", "v2"]) {
                const question = text.nodes.find(n => n.text.includes(`[R02-Q1-${version}]`));
                const replyId = text.edges.find(e => e.fromNode === question.id).toNode;
                const tailId = text.edges.find(e => e.fromNode === replyId).toNode;
                assert.ok(text.nodes.find(n => n.id === tailId).text.includes(`[R02-tail-${version}]`));
            }
        }
        if (code === "R05") {
            const root = text.nodes[0];
            assert.equal([...root.text.matchAll(/- conversation_id:/g)].length, 3);
            const edges = text.edges.filter(e => e.fromNode === root.id);
            assert.equal(edges.length, 2);
            for (const edge of edges) {
                const request = text.nodes.find(n => n.id === edge.toNode);
                assert.ok(request.text.includes(edge.label === "edit" ? "[R05-Q0-v1]" : "[R05-Q0-v0]"));
            }
        }
    });
}

test("R07 warnings always reach stderr and the optional log stays off by default in both modes", t => {
    const dir = tempDirectory(t);
    for (const mode of ["file", "text"]) {
        const output = join(dir, mode);
        const child = spawnSync(process.execPath, [cli, sample("R07"), "-o", output, "--mode", mode], { encoding: "utf8" });
        assert.equal(child.status, 0, child.stderr);
        assert.equal((child.stderr.match(/^WARNING: /gm) ?? []).length, 3);
        assert.equal(existsSync(join(output, logName)), false);
    }
});
