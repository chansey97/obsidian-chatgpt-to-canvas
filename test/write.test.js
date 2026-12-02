import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { strToU8, zipSync } from "fflate";
import { write } from "../dist/phaseWrite.js";
import { tempDirectory } from "./fixtures.js";

const canvas = { nodes: [], edges: [] };
const logName = "chatgpt-to-ob-canvas.log";

test("checks whether a referenced ZIP asset can be written with its original name", t => {
    const dir = tempDirectory(t);
    const path = "assets/notes-08:57.txt";
    const zip = join(dir, "export.zip");
    writeFileSync(zip, zipSync({ [path]: strToU8("notes") }));
    const raw = { inputPath: zip, members: new Set([path]), conversations: {} };
    const output = join(dir, "out");
    const copy = () => write(raw, canvas, {}, new Set([path]), output);
    if (process.platform === "win32") {
        assert.throws(copy, /Cannot write this package path on Windows/);
        assert.equal(existsSync(output), false);
    } else {
        copy();
        assert.equal(readFileSync(join(output, path), "utf8"), "notes");
    }
});

test("writes UTF-8, copies only referenced members, and preserves warning lines including repeats", t => {
    const input = tempDirectory(t);
    mkdirSync(join(input, "assets", "deep"), { recursive: true });
    const path = "assets/deep/图.png";
    const bytes = Buffer.from([137, 80, 78, 71]);
    writeFileSync(join(input, path), bytes);
    writeFileSync(join(input, "unused.txt"), "unused");
    const raw = { inputPath: input, members: new Set([path, "unused.txt"]), conversations: {} };
    const dir = join(input, "out");
    const warnings = ["WARNING: repeated", "WARNING: middle", "WARNING: repeated"];
    write(raw, canvas, { "request-X.md": "中文" }, new Set([path]), dir, warnings);
    assert.deepEqual(JSON.parse(readFileSync(join(dir, "chatgpt-to-ob-canvas.canvas"), "utf8")), canvas);
    assert.equal(readFileSync(join(dir, "request-X.md"), "utf8"), "中文");
    assert.deepEqual(readFileSync(join(dir, path)), bytes);
    assert.equal(readFileSync(join(dir, logName), "utf8"), warnings.join("\n") + "\n");
    assert.equal(existsSync(join(dir, "unused.txt")), false);
});

test("rolls back all files on a late write failure and restores the original output state", t => {
    const input = tempDirectory(t);
    writeFileSync(join(input, logName), "input member");
    const raw = { inputPath: input, members: new Set([logName]), conversations: {} };
    for (const existing of [true, false]) {
        const dir = join(input, existing ? "existing" : "new");
        if (existing) mkdirSync(dir);
        assert.throws(() => write(raw, canvas, { "request-X.md": "question" }, new Set([logName]), dir, []), /EEXIST/);
        assert.equal(existsSync(dir), existing);
        if (existing) assert.deepEqual(readdirSync(dir), []);
        assert.equal(readFileSync(join(input, logName), "utf8"), "input member");
    }
});

test("protects nonempty output and limits resource writes to registered package members", t => {
    const dir = tempDirectory(t);
    const kept = join(dir, "keep");
    writeFileSync(kept, "unchanged");
    const raw = { inputPath: dir, members: new Set(), conversations: {} };
    assert.throws(() => write(raw, canvas, {}, new Set(), dir), /new or empty/);
    assert.equal(readFileSync(kept, "utf8"), "unchanged");
    const output = join(dir, "out");
    assert.throws(() => write(raw, canvas, {}, new Set(["other.bin"]), output), /outside the input package/);
    assert.throws(() => write(raw, canvas, {}, new Set(["../outside"]), output), /relative package path/);
    raw.members.add("vanished.png");
    assert.throws(() => write(raw, canvas, {}, new Set(["vanished.png"]), output), /missing from the input package/);
    assert.equal(existsSync(output), false);
});
