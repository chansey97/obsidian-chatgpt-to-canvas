import assert from "node:assert/strict";
import test from "node:test";
import { Card } from "../dist/core/model.js";
import { layout } from "../dist/core/phaseLayout.js";
import { render } from "../dist/core/phaseRender.js";
import { load } from "../dist/core/phaseLoad.js";
import { buildTurns } from "../dist/core/phaseBuildTurns.js";
import { merge } from "../dist/core/phaseMerge.js";
import { detect } from "../dist/core/phaseOperations.js";
import { sample } from "./fixtures.js";

function height(text) {
    const card = new Card("reply", "A", 0, text);
    return layout([card]).get(card).height;
}

test("estimates visible Markdown, including wide characters and images, within the specified bounds", () => {
    assert.equal(height("Short"), 260);
    assert.equal(height("Long line\n".repeat(500)), 1200);
    const baseline = "a".repeat(72 * 12);
    assert.equal(height(baseline), 100 + 12 * 22);
    assert.equal(height("文".repeat(36 * 12)), height(baseline));
    assert.equal(height(`---\nsources:\n${"title\n".repeat(300)}---\n\n${baseline}`), height(baseline));
    assert.equal(height("[main](" + "x".repeat(2000) + ")"), 260);
    assert.equal(height(`${baseline}\n\n![image](a.png)`), height(baseline) + 340);
    assert.equal(height(`${baseline}\n\n> [!note]- tool - M\n> ${baseline}\n> ![hidden](x.png)`),
        height(`${baseline}\n\nTool`));
    assert.ok(height("```markdown\n![literal](x.png)\n```") < 340);
});

function sampleLayout(code) {
    const raw = load(sample(code));
    const roots = merge(buildTurns(raw));
    const { cardRoots } = render(raw, roots, detect(raw, roots));
    return { cardRoots, positions: layout(cardRoots) };
}

test("R01 lays the entire older tree to the left of the newer tree", () => {
    const { cardRoots, positions } = sampleLayout("R01");
    const [older, newer] = cardRoots;
    assert.ok(older.representativeTimestamp < newer.representativeTimestamp);
    for (const root of cardRoots) assert.equal(positions.get(root).y, 0);
    const oldX = positions.get(older).x;
    const newX = positions.get(newer).x;
    assert.equal(newX - oldX, 640 + 220);
    for (let i = 0; i < cardRoots.length; i++) {
        for (let card = cardRoots[i]; card; card = card.children[0]) assert.equal(positions.get(card).x, [oldX, newX][i]);
    }
});

test("R06 centers parents, keeps the original red subtree on the left and separates every rectangle", () => {
    const { positions } = sampleLayout("R06");
    const cards = [...positions.keys()];
    const original = cards.find(c => c.text.includes("[R06-Q1-v0]"));
    const edited = cards.find(c => c.text.includes("[R06-Q1-v1]"));
    assert.ok(positions.get(original).x < positions.get(edited).x);
    for (const [card, p] of positions) {
        if (!card.children.length) continue;
        const children = card.children.map(child => positions.get(child));
        assert.equal(p.x, Math.round((children[0].x + children.at(-1).x) / 2));
        for (const child of children) assert.equal(child.y, p.y + p.height + 140);
    }
    for (const [i, a] of [...positions.values()].entries()) {
        for (const b of [...positions.values()].slice(i + 1)) {
            if (a.y < b.y + b.height && b.y < a.y + a.height) {
                assert.ok(a.x + a.width + 80 <= b.x || b.x + b.width + 80 <= a.x);
            }
        }
    }
});
