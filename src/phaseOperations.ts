import { MessageNode, Node, type Raw, type Root } from "./model.js";

type Branch = {
    type: "branch";
    basis: "branching_from_conversation_id";
    anchorMessageId: string;
    originConversationId: string;
};
export type Operation = Branch | { type: "edit" | "retry"; basis: string };

export function detect(raw: Raw, roots: Root[]): Map<Node, Operation> {
    const operations = new Map<Node, Operation>();
    const bySource = new Map(Object.keys(raw.conversations).map(source => [source, new Map<string, MessageNode>()]));
    const pending: Node[] = [...roots];
    while (pending.length) {
        const parent = pending.pop()!;
        for (const child of parent.children) {
            pending.push(child);
            for (const [source, ids] of Object.entries(child.messages)) {
                const index = bySource.get(source)!;
                for (const id of ids) index.set(id, child);

                const { mapping } = raw.conversations[source];
                const entry = mapping[ids[0]];
                const first = entry.message!;
                const siblings = mapping[entry.parent!].children;
                if (siblings.length < 2) continue;
                if (child.kind === "reply" && parent.kind === "request" &&
                    first.author.role === "assistant" && first.metadata?.message_type === "variant") {
                    if (siblings.some(id => id !== first.id && mapping[id].message!.author.role !== "user")) {
                        operations.set(child, { type: "retry", basis: "message_type=variant" });
                    }
                }
                if (child.kind === "request" && parent.kind !== "request" && first.create_time != null) {
                    const time = first.create_time;
                    const hasEarlierRequest = siblings.some(id => {
                        const other = mapping[id].message!;
                        return other.author.role === "user" && other.create_time != null && other.create_time < time;
                    });
                    if (hasEarlierRequest) operations.set(child, { type: "edit", basis: "create_time" });
                }
            }
        }
    }

    // Follow the source's raw edges. An anchor can be inside a grouped reply or a skipped continuation.
    for (const [source, index] of bySource) {
        const { mapping } = raw.conversations[source];
        const after = new Map<string, Branch>();
        for (const [id, { parent, message }] of Object.entries(mapping)) {
            if (!message || parent === null) continue;
            let anchor = after.get(parent);
            const node = index.get(id);
            if (anchor && node && node !== index.get(anchor.anchorMessageId) &&
                !Object.hasOwn(node.messages, anchor.originConversationId)) {
                // An edited or retried version after the fork keeps its own operation.
                if (!operations.has(node)) operations.set(node, anchor);
                anchor = undefined;
            }
            const origin = message.metadata?.branching_from_conversation_id;
            if (origin && origin !== source) {
                anchor = { type: "branch", basis: "branching_from_conversation_id", anchorMessageId: id, originConversationId: origin };
            }
            if (anchor) after.set(id, anchor);
        }
    }
    return operations;
}
