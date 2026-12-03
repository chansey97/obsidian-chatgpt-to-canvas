import type { Mode } from "../core/phaseCanvas.js";

export const CARD_FORMAT_LABELS: Record<Mode, string> = {
    text: "Text Mode",
    file: "File Mode",
};

export interface ImportSettings {
    defaultParentFolder: string;
    folderNamePrefixToRemove: string;
    defaultCardFormat: Mode;
    defaultWriteLog: boolean;
}

export const DEFAULT_SETTINGS: ImportSettings = {
    defaultParentFolder: "Imports/ChatGPT",
    folderNamePrefixToRemove: "",
    defaultCardFormat: "text",
    defaultWriteLog: false,
};
