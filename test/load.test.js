import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { strToU8, zipSync } from "fflate";
import { load } from "../dist/core/phaseLoad.js";
import { conversation, sample, tempDirectory } from "./fixtures.js";

test("loads the same raw conversations and member paths from a ZIP or directory", t => {
    const dir = tempDirectory(t);
    const a = conversation("a", [["Q", "user"]]);
    const b = { ...a, id: "b", conversation_id: undefined };
    const contents = {
        "main.json": strToU8(JSON.stringify(a)),
        "another.JSON": strToU8(JSON.stringify([b])),
        "assets/nested.json": strToU8("This is an attachment."),
    };
    const folder = join(dir, "extracted");
    mkdirSync(join(folder, "assets"), { recursive: true });
    for (const [name, bytes] of Object.entries(contents)) writeFileSync(join(folder, name), bytes);
    const zip = join(dir, "export.zip");
    writeFileSync(zip, zipSync(contents));
    for (const input of [folder, zip]) {
        const raw = load(input);
        assert.equal(raw.inputPath, input);
        assert.deepEqual(Object.keys(raw.conversations).sort(), ["a", "b"]);
        assert.deepEqual(raw.conversations.a, a);
        assert.deepEqual(raw.members, new Set(Object.keys(contents)));
    }
});

test("reads R04's four conversations and R07's image members", () => {
    assert.equal(Object.keys(load(sample("R04")).conversations).length, 4);
    assert.equal([...load(sample("R07")).members].filter(name => name.endsWith(".png")).length, 2);
});

test("reads a conversation from a ZIP member with colons in its timestamp", t => {
    const dir = tempDirectory(t);
    const name = "ChatGPT-2026-01-02T03:04:05.000Z-聊天.json";
    const chat = conversation("chat", [["Q", "user"]]);
    const zip = join(dir, "export.zip");
    writeFileSync(zip, zipSync({ [name]: strToU8(JSON.stringify(chat)) }));

    const raw = load(zip);
    assert.deepEqual(raw.members, new Set([name]));
    assert.deepEqual(raw.conversations.chat, chat);
});

test("rejects drive-qualified ZIP member names", t => {
    const zip = join(tempDirectory(t), "export.zip");
    for (const name of ["C:/chat.json", "C:chat.json"]) {
        writeFileSync(zip, zipSync({ [name]: strToU8("{}") }));
        assert.throws(() => load(zip), /Expected a relative package path/);
    }
});

test("rejects a conversation whose mapping is not a JSON object", t => {
    const dir = tempDirectory(t);
    for (const mapping of [null, [], "invalid"]) {
        writeFileSync(join(dir, "chat.json"), JSON.stringify({ id: "chat", mapping }));
        assert.throws(() => load(dir), /Missing conversation ID or mapping in "chat\.json"/);
    }
});

test("explains invalid or absent root JSON and duplicate IDs", t => {
    const dir = tempDirectory(t);
    assert.throws(() => load(dir), /No conversation JSON/);
    writeFileSync(join(dir, "bad.json"), "{");
    assert.throws(() => load(dir), /Invalid JSON in "bad.json"/);
    const json = JSON.stringify(conversation("repeated", [["Q", "user"]]));
    writeFileSync(join(dir, "bad.json"), json);
    writeFileSync(join(dir, "another.json"), json);
    assert.throws(() => load(dir), /Duplicate conversation ID: repeated/);
});
