import { posix } from "node:path";
import type { Card } from "./model.js";
import type { Position } from "./phaseLayout.js";

export type Mode = "text" | "file";
type CanvasNode = Position & { id: string } & ({ type: "text"; text: string } | { type: "file"; file: string });
interface Edge {
    id: string;
    fromNode: string;
    fromSide: "bottom";
    toNode: string;
    toSide: "top";
    toEnd: "arrow";
    label?: NonNullable<Card["incomingLabel"]>;
}
export interface Canvas {
    nodes: CanvasNode[];
    edges: Edge[];
}

export function normalizeVaultPath(prefix: string): string {
    const path = prefix.replaceAll("\\", "/");
    const normalized = posix.normalize(path).replace(/\/$/, "");
    if (path.startsWith("/") || /[:\0]/.test(path) || normalized === ".." || normalized.startsWith("../")) {
        throw new Error(`Expected a vault-relative path, received "${prefix}".`);
    }
    return normalized === "." ? "" : normalized;
}

export function build(cardRoots: Card[], positions: Map<Card, Position>, { mode, vaultPrefix = "" }: { mode: Mode; vaultPrefix?: string }) {
    const prefix = normalizeVaultPath(vaultPrefix);
    const canvas: Canvas = { nodes: [], edges: [] };
    const files: Record<string, string> = {};
    const canvasIds = new Map<Card, string>();
    const pending: { card: Card; parent?: Card }[] = cardRoots.slice().reverse().map(card => ({ card }));
    while (pending.length) {
        const { card, parent } = pending.pop()!;
        const id = `card-${canvasIds.size + 1}`;
        canvasIds.set(card, id);
        const position = positions.get(card)!;
        if (mode === "text") {
            canvas.nodes.push({ id, type: "text", text: card.text, ...position });
        } else {
            if (/[\\/:\0]/.test(card.representativeId)) throw new Error(`Cannot use ID "${card.representativeId}" in a Markdown filename.`);
            const filename = `${card.kind}-${card.representativeId}.md`;
            if (Object.hasOwn(files, filename)) throw new Error(`Duplicate Markdown filename: ${filename}`);
            files[filename] = card.text;
            canvas.nodes.push({ id, type: "file", file: prefix ? `${prefix}/${filename}` : filename, ...position });
        }
        if (parent) {
            const fromNode = canvasIds.get(parent)!;
            const edge: Edge = { id: `edge:${fromNode}:${id}`, fromNode, fromSide: "bottom", toNode: id, toSide: "top", toEnd: "arrow" };
            if (card.incomingLabel) edge.label = card.incomingLabel;
            canvas.edges.push(edge);
        }
        for (let i = card.children.length - 1; i >= 0; i--) pending.push({ card: card.children[i], parent: card });
    }
    return { canvas, files };
}
