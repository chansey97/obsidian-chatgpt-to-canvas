import assert from "node:assert/strict";
import test from "node:test";
import { load } from "../dist/core/phaseLoad.js";
import { buildTurns } from "../dist/core/phaseBuildTurns.js";
import { merge } from "../dist/core/phaseMerge.js";
import { detect } from "../dist/core/phaseOperations.js";
import { render } from "../dist/core/phaseRender.js";
import { messageMarkdown } from "../dist/core/messageMarkdown.js";
import { conversation, rawOf, sample } from "./fixtures.js";

function cards(raw, warnings) {
    const roots = merge(buildTurns(raw));
    return render(raw, roots, detect(raw, roots), warnings);
}

test("orders reply members topologically, keeps distinct equal texts, chooses the earliest source, and falls back for time", () => {
    const text = parts => ({ content: { content_type: "text", parts } });
    const a = conversation("a", [
        ["U", "user"], ["A", "assistant", "U", text(["preferred"])],
        ["T1", "tool", "A", text(["same text"])], ["T3", "tool", "T1", text(["same text"])], ["B", "assistant", "T3"],
    ], 2);
    const b = conversation("b", [
        ["U", "user"], ["H", "assistant", "U", { create_time: null }], ["A", "assistant", "H", text(["other copy"])],
        ["T2", "tool", "A"], ["B", "assistant", "T2"],
    ], 3);
    const c = conversation("c", [["U", "user"], ["H", "assistant", "U", { create_time: 0.125 }], ["A", "assistant", "H"]], null);
    a.title = 'Title with "quotes"\nand newline';
    const { cardRoots: [root] } = cards(rawOf(c, b, a));
    assert.equal(root.representativeId, "a");
    assert.match(root.text, /title: "Title with \\"quotes\\"\\nand newline"/);
    assert.ok(root.text.indexOf('"a"') < root.text.indexOf('"b"') && root.text.indexOf('"b"') < root.text.indexOf('"c"'));
    const reply = root.children[0].children[0];
    assert.equal(reply.representativeId, "H");
    assert.equal(reply.representativeTimestamp, 0.125);
    assert.match(reply.text, /## ChatGPT\n\nH\n\npreferred\n\n> \[!note\]- tool - text - T1\n> same text\n\n> \[!note\]- tool - text - T3\n> same text\n\n> \[!note\]- tool - text - T2\n> T2\n\nB$/);
    assert.doesNotMatch(reply.text, /other copy/);
});

test("sorts roots and siblings by fractional times, then ID, with missing times last", () => {
    const { cardRoots } = cards(rawOf(conversation("earlier", [
        ["B", "user", "root", { create_time: 100.2 }], ["A", "user", "root", { create_time: 100.2 }],
        ["C", "user", "root", { create_time: 100.1 }], ["X", "user", "root", { create_time: null }],
    ], 0), conversation("later", [["Y", "user"]], null)));
    assert.deepEqual(cardRoots.map(c => c.representativeId), ["earlier", "later"]);
    assert.deepEqual(cardRoots[0].children.map(c => c.representativeId), ["C", "A", "B", "X"]);
    assert.match(cardRoots[1].text, /---\n\nTime unavailable\n\n## Conversation root$/);
    assert.match(cardRoots[0].text, /---\n\n\d{1,2}\/\d{1,2}\/\d{4}, \d{1,2}:\d\d:\d\d [AP]M\n\n## Conversation root$/);
});

test("R07 pairs original names to ordered image parts and warns once for each upload", t => {
    const stderr = [];
    t.mock.method(process.stderr, "write", chunk => { stderr.push(chunk); return true; });
    const warnings = [];
    const raw = load(sample("R07"));
    const { cardRoots: [root], resources } = cards(raw, warnings);
    const [first] = root.children;
    const [next] = first.children[0].children;
    const [cat, lion] = Object.values(raw.conversations)[0].mapping[first.representativeId].message.content.parts;
    assert.ok(first.text.endsWith(`![cat.png](${cat.asset_pointer})\n\n![lion.png](${lion.asset_pointer})\n\n` +
        "[R07-Q1] 按附件上传顺序，分别用一句话描述两张图片的主要内容。不要生成新图片。"));
    assert.ok(next.text.includes(`![cat(1).png](${cat.asset_pointer})`));
    assert.deepEqual(resources, new Set([cat.asset_pointer, lion.asset_pointer]));
    assert.equal(warnings.length, 3);
    assert.deepEqual(stderr, warnings.map(line => line + "\n"));
    for (const [i, name] of ["cat.png", "lion.png", "cat(1).png"].entries()) {
        assert.ok(warnings[i].includes(name));
        assert.ok(warnings[i].includes(Object.keys(raw.conversations)[0]));
        assert.ok(warnings[i].includes((i === 2 ? next : first).representativeId));
        assert.match(warnings[i], /image type, byte size, width and height/);
    }
});

test("R08 retains public Markdown and folds extracted text, with a named notice for all three missing files", () => {
    const warnings = [];
    const { cardRoots: [root], resources } = cards(load(sample("R08")), line => warnings.push(line));
    const [q1] = root.children;
    const [q2] = q1.children[0].children;
    const [q3] = q2.children[0].children;
    assert.match(q1.text, /Essence Pattern\.pdf \(original file not included in the export\)/);
    assert.match(q2.text, /sample-note\.md \(original file not included in the export\)/);
    const target = "sandbox:/mnt/data/ctoc-r08-result.md";
    assert.equal(q3.children[0].text.split("\n").at(-1),
        `[下载 ctoc-r08-result.md](${target}) (original file not included in the export)`);
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /^WARNING: Conversation .+, message .+: original file not included in the export/);
    assert.ok(warnings[0].includes(target));
    const body = q2.children[0].text;
    assert.match(body, /^> \[L1\] # CTOC Markdown 上传样本$/m);
    assert.match(body, /^# CTOC Markdown 上传样本$/m);
    for (const block of ["- 第一项：alpha", "| 苹果 | 2 |", "$$\na^2 + b^2 = c^2\n$$", '```python\nprint("CTOC-MD-01")\n```']) {
        assert.ok(body.includes(block), block);
    }
    assert.equal(resources.size, 0);
});

test("R09 shows one delivered image, folds its tool call and labels only the branch continuation", () => {
    const { cardRoots: [root], resources } = cards(load(sample("R09")));
    const [reply] = root.children[0].children;
    assert.match(reply.text, /> \[!note\]- assistant - .* - code -/);
    assert.equal([...reply.text.matchAll(/^!\[.*\]\(assets\/.*\.png\)$/gm)].length, 1);
    assert.equal(resources.size, 1);
    assert.equal(reply.children.find(c => c.text.includes("[R09-C1]")).incomingLabel, "branch");
    assert.equal(reply.children.find(c => c.text.includes("[R09-C0-tail]")).incomingLabel, null);
});

function body(fields, files = []) {
    const message = { id: "M", author: { role: "assistant" }, content: { content_type: "text", parts: [] }, ...fields };
    const resources = new Set();
    return { text: messageMarkdown(message, "s", new Set(files), resources), resources };
}

test("honors visibility rules and quotes each line of hidden messages", () => {
    const content = { content_type: "text", parts: ["one\n\n```\ncode\n```"] };
    assert.equal(body({ content, channel: "commentary" }).text, content.parts[0]);
    for (const fields of [
        { channel: "analysis" }, { recipient: "python" }, { metadata: { is_thinking_preamble_message: true } },
        { metadata: { is_visually_hidden_from_conversation: true } }, { author: { role: "system" } },
    ]) {
        assert.match(body({ content, ...fields }).text, /^> \[!note\]- .*\n> one\n>\n> ```\n> code\n> ```$/);
    }
    assert.match(body({}).text, /> \(No content\)$/);
    assert.equal(body({ metadata: { model_dil_v2: { fallbackMarkdown: "public" } } }).text, "public");
    assert.match(body({ content: { content_type: "model_editable_context", extra: "value" } }).text, /^> \[!note\]-.*\n> ```json/);
    const part = { content_type: "image_asset_pointer", asset_pointer: "missing.png" };
    const delivery = { content: { content_type: "multimodal_text", parts: [part] }, author: { role: "tool" } };
    assert.equal(body(delivery).text, "missing.png (original file not included in the export)");
    assert.match(body({ ...delivery, author: { role: "tool", name: "file_search" } }).text, /^> \[!note\]-/);
    assert.match(body({ ...delivery, metadata: { command: "context_stuff" } }).text, /^> \[!note\]-/);
    assert.deepEqual(body({ author: { role: "tool" }, metadata: { aggregate_result: { messages: [{ image_url: "assets/out.png" }] } } }, ["assets/out.png"]),
        { text: "![out.png](assets/out.png)", resources: new Set(["assets/out.png"]) });
});

test("resolves local Markdown links, audio and ID-based attachments, preserving code and web links", () => {
    const keep = "[web](https://example.com/a_(b))";
    const literal = "[x](sandbox:/mnt/data/code.txt)";
    const prose = `${keep} \`${literal}\`\n\n~~~md\n${literal}\n~~~\n\n[report](sandbox:/mnt/data/Report%20(2).pdf)\n\n[bad](same.md) MARK`;
    const { text, resources } = body({
        content: { content_type: "multimodal_text", parts: [prose, { content_type: "audio_asset_pointer", asset_pointer: "file-service://file-123" }] },
        metadata: { attachments: [{ name: "notes.md", id: "file-abc", mime_type: "text/markdown" }],
            content_references: [{ type: "file", matched_text: "MARK", name: "source.pdf" }] },
    }, ["assets/Report (2).pdf", "a/same.md", "b/same.md", "assets/file-123.wav", "assets/file-123.png", "assets/file-abc.md"]);
    assert.ok(text.includes(`${keep} \`${literal}\`\n\n~~~md\n${literal}\n~~~`));
    assert.ok(text.includes("[report](assets/Report%20%282%29.pdf)"));
    assert.ok(text.includes("same.md (no unique match for the original file) source.pdf"));
    assert.ok(text.includes("[notes.md](assets/file-abc.md)"));
    assert.deepEqual(resources, new Set(["assets/Report (2).pdf", "assets/file-123.wav", "assets/file-abc.md"]));
});

test("image inference needs a unique pairing in both directions", t => {
    t.mock.method(process.stderr, "write", () => assert.fail("Ambiguous images should not produce an inference warning"));
    const image = name => ({ content_type: "image_asset_pointer", asset_pointer: name, size_bytes: 10, width: 2, height: 3 });
    const file = name => ({ name, mime_type: "image/png", size: 10, width: 2, height: 3 });
    for (const [parts, attachments] of [
        [[image("a.png"), image("b.png")], [file("original.png")]],
        [[image("a.png")], [file("original.png"), file("second.png")]],
    ]) {
        const { text } = body({ content: { content_type: "multimodal_text", parts }, metadata: { attachments } }, ["a.png", "b.png"]);
        for (const { name } of attachments) assert.ok(text.includes(name + " (no unique match for the original file)"));
    }
});

test("uses an explicit attachment path or file ID to distinguish identically named files", () => {
    const files = ["assets/file-A/notes.md", "assets/file-B/notes.md", "assets/image.png"];
    const result = body({ metadata: { attachments: [
        { name: "notes.md", id: "file-B", mime_type: "text/markdown" },
        { name: "Diagram.png", path: "assets/image.png", mime_type: "image/png" },
        { name: "unrelated.pdf", id: "file-A", mime_type: "application/pdf" },
    ] } }, files);
    assert.deepEqual(result.resources, new Set([files[1], files[2]]));
    assert.ok(result.text.includes("[notes.md](assets/file-B/notes.md)"));
    assert.ok(result.text.includes("![Diagram.png](assets/image.png)"));
    assert.ok(result.text.includes("unrelated.pdf (original file not included in the export)"));
});

test("copies linked files with inline-code labels, fragments and reference-style image links", () => {
    const text = [
        "[Read `notes.md`](<report/notes.md#section>)", "![Chart][chart]", "[Web][site]", "`![example][unused]`",
        "[chart]: <assets/plot one.png>", "[unused]: unused.png", "[site]: https://example.com/",
    ].join("\n\n");
    const result = body({ content: { content_type: "text", parts: [text] } },
        ["report/notes.md", "assets/plot one.png", "unused.png"]);
    assert.deepEqual(result.resources, new Set(["report/notes.md", "assets/plot one.png"]));
    assert.ok(result.text.includes("[Read `notes.md`](report/notes.md#section)"));
    assert.ok(result.text.includes("![Chart](assets/plot%20one.png)"));
    assert.ok(result.text.includes("[Web][site]"));
    assert.ok(result.text.includes("[site]: https://example.com/"));
    assert.ok(result.text.includes("`![example][unused]`"));
});

test("keeps missing inline and reference links verbatim, including their titles and definitions", () => {
    const inline = '[下载 `report.md`](<sandbox:/mnt/data/Report%20(2).md#notes> "Report")';
    const reference = "[Read the report][report]";
    const definition = '[report]: <sandbox:/mnt/data/report.md> "Original report"';
    const parts = [[inline, reference, definition].join("\n\n")];
    const message = { id: "M", author: { role: "assistant" }, content: { content_type: "text", parts } };
    const warnings = [];
    const resources = new Set();
    const text = messageMarkdown(message, "chat", new Set(), resources, line => warnings.push(line));
    const notice = " (original file not included in the export)";
    assert.equal(text, [inline + notice, reference + notice, definition].join("\n\n"));
    assert.equal(warnings.length, 2);
    assert.equal(resources.size, 0);
});
