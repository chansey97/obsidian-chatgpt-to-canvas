import assert from "node:assert/strict";
import test from "node:test";
import { load } from "../dist/core/phaseLoad.js";
import { buildTurns } from "../dist/core/phaseBuildTurns.js";
import { conversation, rawOf, sample } from "./fixtures.js";

test("groups linear reply members and keeps every path, including consecutive user turns", () => {
    const raw = rawOf(conversation("chat", [
        ["U", "user"], ["edited", "user"], ["follow", "user", "U"],
        ["H", "assistant", "U"], ["tool", "tool", "H"], ["A", "assistant", "tool"],
        ["variant", "assistant", "U"], ["V", "user", "A"],
    ]));
    const [root] = buildTurns(raw);
    const [request, edit] = root.children;
    assert.deepEqual(root.conversationIds, new Set(["chat"]));
    assert.equal(edit.messages.chat[0], "edited");
    assert.deepEqual(request.children.map(n => n.kind), ["request", "reply", "reply"]);
    const [, reply, retry] = request.children;
    assert.deepEqual(reply.messages.chat, ["H", "tool", "A"]);
    assert.deepEqual(reply.children[0].messages.chat, ["V"]);
    assert.deepEqual(retry.messages.chat, ["variant"]);
});

test("reports one warning per mixed fork, resumes at users on skipped paths, and keeps raw parents", t => {
    const stderr = [];
    t.mock.method(process.stderr, "write", chunk => { stderr.push(chunk); return true; });
    const raw = rawOf(conversation("chat", [
        ["U", "user"], ["A", "assistant", "U"], ["direct", "user", "A"],
        ["skip1", "tool", "A"], ["skip2", "assistant", "A"], ["more", "tool", "skip1"],
        ["recovered", "user", "more"], ["next", "assistant", "recovered"],
    ]));
    const warnings = [];
    const [root] = buildTurns(raw, warnings);
    const reply = root.children[0].children[0];
    assert.deepEqual(reply.messages.chat, ["A"]);
    assert.deepEqual(reply.children.map(n => n.messages.chat[0]), ["direct", "recovered"]);
    assert.deepEqual(reply.children[1].children[0].messages.chat, ["next"]);
    assert.equal(raw.conversations.chat.mapping.recovered.parent, "more");
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /^WARNING: .*chat.*message A.*skip1.*skip2/);
    assert.deepEqual(stderr, [warnings[0] + "\n"]);
});

test("rejects a fork inside a linear reply with both diagnostic IDs", () => {
    const raw = rawOf(conversation("example", [
        ["U", "user"], ["fork", "assistant", "U"], ["T", "tool", "fork"], ["A", "assistant", "fork"],
    ]));
    assert.throws(() => buildTurns(raw), /example, message fork: .*multiple non-user/);
});

test("walks both the original and branch root formats in R05", () => {
    const roots = buildTurns(load(sample("R05")));
    assert.deepEqual(roots.map(root => root.children.length).sort(), [1, 1, 2]);
});
