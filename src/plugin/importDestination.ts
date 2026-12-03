import { basename, posix } from "node:path";

export const DEFAULT_SETTINGS = {
    defaultParentFolder: "Imports/ChatGPT",
    folderNamePrefixToRemove: "",
};

export type SourceKind = "zip" | "directory";

export function importFolderName(source: string, kind: SourceKind, prefixToRemove: string): string {
    const filename = basename(source);
    const name = kind === "zip" ? filename.replace(/\.zip$/i, "") : filename;
    return name.startsWith(prefixToRemove) ? name.slice(prefixToRemove.length) : name;
}

export function destinationFolder(parent: string, folderName: string): string {
    // Let the user supply a name if stripping the prefix leaves no usable child folder.
    if (!folderName || folderName === "." || folderName === "..") return "";
    const path = parent.replaceAll("\\", "/");
    return posix.join(path === "/" ? "" : path, folderName);
}
