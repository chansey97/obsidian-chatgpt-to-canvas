import { Card, MessageNode, Node, Root, type Raw } from "./model.js";
import { messageMarkdown } from "./messageMarkdown.js";
import type { WarningTarget } from "./diagnostics.js";
import type { Operation } from "./phaseOperations.js";

function compareTime(a: number | null | undefined, b: number | null | undefined, idA: string, idB: string): number {
    return ((a ?? Infinity) - (b ?? Infinity)) || (idA < idB ? -1 : idA > idB ? 1 : 0);
}

interface Member {
    id: string;
    sources: string[];
    rank: number;
    next: Set<Member>;
    incoming: number;
}

function orderedMembers(node: MessageNode, sources: string[]): Member[] {
    const members = new Map<string, Member>();
    for (const source of sources) {
        let previous: Member | undefined;
        for (const id of node.messages[source]) {
            let member = members.get(id);
            if (!member) {
                member = { id, sources: [], rank: members.size, next: new Set(), incoming: 0 };
                members.set(id, member);
            }
            member.sources.push(source);
            if (previous && !previous.next.has(member)) {
                previous.next.add(member);
                member.incoming++;
            }
            previous = member;
        }
    }

    const ready = [...members.values()].filter(member => !member.incoming);
    const ordered: Member[] = [];
    while (ready.length) {
        // Among eligible messages, use the one registered first, including newly eligible messages.
        if (ready.length > 1) ready.sort((a, b) => b.rank - a.rank);
        const member = ready.pop()!;
        ordered.push(member);
        for (const next of member.next) {
            if (--next.incoming === 0) ready.push(next);
        }
    }
    if (ordered.length !== members.size) throw new Error(`Inconsistent message order in conversations ${sources.join(", ")}.`);
    return ordered;
}

function localTime(seconds: number | null): string {
    if (seconds === null) return "Time unavailable";
    const date = new Date(seconds * 1000);
    const day = `${date.getMonth() + 1}/${date.getDate()}/${date.getFullYear()}`;
    const hour = date.getHours();
    const minute = String(date.getMinutes()).padStart(2, "0");
    const second = String(date.getSeconds()).padStart(2, "0");
    return `${day}, ${hour % 12 || 12}:${minute}:${second} ${hour < 12 ? "AM" : "PM"}`;
}

function sortCardForest(roots: Card[]): void {
    const lists = [roots];
    while (lists.length) {
        const cards = lists.pop()!;
        cards.sort((a, b) => compareTime(a.representativeTimestamp, b.representativeTimestamp, a.representativeId, b.representativeId));
        for (const card of cards) if (card.children.length) lists.push(card.children);
    }
}

export function render(raw: Raw, roots: Root[], operations: Map<Node, Operation>, warnings?: WarningTarget) {
    const { conversations } = raw;
    const resources = new Set<string>();
    const cardRoots: Card[] = [];
    const pending: { node: Root | MessageNode; cards: Card[] }[] =
        roots.slice().reverse().map(node => ({ node, cards: cardRoots }));
    while (pending.length) {
        const { node, cards } = pending.pop()!;
        const sources = node instanceof Root ? [...node.conversationIds] : Object.keys(node.messages);
        sources.sort((a, b) => compareTime(conversations[a].create_time, conversations[b].create_time, a, b));
        const yaml = ["---", "sources:"];
        for (const source of sources) {
            yaml.push(`  - conversation_id: ${JSON.stringify(source)}`, `    title: ${JSON.stringify(conversations[source].title ?? "")}`);
        }
        yaml.push("---");
        let id = sources[0];
        let time = conversations[id].create_time ?? null;
        const blocks: string[] = [];
        if (node instanceof MessageNode) {
            const members = orderedMembers(node, sources);
            const first = members[0];
            id = first.id;
            time = null;
            for (const source of first.sources) {
                time = conversations[source].mapping[id].message!.create_time ?? null;
                if (time !== null) break;
            }
            for (const member of members) {
                const source = member.sources[0];
                const message = conversations[source].mapping[member.id].message!;
                blocks.push(messageMarkdown(message, source, raw.members, resources, warnings));
            }
        }
        const heading = { root: "Conversation root", request: "You", reply: "ChatGPT" }[node.kind];
        const text = [yaml.join("\n"), localTime(time), "## " + heading, ...blocks].join("\n\n");
        const card = new Card(node.kind, id, time, text, operations.get(node)?.type ?? null);
        cards.push(card);
        for (let i = node.children.length - 1; i >= 0; i--) pending.push({ node: node.children[i], cards: card.children });
    }
    sortCardForest(cardRoots);
    return { cardRoots, resources };
}
