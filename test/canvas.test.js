import assert from "node:assert/strict";
import test from "node:test";
import { Card } from "../dist/core/model.js";
import { layout } from "../dist/core/phaseLayout.js";
import { build } from "../dist/core/phaseCanvas.js";

test("numbers cards in preorder and builds labeled bottom-to-top edges, including from the root", () => {
    const answer = new Card("reply", "H", 2, "Response", "retry");
    const q1 = new Card("request", "Q", 1, "Question", null, [answer]);
    const q2 = new Card("request", "E", 3, "Edited question", "edit");
    const root = new Card("root", "C", 0, "Root", null, [q1, q2]);
    const cards = [root, new Card("root", "D", 5, "Another root")];
    const positions = layout(cards);
    const text = build(cards, positions, { mode: "text" });
    const file = build(cards, positions, { mode: "file", vaultPrefix: ".\\Imports\\Chats\\" });
    assert.deepEqual(text.files, {});
    assert.deepEqual(file.canvas.edges, text.canvas.edges);
    assert.deepEqual(file.canvas.edges, [
        ["card-1", "card-2"], ["card-2", "card-3", "retry"], ["card-1", "card-4", "edit"],
    ].map(([fromNode, toNode, label]) => ({
        id: `edge:${fromNode}:${toNode}`, fromNode, toNode, fromSide: "bottom", toSide: "top",
        toEnd: "arrow", ...(label ? { label } : {}),
    })));
    const names = ["root-C.md", "request-Q.md", "reply-H.md", "request-E.md", "root-D.md"];
    assert.deepEqual(Object.keys(file.files), names);
    for (const [i, card] of [root, q1, answer, q2, cards[1]].entries()) {
        const id = `card-${i + 1}`;
        assert.deepEqual(text.canvas.nodes[i], { ...positions.get(card), id, type: "text", text: card.text });
        assert.deepEqual(file.canvas.nodes[i], { ...positions.get(card), id, type: "file", file: "Imports/Chats/" + names[i] });
        assert.equal(file.files[names[i]], card.text);
    }
    assert.deepEqual(build(cards, positions, { mode: "file" }).canvas.nodes.map(n => n.file), names);
});

test("file cards require vault-relative paths and single-component filenames", () => {
    const cards = [new Card("root", "c", 0, "")];
    const positions = layout(cards);
    for (const vaultPrefix of ["/outside", "..\\outside", "C:\\outside"]) {
        assert.throws(() => build(cards, positions, { mode: "file", vaultPrefix }), /vault-relative path/);
    }
    const invalid = [new Card("request", "../../Q", 0, "")];
    assert.throws(() => build(invalid, layout(invalid), { mode: "file" }), /Markdown filename/);
});
