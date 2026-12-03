import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, posix } from "node:path";
import { unzipSync } from "fflate";
import { warn, type WarningTarget } from "./diagnostics.js";
import type { Attachment, MediaPart, Message } from "./model.js";

// Package paths use forward slashes on every platform.
export function checkRelativePath(name: string): void {
    const hasDrivePrefix = /^[A-Za-z]:/.test(name);
    if (hasDrivePrefix || /[\\\0]/.test(name) || name.split("/").some(part => !part || part === "." || part === "..")) {
        throw new Error(`Expected a relative package path, received "${name}".`);
    }
}

// Index all members, but only read or inflate files needed by the current phase.
export function readPackage(inputPath: string, include: (name: string) => boolean) {
    const members = new Set<string>();
    const contents = new Map<string, Uint8Array>();

    function select(name: string): boolean {
        checkRelativePath(name);
        members.add(name);
        return include(name);
    }

    function visitDirectory(directory: string, prefix: string): void {
        for (const entry of readdirSync(directory, { withFileTypes: true })) {
            const name = prefix + entry.name;
            const path = join(directory, entry.name);
            if (entry.isDirectory()) {
                visitDirectory(path, name + "/");
            } else if (entry.isFile() && select(name)) {
                contents.set(name, readFileSync(path));
            }
        }
    }

    if (statSync(inputPath).isDirectory()) {
        visitDirectory(inputPath, "");
    } else {
        const files = unzipSync(readFileSync(inputPath), {
            filter: file => !file.name.endsWith("/") && select(file.name),
        });
        for (const [name, bytes] of Object.entries(files)) contents.set(name, bytes);
    }
    return { members, contents };
}

export interface AssetMatch {
    path?: string;
    ambiguous?: boolean;
}

const mimeTypes: Record<string, string> = {
    png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif",
    webp: "image/webp", svg: "image/svg+xml", bmp: "image/bmp", avif: "image/avif",
    tif: "image/tiff", tiff: "image/tiff", heic: "image/heic", ico: "image/x-icon",
    mp3: "audio/mpeg", wav: "audio/wav", m4a: "audio/mp4", ogg: "audio/ogg",
    flac: "audio/flac", opus: "audio/opus", aac: "audio/aac",
    pdf: "application/pdf", md: "text/markdown", txt: "text/plain", csv: "text/csv",
    json: "application/json", zip: "application/zip",
};

export function fileType(name: string): string {
    const ext = posix.extname(name).slice(1).toLowerCase();
    return Object.hasOwn(mimeTypes, ext) ? mimeTypes[ext] : ext;
}

