import { PluginSettingTab, type SettingDefinitionItem } from "obsidian";
import { normalizeVaultPath } from "../core/phaseCanvas.js";
import { DEFAULT_SETTINGS } from "./importDestination.js";

export class ImportSettingsTab extends PluginSettingTab {
    override getSettingDefinitions(): SettingDefinitionItem<keyof typeof DEFAULT_SETTINGS>[] {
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
        ];
    }
}
