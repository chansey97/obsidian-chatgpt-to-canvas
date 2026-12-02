import assert from "node:assert/strict";
import test from "node:test";
import { Reply, Request, Root } from "../dist/core/model.js";
import { load } from "../dist/core/phaseLoad.js";
import { buildTurns } from "../dist/core/phaseBuildTurns.js";
import { merge } from "../dist/core/phaseMerge.js";
import { sample } from "./fixtures.js";

test("keeps independent R01 conversations even when the prompt and answer match", () => {
    const roots = merge(buildTurns(load(sample("R01"))));
    assert.equal(roots.length, 2);
    assert.notEqual(Object.values(roots[0].children[0].messages)[0][0], Object.values(roots[1].children[0].messages)[0][0]);
});

test("R05's original conversation bridges two previously unrelated branch roots in every input order", () => {
    const locals = buildTurns(load(sample("R05")));
    for (const first of locals) {
        for (const second of locals.filter(root => root !== first)) {
            const third = locals.find(root => root !== first && root !== second);
            const forest = merge([first, second, third]);
            assert.equal(forest.length, 1);
            const [root] = forest;
            assert.equal(root.conversationIds.size, 3);
            assert.equal(root.children.length, 2);
            assert.deepEqual(root.children.map(n => Object.keys(n.messages).length), [2, 2]);
        }
    }
});

test("merges replies with different first members and copies each original sequence and subtree", () => {
    const a = new Root(new Set(["a"]), [new Request({ a: ["U"] }, [new Reply({ a: ["H", "A", "T"] })])]);
    const b = new Root(new Set(["b"]), [new Request({ b: ["U"] }, [
        new Reply({ b: ["A"] }, [new Request({ b: ["V"] })]), new Reply({ b: ["other"] }),
    ])]);
    for (const order of [[a, b], [b, a]]) {
        const [root] = merge(order);
        assert.notEqual(root, a);
        assert.notEqual(root.conversationIds, a.conversationIds);
        const [request] = root.children;
        assert.equal(request.children.length, 2);
        const reply = request.children.find(node => node.messages.a);
        assert.deepEqual({ ...reply.messages }, { a: ["H", "A", "T"], b: ["A"] });
        assert.notEqual(reply.messages.a, a.children[0].children[0].messages.a);
        assert.notEqual(reply.children[0], b.children[0].children[0].children[0]);
        assert.deepEqual(reply.children[0].messages.b, ["V"]);
        assert.notEqual(request.children.find(node => !node.messages.a), b.children[0].children[1]);
    }
    assert.equal(a.children[0].children[0].children.length, 0);
});

test("does not match descendants across unmatched parents", () => {
    const tree = (s, reply) => new Root(new Set([s]), [
        new Request({ [s]: ["U"] }, [new Reply({ [s]: [reply] }, [new Request({ [s]: ["same"] })])]),
    ]);
    const [root] = merge([tree("a", "first"), tree("b", "second")]);
    const [first, second] = root.children[0].children;
    assert.notEqual(first.children[0], second.children[0]);
    assert.equal(Object.keys(first.children[0].messages).length, 1);
});