export function pointerPath(value: string): string {
    return value.replace(/\\/g, "/").replace(/^(?:sandbox:)?\/mnt\/data\/|^(?:sediment|file-service):\/\/|^\.\//i, "");
}

export function findAsset(members: Set<string>, target: string, type = "", fileId?: string): AssetMatch {
    const path = pointerPath(target);
    function compatible(name: string): boolean {
        const actual = fileType(name);
        if (!type || type === "application/octet-stream") return true;
        if (type.endsWith("/")) return actual.startsWith(type);
        return actual === type;
    }
    if (members.has(path) && compatible(path)) return { path };
    const candidates = [...members].filter(compatible);
    const byName = path.includes("/") ? [] : candidates.filter(name => posix.basename(name) === path);
    if (byName.length === 1) return { path: byName[0] };
    const isFilePointer = /^(?:file-service|sediment):\/\//i.test(target) || /^file[-_]/i.test(path);
    const id = fileId ?? (isFilePointer ? path : undefined);
    if (id) {
        const byId = (byName.length ? byName : candidates).filter(name => {
            const base = posix.basename(name);
            return name.split("/").includes(id) || [".", "-", "_"].some(separator => base.startsWith(id + separator));
        });
        if (byId.length === 1) return { path: byId[0] };
        if (byId.length > 1) return { ambiguous: true };
    }
    return { ambiguous: byName.length > 1 };
}

interface Media {
    part: MediaPart;
    pointer: string;
    name: string;
    match: AssetMatch;
    paired: boolean;
}

export function mediaPointer(part: MediaPart): string | undefined {
    if (typeof part.asset_pointer === "string") return part.asset_pointer;
    const audio = part.audio_asset_pointer;
    return typeof audio === "string" ? audio : audio?.asset_pointer;
}

function sameImage(attachment: Attachment, media: Media): boolean {
    const { part, match, pointer } = media;
    const type = attachment.mime_type ?? fileType(attachment.name);
    return type.startsWith("image/") && type === (part.mime_type ?? fileType(match.path ?? pointer)) &&
        attachment.size != null && attachment.size === part.size_bytes &&
        attachment.width != null && attachment.width === part.width &&
        attachment.height != null && attachment.height === part.height;
}

export function resolveMedia(message: Message, source: string, members: Set<string>, warnings?: WarningTarget) {
    const { content } = message;
    const parts: (string | MediaPart)[] = content.parts ?? (mediaPointer(content) ? [content] : []);
    const media = new Map<MediaPart, Media>();
    for (const part of parts) {
        if (typeof part === "string") continue;
        const pointer = mediaPointer(part);
        if (!pointer) continue;
        let type = part.mime_type;
        if (!type && part.content_type?.includes("image")) type = "image/";
        if (!type && part.content_type?.includes("audio")) type = "audio/";
        let name = posix.basename(pointerPath(pointer));
        if (pointer.startsWith("data:")) name = type?.startsWith("audio/") ? "Audio" : "Image";
        media.set(part, { part, pointer, name, match: findAsset(members, pointer, type), paired: false });
    }
    const attachments = (message.metadata?.attachments ?? []).map(file => {
        const extensionType = fileType(file.name);
        const type = extensionType && !extensionType.includes("/") ? extensionType : file.mime_type ?? extensionType;
        const match = findAsset(members, file.path ?? file.asset_pointer ?? file.name, type, file.id);
        return { file, match, paired: false };
    });

    // Prefer the explicit path or file ID shared by the two descriptions of an upload.
    for (const attachment of attachments) {
        for (const item of media.values()) {
            const path = pointerPath(item.pointer);
            if ((item.match.path && item.match.path === attachment.match.path) ||
                path === attachment.file.id || path === attachment.file.name) {
                item.paired = true;
                attachment.paired = true;
                item.name = attachment.file.name;
                if (attachment.match.path) item.match = attachment.match;
            }
        }
    }
    const unmatched = attachments.filter(a => !a.paired && !a.match.path);
    const available = [...media.values()].filter(item => !item.paired);
    for (const attachment of unmatched) {
        const candidates = available.filter(item => sameImage(attachment.file, item));
        if (!candidates.length) continue;
        const [item] = candidates;
        if (candidates.length !== 1 || unmatched.filter(a => sameImage(a.file, item)).length !== 1) {
            attachment.match = { ambiguous: true };
        } else if (item.match.path) {
            attachment.paired = true;
            item.name = attachment.file.name;
            warn(`Conversation ${source}, message ${message.id}: matched "${item.name}" to "${item.match.path}" by image type, byte size, width and height.`, warnings);
        }
    }
    return { parts, media, attachments };
}

export const missingFileReason = "original file not included in the export";

export function assetMarkdown(match: AssetMatch, label: string, filename: string, resources: Set<string>, suffix = ""): string {
    if (!match.path) {
        const reason = match.ambiguous ? "no unique match for the original file" : missingFileReason;
        return `${filename} (${reason})`;
    }
    resources.add(match.path);
    const url = match.path.split("/").map(part =>
        encodeURIComponent(part).replace(/[()]/g, ch => ch === "(" ? "%28" : "%29")).join("/");
    const embed = fileType(match.path).startsWith("image/") ? "!" : "";
    return `${embed}[${label}](${url}${suffix})`;
}
