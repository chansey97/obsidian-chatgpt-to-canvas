import assert from "node:assert/strict";
import test from "node:test";
import { load } from "../dist/core/phaseLoad.js";
import { buildTurns } from "../dist/core/phaseBuildTurns.js";
import { merge } from "../dist/core/phaseMerge.js";
import { detect } from "../dist/core/phaseOperations.js";
import { conversation, rawOf, sample } from "./fixtures.js";

function evidence(code) {
    const raw = load(sample(code));
    const roots = merge(buildTurns(raw));
    return [...detect(raw, roots)].map(([node, operation]) => {
        const [source, ids] = Object.entries(node.messages)[0];
        const text = ids.flatMap(id => raw.conversations[source].mapping[id].message.content.parts ?? []).join("");
        return { node, operation, text };
    });
}

test("R02 marks only the later prompt versions as edits", () => {
    const edits = evidence("R02");
    assert.deepEqual(edits.map(e => e.operation.type), ["edit", "edit"]);
    assert.deepEqual(edits.map(e => e.text.match(/R02-Q1-v\d/)[0]).sort(), ["R02-Q1-v1", "R02-Q1-v2"]);
});

test("R03 keeps three equal answers distinct and labels both variants", () => {
    const raw = load(sample("R03"));
    const [root] = merge(buildTurns(raw));
    const replies = root.children[0].children[0].children[0].children;
    assert.equal(replies.length, 3);
    const ops = detect(raw, [root]);
    assert.deepEqual(replies.map(r => ops.get(r)?.type), [undefined, "retry", "retry"]);
    assert.deepEqual(replies.map(r => r.children.length), [0, 0, 1]);
    for (const reply of replies) {
        const [source, ids] = Object.entries(reply.messages)[0];
        assert.equal(raw.conversations[source].mapping[ids.at(-1)].message.content.parts[0], "晴天");
    }
});

test("R04 labels the two branches at the common anchor and the nested branch", () => {
    const branches = evidence("R04");
    assert.deepEqual(branches.map(e => e.text.match(/R04-C\d/)[0]).sort(), ["R04-C1", "R04-C2", "R04-C3"]);
    assert.ok(branches.every(e => e.operation.type === "branch"));
    const at = name => branches.find(e => e.text.includes(name)).operation;
    assert.equal(at("R04-C1").anchorMessageId, at("R04-C2").anchorMessageId);
    assert.notEqual(at("R04-C1").originConversationId, at("R04-C3").originConversationId);
});

test("R05 and R06 distinguish edit, retry, branch and original continuation", () => {
    const ops = evidence("R05");
    assert.deepEqual(ops.map(e => e.operation.type).sort(), ["branch", "branch", "edit"]);
    assert.match(ops.find(e => e.operation.type === "edit").text, /R05-Q0-v1/);
    const six = evidence("R06");
    assert.equal(six.length, 3);
    assert.match(six.find(e => e.operation.type === "edit").text, /R06-Q1-v1/);
    assert.match(six.find(e => e.operation.type === "branch").text, /R06-C1/);
    assert.equal(Object.keys(six.find(e => e.operation.type === "retry").node.messages).length, 2);
});

test("requires same-source siblings, a strictly later edit time and a variant at the start of a reply", () => {
    const raw = rawOf(conversation("a", [
        ["U", "user"], ["U2", "user"], ["U3", "user", "root", { create_time: null }],
        ["A", "assistant", "U"], ["B", "tool", "U"],
        ["V", "assistant", "B", { metadata: { message_type: "variant" } }],
    ]), conversation("b", [
        ["U", "user"], ["C", "assistant", "U", { metadata: { message_type: "variant" } }],
    ]));
    assert.equal(detect(raw, merge(buildTurns(raw))).size, 0);
});

test("follows the actual raw continuation of a branch anchor inside a reply", () => {
    const raw = rawOf(conversation("a", [
        ["U", "user"], ["I", "tool", "U"], ["S", "assistant", "I"], ["original", "user", "S"],
    ]), conversation("b", [
        ["U", "user"], ["I", "tool", "U", { metadata: { branching_from_conversation_id: "a" } }],
        ["new", "user", "I"],
    ]));
    const [[node, op]] = detect(raw, merge(buildTurns(raw)));
    assert.deepEqual(node.messages.b, ["new"]);
    assert.deepEqual(op, { type: "branch", basis: "branching_from_conversation_id", anchorMessageId: "I", originConversationId: "a" });
});
