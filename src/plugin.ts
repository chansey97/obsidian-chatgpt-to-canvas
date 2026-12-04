import { Menu, type MenuItem, Notice, Plugin, TFolder } from "obsidian";
import { ConvertModal } from "./plugin/convertModal.js";
import { DEFAULT_SETTINGS } from "./plugin/defaults.js";
import { importFolderName, type SourceKind } from "./plugin/importDestination.js";
import { ImportSettingsTab } from "./plugin/settings.js";

const sources = [
    { id: "import-from-json-zip", label: "JSON (Zip)", kind: "zip" },
    { id: "import-from-json-unzipped", label: "JSON (Unzipped)", kind: "directory" },
] as const;

interface DesktopRemote {
    clipboard?: { writeText(text: string): void | Promise<void> };
    dialog: {
        showOpenDialog(options: {
            title: string;
            properties: ("openFile" | "openDirectory")[];
            filters?: { name: string; extensions: string[] }[];
        }): Promise<{ canceled: boolean; filePaths: string[] }>;
    };
}

export default class ChatGPTToCanvas extends Plugin {
    settings = { ...DEFAULT_SETTINGS };

    async onload(): Promise<void> {
        Object.assign(this.settings, await this.loadData());
        this.addSettingTab(new ImportSettingsTab(this.app, this));

        for (const source of sources) {
            this.addCommand({
                id: source.id,
                name: `Import from ${source.label}`,
                callback: () => this.chooseSource(source.kind),
            });
        }
        this.registerEvent(this.app.workspace.on("file-menu", (menu, file) => {
            if (!(file instanceof TFolder)) return;
            menu.addItem(item => {
                item.setTitle(this.manifest.name);
                // The desktop menu implements setSubmenu(), which is absent from the published SDK types.
                const submenu = (item as MenuItem & { setSubmenu(): Menu }).setSubmenu();
                for (const source of sources) {
                    submenu.addItem(action => action.setTitle(`Import From ${source.label}`)
                        .onClick(() => this.chooseSource(source.kind, file.path)));
                }
            });
        }));
    }

    private async chooseSource(kind: SourceKind, parent = this.settings.defaultParentFolder.trim()): Promise<void> {
        try {
            const desktop = window as Window & { electron?: { remote?: DesktopRemote } };
            const remote = desktop.electron?.remote ?? (require("@electron/remote") as DesktopRemote);
            const result = await remote.dialog.showOpenDialog(kind === "zip" ? {
                title: "Import from JSON (Zip)",
                properties: ["openFile"],
                filters: [{ name: "ZIP archives", extensions: ["zip"] }],
            } : {
                title: "Import from JSON (Unzipped)",
                properties: ["openDirectory"],
            });
            const [source] = result.filePaths;
            if (result.canceled || !source) return;
            const folderName = importFolderName(source, kind, this.settings.folderNamePrefixToRemove);
            const writeClipboard = (text: string) => (remote.clipboard ?? window.navigator.clipboard).writeText(text);
            new ConvertModal(this.app, source, folderName, parent, this.settings, writeClipboard).open();
        } catch (error) {
            console.error(error);
            new Notice("Could not open the import dialog. See the developer console for details.");
        }
    }
}
