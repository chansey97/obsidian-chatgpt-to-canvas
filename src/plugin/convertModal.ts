import { existsSync, realpathSync } from "node:fs";
import { dirname, isAbsolute, join, relative, sep } from "node:path";
import { type App, FileSystemAdapter, FuzzySuggestModal, Menu, Modal, Notice, Setting, TFolder } from "obsidian";
import { normalizeVaultPath } from "../core/phaseCanvas.js";
import { canvasFilename } from "../core/phaseWrite.js";
import { convert } from "../core/pipeline.js";

class FolderPicker extends FuzzySuggestModal<TFolder> {
    constructor(app: App, private readonly select: (folder: TFolder) => void) {
        super(app);
        this.setPlaceholder("Choose a parent folder");
    }

    getItems(): TFolder[] {
        const folders = this.app.vault.getAllFolders(false)
            .filter(folder => !folder.path.split("/").some(part => part.startsWith(".")))
            .sort((a, b) => a.path.localeCompare(b.path));
        return [this.app.vault.getRoot(), ...folders];
    }

    getItemText(folder: TFolder): string {
        return folder.isRoot() ? "Vault root (/)" : folder.path;
    }

    onChooseItem(folder: TFolder): void {
        this.select(folder);
    }
}

function resolveDestination(app: App, input: string) {
    const vaultPrefix = normalizeVaultPath(input.trim());
    if (!vaultPrefix) throw new Error("Enter a destination folder inside the vault.");
    const adapter = app.vault.adapter;
    if (!(adapter instanceof FileSystemAdapter)) throw new Error("Import requires a local desktop vault.");

    const base = realpathSync(adapter.getBasePath());
    const outputPath = join(base, vaultPrefix);
    // A vault-relative path can still pass through a folder linked outside the vault.
    let existing = outputPath;
    while (existing !== base && !existsSync(existing)) existing = dirname(existing);
    const location = relative(base, realpathSync(existing));
    if (location === ".." || location.startsWith(".." + sep) || isAbsolute(location)) {
        throw new Error("The destination folder must be inside the vault.");
    }
    return { vaultPrefix, outputPath };
}

function stackedControls(form: HTMLFormElement, title: string): HTMLElement {
    const setting = new Setting(form).setName(title);
    setting.settingEl.style.display = "block";
    setting.controlEl.style.marginBlockStart = "var(--size-4-2)";
    setting.controlEl.style.justifyContent = "flex-start";
    return setting.controlEl;
}

export class ConvertModal extends Modal {
    constructor(
        app: App,
        private readonly source: string,
        private readonly folderName: string,
        private readonly parent: string,
        private readonly writeClipboard: (text: string) => void | Promise<void>,
    ) {
        super(app);
    }

