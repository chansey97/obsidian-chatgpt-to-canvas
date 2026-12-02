import { readPackage } from "./assets.js";
import type { Conversation, Raw } from "./model.js";

export function load(inputPath: string): Raw {
    const { members, contents } = readPackage(inputPath, name => !name.includes("/") && /\.json$/i.test(name));
    if (!contents.size) throw new Error("No conversation JSON files found at the package root.");

    const conversations: Record<string, Conversation> = Object.create(null);
    for (const [name, bytes] of contents) {
        let data: Conversation | Conversation[];
        try {
            data = JSON.parse(new TextDecoder().decode(bytes));
        } catch {
            throw new Error(`Invalid JSON in "${name}".`);
        }
        if (Array.isArray(data) && data.length !== 1) {
            throw new Error(`Expected one conversation in "${name}".`);
        }
        const conversation = Array.isArray(data) ? data[0] : data;
        const id = conversation?.conversation_id ?? conversation?.id;
        if (typeof id !== "string" || !id || !conversation.mapping) {
            throw new Error(`Missing conversation ID or mapping in "${name}".`);
        }
        if (Object.hasOwn(conversations, id)) throw new Error(`Duplicate conversation ID: ${id}`);
        conversations[id] = conversation;
    }
    return { inputPath, members, conversations };
}
