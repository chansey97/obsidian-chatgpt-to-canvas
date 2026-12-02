import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import test from "node:test";
import { conversation, tempDirectory } from "./fixtures.js";

const cli = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
const run = (args, options) => spawnSync(process.execPath, [cli, ...args], { encoding: "utf8", ...options });

test("prints English help and package version and returns an error for invalid arguments", () => {
    const help = run(["--help"]);
    assert.equal(help.status, 0);
    assert.match(help.stdout, /^Usage: chatgpt-to-ob-canvas INPUT/);
    assert.match(help.stdout, /--vault-prefix/);
    assert.match(help.stdout, /--write-log/);
    assert.equal(help.stderr, "");
    const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
    assert.equal(run(["--version"]).stdout.trim(), pkg.version);
    for (const args of [[], ["a", "b"], ["a", "--mode", "other"], ["--unknown"], ["-o"]]) {
        const result = run(args);
        assert.equal(result.status, 1);
        assert.match(result.stderr, /^Error: /);
        assert.equal(result.stdout, "");
    }
});

test("takes paths relative to the working directory, formats local time, and defaults to text mode without a log", t => {
    const cwd = tempDirectory(t);
    mkdirSync(join(cwd, "bundle"));
    const source = conversation("chat", [["U", "user"]], 0);
    writeFileSync(join(cwd, "bundle", "chat.json"), JSON.stringify(source));
    const first = run(["bundle"], { cwd, env: { ...process.env, TZ: "Asia/Shanghai" } });
    assert.equal(first.status, 0, first.stderr);
    const canvas = name => JSON.parse(readFileSync(join(cwd, name, "chatgpt-to-ob-canvas.canvas"), "utf8"));
    assert.match(canvas("output").nodes[0].text, /1\/1\/1970, 8:00:00 AM\n\n## Conversation root/);
    assert.equal(existsSync(join(cwd, "output", "chatgpt-to-ob-canvas.log")), false);
    const second = run(["bundle", "--output", "files", "--mode=file", "--vault-prefix", "Imports", "--write-log"],
        { cwd, env: { ...process.env, TZ: "UTC" } });
    assert.equal(second.status, 0, second.stderr);
    assert.equal(canvas("files").nodes[0].file, "Imports/root-chat.md");
    assert.match(readFileSync(join(cwd, "files", "root-chat.md"), "utf8"), /1\/1\/1970, 12:00:00 AM\n\n## Conversation root/);
    assert.equal(readFileSync(join(cwd, "files", "chatgpt-to-ob-canvas.log"), "utf8"), "Warnings: 0\n");
});
