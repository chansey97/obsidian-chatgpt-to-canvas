import { readPackage } from "./assets.js";
import type { Conversation, Raw } from "./model.js";

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function load(inputPath: string): Raw {
    const { members, contents } = readPackage(inputPath, name => !name.includes("/") && /\.json$/i.test(name));
    if (!contents.size) throw new Error("No conversation JSON files found at the package root.");

    const conversations = Object.create(null) as Raw["conversations"];
    for (const [name, bytes] of contents) {
        let data: unknown;
        try {
            data = JSON.parse(new TextDecoder().decode(bytes));
        } catch {
            throw new Error(`Invalid JSON in "${name}".`);
        }
        if (Array.isArray(data)) {
            if (data.length !== 1) throw new Error(`Expected one conversation in "${name}".`);
            data = data[0];
        }
        const conversation = isRecord(data) ? data : undefined;
        const id = conversation?.conversation_id ?? conversation?.id;
        if (typeof id !== "string" || !id || !isRecord(conversation?.mapping)) {
            throw new Error(`Missing conversation ID or mapping in "${name}".`);
        }
        if (Object.hasOwn(conversations, id)) throw new Error(`Duplicate conversation ID: ${id}`);
        conversations[id] = data as Conversation;
    }
    return { inputPath, members, conversations };
}
