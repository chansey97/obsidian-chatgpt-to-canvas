import { PluginSettingTab, type SettingDefinitionItem } from "obsidian";
import { normalizeVaultPath } from "../core/phaseCanvas.js";
import { CARD_FORMAT_LABELS, DEFAULT_SETTINGS, type ImportSettings } from "./defaults.js";

export class ImportSettingsTab extends PluginSettingTab {
    override getSettingDefinitions(): SettingDefinitionItem<keyof ImportSettings>[] {
        return [
            {
                name: "Default parent folder",
                desc: "Imports from the command palette start here. Leave empty to use the vault root.",
                control: {
                    type: "folder",
                    key: "defaultParentFolder",
                    defaultValue: DEFAULT_SETTINGS.defaultParentFolder,
                    includeRoot: true,
                    placeholder: "Vault root",
                    validate(value) {
                        const path = value.trim().replaceAll("\\", "/");
                        if (path === "/") return;
                        try {
                            normalizeVaultPath(path);
                        } catch {
                            return "Enter a folder path relative to the vault root.";
                        }
                    },
                },
            },
            {
                name: "Folder name prefix to remove",
                desc: "Remove this text once from the start of the new folder name. Matching is case-sensitive.",
                control: {
                    type: "text",
                    key: "folderNamePrefixToRemove",
                    defaultValue: DEFAULT_SETTINGS.folderNamePrefixToRemove,
                    placeholder: "e.g. chatgpt-export-json-",
                },
            },
            {
                name: "Default card format",
                desc: "Text Mode embeds cards in the canvas. File Mode creates a Markdown file for each card.",
                control: {
                    type: "dropdown",
                    key: "defaultCardFormat",
                    defaultValue: DEFAULT_SETTINGS.defaultCardFormat,
                    options: CARD_FORMAT_LABELS,
                },
            },
            {
                name: "Write log by default",
                desc: "Save import warnings to chatgpt-to-canvas.log alongside the canvas.",
                control: {
                    type: "toggle",
                    key: "defaultWriteLog",
                    defaultValue: DEFAULT_SETTINGS.defaultWriteLog,
                },
            },
        ];
    }
}
