import { mapLinks } from "./markdown.js";
import type { Card } from "./model.js";

export interface Position {
    x: number;
    y: number;
    width: number;
    height: number;
}

const width = 640;
const horizontalGap = 220;
const verticalGap = 140;

function cardHeight(markdown: string): number {
    const body = markdown.replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, "");
    const visible: string[] = [];
    let folded = false;
    let fence = "";
    for (const line of body.split(/\r?\n/)) {
        if (folded && line.startsWith(">")) continue;
        folded = false;
        if (!fence && line.startsWith("> [!note]-")) {
            visible.push(line.slice("> [!note]-".length));
            folded = true;
            continue;
        }
        const marker = /^ {0,3}(`{3,}|~{3,})(.*)/.exec(line);
        if (marker) {
            if (!fence) fence = marker[1];
            else if (marker[1].startsWith(fence) && !marker[2].trim()) fence = "";
        }
        visible.push(line);
    }
    let images = 0;
    const text = mapLinks(visible.join("\n"), (_, label, _target, image) => {
        if (image) images++;
        return image ? "" : label;
    });
    let lines = 0;
    for (const line of text.trim().split("\n")) {
        let units = 0;
        for (const char of line) {
            units += /[\p{Script=Han}\p{Script=Hangul}\p{Script=Kana}\p{Script=Hiragana}\u3000-\u303f\uff01-\uff60]/u.test(char) ? 2 : 1;
        }
        lines += Math.max(1, Math.ceil(units / 72));
    }
    return Math.min(1200, Math.max(260, 100 + lines * 22 + images * 340));
}

export function layout(cardRoots: Card[]): Map<Card, Position> {
    const positions = new Map<Card, Position>();
    const pending = cardRoots.slice().reverse().map(card => ({ card, y: 0 }));
    let nextLeafX = 0;
    while (pending.length) {
        const { card, y } = pending.pop()!;
        const height = cardHeight(card.text);
        positions.set(card, { x: nextLeafX, y, width, height });
        if (!card.children.length) nextLeafX += width + horizontalGap;
        for (let i = card.children.length - 1; i >= 0; i--) {
            pending.push({ card: card.children[i], y: y + height + verticalGap });
        }
    }
    // Leaves occupy disjoint columns. Center each parent after both outer children have their final x.
    for (const card of [...positions.keys()].reverse()) {
        if (!card.children.length) continue;
        const first = positions.get(card.children[0])!;
        const last = positions.get(card.children.at(-1)!)!;
        positions.get(card)!.x = Math.round((first.x + last.x) / 2);
    }
    return positions;
}
