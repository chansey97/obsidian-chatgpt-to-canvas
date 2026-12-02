import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const samples = fileURLToPath(new URL("../samples/", import.meta.url));

export function sample(code) {
    const filename = readdirSync(samples).find(name =>
        name.toLowerCase().includes(`-${code.toLowerCase()}-`) && name.endsWith(".zip"));
    assert.ok(filename, `Missing sample ${code}`);
    return join(samples, filename);
}

export function tempDirectory(t) {
    const dir = mkdtempSync(join(tmpdir(), "chatgpt-to-ob-canvas-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    return dir;
}

// Each row describes a message and its raw parent. Omit the parent for a first request.
export function conversation(id, rows, time = 1) {
    const mapping = { root: { parent: null, children: [], message: null } };
    for (const [messageId, role, parent = "root", fields = {}] of rows) {
        const message = {
            id: messageId, author: { role }, create_time: 1,
            content: { content_type: "text", parts: [messageId] }, ...fields,
        };
        mapping[messageId] = { parent, message, children: [] };
        mapping[parent].children.push(messageId);
    }
    return { conversation_id: id, title: id, create_time: time, mapping };
}

export function rawOf(...conversations) {
    return {
        inputPath: "", members: new Set(),
        conversations: Object.fromEntries(conversations.map(c => [c.conversation_id, c])),
    };
}
