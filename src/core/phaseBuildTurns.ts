import { warn, type WarningTarget } from "./diagnostics.js";
import { Node, Reply, Request, Root, type Raw } from "./model.js";

export function buildTurns(raw: Raw, warnings?: WarningTarget): Root[] {
    return Object.entries(raw.conversations).map(([source, { mapping }]) => {
        const start = Object.values(mapping).find(entry => entry.parent === null);
        if (!start) throw new Error(`No root entry in conversation ${source}.`);
        const root = new Root(new Set([source]));
        const pending: { id: string; parent: Node; skipping: boolean }[] = [];

        function visitChildren(ids: string[], parent: Node, skipping: boolean): void {
            for (let i = ids.length - 1; i >= 0; i--) {
                pending.push({ id: ids[i], parent, skipping });
            }
        }
        visitChildren(start.children, root, false);
        while (pending.length) {
            let { id, parent, skipping } = pending.pop()!;
            const { message, children } = mapping[id];
            if (message!.author.role === "user") {
                const request = new Request({ [source]: [id] });
                parent.children.push(request);
                visitChildren(children, request, false);
                continue;
            }

            if (!skipping) {
                if (parent instanceof Reply) {
                    parent.messages[source].push(id);
                } else {
                    const reply = new Reply({ [source]: [id] });
                    parent.children.push(reply);
                    parent = reply;
                }
                const continuations = children.filter(child => mapping[child].message!.author.role !== "user");
                if (continuations.length && continuations.length < children.length) {
                    warn(`Conversation ${source}, message ${id}: skipped non-user continuations ${continuations.join(", ")}.`, warnings);
                    skipping = true;
                } else if (continuations.length > 1) {
                    throw new Error(`Conversation ${source}, message ${id}: a reply has multiple non-user continuations.`);
                }
            }
            // In a skipped continuation, keep the last reply as parent until the next user message.
            visitChildren(children, parent, skipping);
        }
        return root;
    });
}
