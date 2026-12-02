import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { convert } from "../dist/core/pipeline.js";
import { sample, tempDirectory } from "./fixtures.js";

test("delivers import warnings to the dialog independently of the optional log file", t => {
    const dir = tempDirectory(t);
    t.mock.method(process.stderr, "write", () => assert.fail("The dialog is the warning destination"));
    for (const writeLog of [false, true]) {
        const output = join(dir, writeLog ? "logged" : "unlogged");
        const warnings = [];
        convert(sample("R07"), output, { writeLog, onWarning: line => warnings.push(line) });
        assert.equal(warnings.length, 3);
        assert.ok(warnings.every(line => line.startsWith("WARNING: ")));
        const log = join(output, "chatgpt-to-canvas.log");
        assert.equal(existsSync(log), writeLog);
        if (writeLog) assert.equal(readFileSync(log, "utf8"), warnings.join("\n") + "\n");
    }
});
