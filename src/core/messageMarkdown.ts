import { posix } from "node:path";
import { assetMarkdown, findAsset, mediaPointer, missingFileReason, pointerPath, resolveMedia, type AssetMatch } from "./assets.js";
import { codeBlock, fallbackMarkdown, mapLinks, mapProse } from "./markdown.js";
import type { Message } from "./model.js";
import { warn, type WarningTarget } from "./diagnostics.js";

function isExplicit(message: Message, hasDelivery: boolean): boolean {
    const { author, recipient, channel, content, metadata } = message;
    if (recipient != null && recipient !== "all") return false;
    if (metadata?.is_visually_hidden_from_conversation ||
        ["user_editable_context", "model_editable_context"].includes(content.content_type)) return false;
    if (author.role === "user") return true;
    if (author.role === "tool") {
        return hasDelivery && author.name !== "file_search" && metadata?.command !== "context_stuff";
    }
    if (author.role !== "assistant" || channel === "analysis" || metadata?.is_thinking_preamble_message ||
        ["thoughts", "reasoning_recap"].includes(content.content_type)) return false;
    return content.content_type !== "text" || hasDelivery || Boolean(metadata?.model_dil_v2?.fallbackMarkdown?.trim()) ||
        Boolean(content.parts?.some(part => typeof part !== "string" || part.trim()));
}

function escapeLabel(label: string): string {
    return label.replace(/[\\[\]]/g, "\\$&");
}

export function messageMarkdown(message: Message, source: string, members: Set<string>, resources: Set<string>, warnings?: WarningTarget): string {
    const { content, metadata } = message;
    const { parts, media, attachments } = resolveMedia(message, source, members, warnings);
    const shown = new Set<string>();
    function link(match: AssetMatch, label: string, name: string, suffix = ""): string {
        if (match.path) shown.add(match.path);
        return assetMarkdown(match, label, name, resources, suffix);
    }
    function markdown(text: string): string {
        for (const { type, matched_text, name } of metadata?.content_references ?? []) {
            if (type === "file" && matched_text && name) {
                text = mapProse(text, prose => prose.replaceAll(matched_text, () => name));
            }
        }
        return mapLinks(text, (original, label, target, image) => {
            if (!target || /^(?:#|\?|\/\/)/.test(target)) return original;
            if (/^[a-z][a-z\d+.-]*:/i.test(target) && !/^(?:sandbox:|sediment:|file-service:)/i.test(target)) return original;
            const suffixAt = target.search(/[?#]/);
            const suffix = suffixAt < 0 ? "" : target.slice(suffixAt);
            let path = (suffixAt < 0 ? target : target.slice(0, suffixAt)).replace(/\\([() ])/g, "$1");
            try {
                path = decodeURIComponent(path);
            } catch {
                // A literal percent can be part of a filename.
            }
            const match = findAsset(members, path, image ? "image/" : "");
            if (!match.path && !match.ambiguous) {
                warn(`Conversation ${source}, message ${message.id}: ${missingFileReason} for link "${target}".`, warnings);
                return `${original} (${missingFileReason})`;
            }
            const name = posix.basename(pointerPath(path));
            return link(match, label || escapeLabel(name), name, suffix);
        });
    }
    const blocks: string[] = [];
    const type = content.content_type;
    const fallback = type === "text" && metadata?.model_dil_v2?.fallbackMarkdown;
    const useFallback = typeof fallback === "string" && Boolean(fallback.trim());
    if (useFallback) {
        const original = parts.filter((part): part is string => typeof part === "string").join("\n\n");
        blocks.push(markdown(fallbackMarkdown(fallback, original)));
    }
    if (type === "text" || type === "multimodal_text" || mediaPointer(content)) {
        for (const part of parts) {
            if (typeof part === "string") {
                if (!useFallback && part.trim()) blocks.push(markdown(part));
            } else {
                const item = media.get(part);
                if (item) {
                    if (useFallback && item.match.path && shown.has(item.match.path)) continue;
                    blocks.push(link(item.match, escapeLabel(item.name), item.name));
                } else if (part.content_type === "audio_transcription" && part.text) {
                    blocks.push(markdown(part.text));
                } else {
                    blocks.push(codeBlock(JSON.stringify(part, null, 2), "json"));
                }
            }
        }
    } else if (type === "code" || type === "execution_output") {
        if (content.text?.trim()) blocks.push(codeBlock(content.text, content.language === "unknown" ? "" : content.language));
    } else if (type === "reasoning_recap") {
        if (content.content) blocks.push(markdown(content.content));
    } else if (type === "thoughts") {
        for (const thought of content.thoughts ?? []) {
            if (thought.summary) blocks.push(markdown(thought.summary));
            if (thought.content) blocks.push(markdown(thought.content));
        }
    } else if (Object.keys(content).length > 1) {
        blocks.push(codeBlock(JSON.stringify(content, null, 2), "json"));
    }
    const images = (metadata?.aggregate_result?.messages ?? []).flatMap(m => m.image_url ? [m.image_url] : []);
    for (const url of images) {
        const match = findAsset(members, url, "image/");
        if (match.path && shown.has(match.path)) continue;
        const name = url.startsWith("data:") ? "Image" : posix.basename(pointerPath(url));
        blocks.push(link(match, escapeLabel(name), name));
    }
    for (const { file, match, paired } of attachments) {
        if (!paired && !(match.path && shown.has(match.path))) {
            blocks.push(link(match, escapeLabel(file.name), file.name));
        }
    }
    const body = blocks.filter(block => block.trim()).join("\n\n") || "(No content)";
    if (isExplicit(message, Boolean(media.size || attachments.length || images.length))) return body;
    const title = [message.author.role, message.author.name, message.recipient !== "all" && message.recipient, type, message.id]
        .filter(Boolean).join(" - ");
    return `> [!note]- ${title}\n` + body.split(/\r?\n/).map(line => line ? "> " + line : ">").join("\n");
}
