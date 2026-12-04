import { MessageNode, Reply, Request, Root } from "./model.js";

function copyChildren(children: MessageNode[]): MessageNode[] {
    const result: MessageNode[] = [];
    const pending = [{ children, result }];
    while (pending.length) {
        const { children, result } = pending.pop()!;
        const index = { request: new Map<string, MessageNode[]>(), reply: new Map<string, MessageNode[]>() };
        const groups: MessageNode[][] = [];
        for (const node of children) {
            const byId = index[node.kind];
            const ids = Object.values(node.messages).flat();
            const shared = ids.find(id => byId.has(id));
            const group = shared === undefined ? [] : byId.get(shared)!;
            if (!group.length) groups.push(group);
            group.push(node);
            for (const id of ids) byId.set(id, group);
        }
        for (const group of groups) {
            const messages = Object.create(null) as MessageNode["messages"];
            for (const node of group) {
                for (const [source, ids] of Object.entries(node.messages)) messages[source] = [...ids];
            }
            const copy = group[0].kind === "request" ? new Request(messages) : new Reply(messages);
            result.push(copy);
            pending.push({ children: group.flatMap(node => node.children), result: copy.children });
        }
    }
    return result;
}

function firstRequests(root: Root): string[] {
    return root.children.map(child => Object.values(child.messages)[0][0]);
}

function mergeTree(left: Root, right: Root): Root | null {
    const firstIds = new Set(firstRequests(left));
    if (!firstRequests(right).some(id => firstIds.has(id))) return null;
    return new Root(
        new Set([...left.conversationIds, ...right.conversationIds]),
        copyChildren([...left.children, ...right.children]),
    );
}

export function merge(localRoots: readonly Root[]): Root[] {
    let roots: Root[] = [];
    for (const local of localRoots) {
        let current = new Root(new Set(local.conversationIds), copyChildren(local.children));
        const remaining: Root[] = [];
        for (const existing of roots) {
            const combined = mergeTree(current, existing);
            if (combined) current = combined;
            else remaining.push(existing);
        }
        remaining.push(current);
        roots = remaining;
    }
    return roots.sort((a, b) => {
        const first = [...a.conversationIds].sort()[0];
        const second = [...b.conversationIds].sort()[0];
        return first < second ? -1 : first > second ? 1 : 0;
    });
}