    onOpen(): void {
        this.setTitle("Convert ChatGPT to Canvas");
        const form = this.contentEl.createEl("form");
        form.style.setProperty("--setting-item-name-size", "var(--setting-group-heading-size)");
        form.style.setProperty("--setting-item-name-weight", "var(--font-normal)");
        form.style.setProperty("--checkbox-size", "var(--font-ui-small)");
        new Setting(form).setName("Source").setDesc(this.source);

        const destinationIn = (parent: string) => parent === "/" ? this.folderName : `${parent}/${this.folderName}`;
        const target = stackedControls(form, "Destination folder");
        const destination = target.createEl("input", {
            type: "text", value: destinationIn(this.parent), attr: { "aria-label": "Destination folder" },
        });
        destination.style.flex = "1";
        destination.style.minWidth = "0";
        target.createEl("button", { text: "Browse…", attr: { type: "button" } }).onclick = () => {
            new FolderPicker(this.app, folder => { destination.value = destinationIn(folder.path); }).open();
        };

        const format = stackedControls(form, "Card format");
        format.setAttrs({ role: "radiogroup", "aria-label": "Card format" });
        for (const [value, title] of [["text", "Text Mode"], ["file", "File Mode"]]) {
            const label = format.createEl("label");
            label.style.fontSize = "var(--font-ui-small)";
            const radio = label.createEl("input", { type: "radio", value, attr: { name: "mode" } });
            radio.checked = value === "text";
            label.appendText(" " + title);
        }

        const logControls = stackedControls(form, "Log");
        logControls.style.flexDirection = "column";
        logControls.style.alignItems = "flex-start";
        const label = logControls.createEl("label");
        label.style.fontSize = "var(--font-ui-small)";
        const writeLog = label.createEl("input", { type: "checkbox" });
        label.appendText(" Write Log");
        const log = this.createLog(logControls);
        const appendLog = (line: string) => {
            log.value += (log.value ? "\n" : "") + line;
            log.scrollTop = log.scrollHeight;
        };

        const buttons = form.createDiv({ cls: "modal-button-container" });
        const cancel = buttons.createEl("button", { text: "Cancel", attr: { type: "button" } });
        cancel.onclick = () => this.close();
        const submit = buttons.createEl("button", { text: "Convert", cls: "mod-cta", attr: { type: "submit" } });
        const controls = form.querySelectorAll<HTMLInputElement | HTMLButtonElement>("input, button");
        form.onsubmit = async event => {
            event.preventDefault();
            if (submit.disabled) return;
            const mode = new FormData(form).get("mode") === "file" ? "file" : "text";
            for (const control of controls) control.disabled = true;
            log.value = "";
            appendLog("Converting…");
            try {
                // Paint the running state before the shared synchronous converter starts.
                await new Promise<void>(resume => form.win.requestAnimationFrame(() => form.win.setTimeout(resume, 0)));
                if (!form.isConnected) return;
                const { vaultPrefix, outputPath } = resolveDestination(this.app, destination.value);
                convert(this.source, outputPath, { mode, vaultPrefix, writeLog: writeLog.checked, onWarning: appendLog });
                const message = `Created ${vaultPrefix}/${canvasFilename}`;
                appendLog(message);
                new Notice(message);
                cancel.textContent = "Close";
            } catch (error) {
                console.error(error);
                const message = error instanceof Error ? error.message : String(error);
                appendLog("Conversion failed. " + message);
                new Notice("Conversion failed. See the import log for details.");
                for (const control of controls) control.disabled = false;
            } finally {
                cancel.disabled = false;
            }
        };
    }

    private createLog(container: HTMLElement): HTMLTextAreaElement {
        const log = container.createEl("textarea", { attr: { readonly: "", rows: 6, "aria-label": "Log" } });
        log.style.width = "100%";
        log.style.overflowY = "auto";
        log.style.userSelect = "text";

        const selectedText = () => log.value.slice(log.selectionStart, log.selectionEnd);
        const selectAll = () => {
            log.focus();
            log.select();
        };
        const copy = async (text: string) => {
            if (!text) return;
            try {
                await this.writeClipboard(text);
            } catch (error) {
                console.error(error);
                new Notice("Could not copy the selected log text.");
            }
        };
        this.scope.register(["Mod"], "a", event => {
            if (event.target !== log) return;
            selectAll();
            return false;
        });
        this.scope.register(["Mod"], "c", event => {
            if (event.target !== log) return;
            void copy(selectedText());
            return false;
        });
        log.oncontextmenu = event => {
            event.preventDefault();
            event.stopPropagation();
            // Opening a menu can move focus. Keep the textarea selection from the right-click.
            const selection = selectedText();
            const menu = new Menu();
            menu.addItem(item => item.setTitle("Copy").setDisabled(!selection).onClick(() => copy(selection)));
            menu.addItem(item => item.setTitle("Select all").setDisabled(!log.value).onClick(selectAll));
            menu.showAtMouseEvent(event);
        };
        return log;
    }

    onClose(): void {
        this.contentEl.empty();
    }
}
