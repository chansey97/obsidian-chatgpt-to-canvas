import assert from "node:assert/strict";
import { join } from "node:path";
import test from "node:test";
import { DEFAULT_SETTINGS } from "../src/plugin/defaults.ts";
import { destinationFolder, importFolderName } from "../src/plugin/importDestination.ts";

test("default imports keep the source name, use text cards and leave the log off", () => {
    assert.deepEqual(DEFAULT_SETTINGS, {
        defaultParentFolder: "Imports/ChatGPT",
        folderNamePrefixToRemove: "",
        defaultCardFormat: "text",
        defaultWriteLog: false,
    });
    const source = join("exports", "chatgpt-export-json-session.ZIP");
    const name = importFolderName(source, "zip", DEFAULT_SETTINGS.folderNamePrefixToRemove);
    assert.equal(destinationFolder(DEFAULT_SETTINGS.defaultParentFolder, name), "Imports/ChatGPT/chatgpt-export-json-session");
});

test("strips a literal, case-sensitive prefix exactly once from the ZIP stem or directory name", () => {
    const prefix = "export[1].";
    assert.equal(importFolderName("export[1].export[1].session.zip", "zip", prefix), "export[1].session");
    assert.equal(importFolderName("export[1].session.zip", "directory", prefix), "session.zip");
    assert.equal(importFolderName("Export[1].session.zip", "zip", prefix), "Export[1].session");
    assert.equal(importFolderName("my-export[1].session.zip", "zip", prefix), "my-export[1].session");
    assert.equal(importFolderName("export1Xsession.zip", "zip", prefix), "export1Xsession");
});

test("the same shortened name follows the selected parent, including the vault root", () => {
    const source = join("chatgpt-export-json-exports", "chatgpt-export-json-session.zip");
    const name = importFolderName(source, "zip", "chatgpt-export-json-");
    assert.equal(destinationFolder("My imports\\Chats/", name), "My imports/Chats/session");
    assert.equal(destinationFolder("chatgpt-export-json-Research", name), "chatgpt-export-json-Research/session");
    assert.equal(destinationFolder("/", name), "session");
    assert.equal(destinationFolder("", name), "session");
});

test("asks for a destination when removing the prefix leaves no child folder", () => {
    for (const source of ["export.zip", "export..zip", "export...zip"]) {
        const name = importFolderName(source, "zip", "export");
        assert.equal(destinationFolder("Research", name), "");
    }
});
