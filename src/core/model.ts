export interface MediaPart {
    content_type?: string;
    asset_pointer?: string;
    audio_asset_pointer?: string | MediaPart;
    mime_type?: string;
    size_bytes?: number;
    width?: number;
    height?: number;
    text?: string;
    [field: string]: unknown;
}

export interface Attachment {
    name: string;
    id?: string;
    path?: string;
    asset_pointer?: string;
    mime_type?: string;
    size?: number;
    width?: number;
    height?: number;
}

export interface Message {
    id: string;
    author: { role: string; name?: string | null };
    content: {
        content_type: string;
        parts?: (string | MediaPart)[];
        text?: string;
        language?: string;
        content?: string;
        thoughts?: { summary?: string; content?: string }[];
        [field: string]: unknown;
    };
    create_time?: number | null;
    channel?: string | null;
    recipient?: string | null;
    metadata?: {
        message_type?: string;
        branching_from_conversation_id?: string;
        is_visually_hidden_from_conversation?: boolean;
        is_thinking_preamble_message?: boolean;
        command?: string;
        model_dil_v2?: { fallbackMarkdown?: string };
        attachments?: Attachment[];
        aggregate_result?: { messages?: { image_url?: string }[] };
        content_references?: { type: string; matched_text?: string; name?: string }[];
    };
}

export interface Entry {
    parent: string | null;
    children: string[];
    message: Message | null;
}

export interface Conversation {
    conversation_id?: string;
    id?: string;
    title?: string | null;
    create_time?: number | null;
    current_node?: string;
    mapping: Record<string, Entry>;
}

export interface Raw {
    inputPath: string;
    members: Set<string>;
    conversations: Record<string, Conversation>;
}

export abstract class Node {
    abstract readonly kind: "root" | "request" | "reply";

    constructor(public readonly children: MessageNode[] = []) {}
}

export class Root extends Node {
    readonly kind = "root";

    constructor(public readonly conversationIds: ReadonlySet<string>, children: MessageNode[] = []) {
        super(children);
    }
}

export abstract class MessageNode extends Node {
    abstract readonly kind: "request" | "reply";

    constructor(public readonly messages: Record<string, string[]>, children: MessageNode[] = []) {
        super(children);
    }
}

export class Request extends MessageNode {
    readonly kind = "request";
}

export class Reply extends MessageNode {
    readonly kind = "reply";
}

export class Card {
    constructor(
        public readonly kind: Node["kind"],
        public readonly representativeId: string,
        public readonly representativeTimestamp: number | null,
        public text: string,
        public incomingLabel: "branch" | "edit" | "retry" | null = null,
        public readonly children: Card[] = [],
    ) {}
}
