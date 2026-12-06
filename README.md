# ChatGPT to Canvas

**English** | [简体中文](./README.zh-CN.md)

ChatGPT to Canvas is an Obsidian plugin that turns chats exported by ChatGPT Exporter into **conversation trees** on an Obsidian canvas. Start at the `Conversation root` card and follow the connections down to see the different replies to a prompt and how each branch continued.

## Features

- **Shared prompts and replies** appear only once across the original chat and its branches.
- **Edge labels** show where you edited a prompt (`edit`), regenerated a reply (`retry`), or started a new chat from that point (`branch`).
- **Creation times** appear above the title of each card.
- **Chronological layout** places older conversation trees on the left. Branches from the same card also appear from left to right in creation order.
- **Tool calls** are collapsed by default. Expanding an image generation record can reveal a GPT Image prompt that was hidden in ChatGPT.
- **File Mode** saves each card as a separate Markdown file.

### A role-playing example

On the left, a player explores different storylines in ChatGPT. On the right, the same conversations appear as a tree in Obsidian Canvas.

<p align="center">
  <img src="./demo/demo.svg" alt="A player exploring alternate storylines in ChatGPT" width="45%">
  <img src="./demo/demo.png" alt="The same storylines shown as branches on an Obsidian canvas" width="45%">
</p>

## Installation

### Obsidian community plugin directory

Until the plugin is available in the community directory, use the manual installation steps below.

### Manual installation

Requires Obsidian desktop 1.15.1 or later.

1. Download `main.js`, `manifest.json`, and `styles.css` from the same release. [GitHub Releases](https://github.com/chansey97/obsidian-chatgpt-to-canvas/releases)
2. In Obsidian, open **Settings → Community plugins**. Next to **Installed plugins**, click the **Open plugins folder** icon.
3. In that directory, create a folder named `chatgpt-to-canvas` and place the three files inside it.
4. Return to **Community plugins**, click **Reload plugins**, and enable **ChatGPT to Canvas**.

## Usage

### Export your chats from ChatGPT

1. Install the Tampermonkey extension in your browser. [Tampermonkey](https://www.tampermonkey.net/)
2. Use Tampermonkey to install and enable the ChatGPT Exporter userscript. [ChatGPT Exporter](https://github.com/pionxzh/chatgpt-exporter)
3. Open ChatGPT in your browser and choose **Export → Settings**. In **Exporter Settings**, set **Images** to **Save as separate files (.zip)** and save the settings.
4. Choose **Export → Export All → Select Project** and select the project you want to export, such as `test-project`. Click **Select All**, set the format to **JSON (ZIP)**, and click **Export**.

For `test-project`, this downloads `chatgpt-export-json-project-test-project.zip` with the chats from that project.

### Import the ZIP into Obsidian

1. Open the command palette and choose **ChatGPT to Canvas: Import from JSON (Zip)**. You can also right-click the destination's parent folder in the file explorer and choose **ChatGPT to Canvas → Import From JSON (Zip)**.
2. Select the `chatgpt-export-json-project-test-project.zip` file you downloaded.
3. In the **Convert ChatGPT to Canvas** dialog, check **Destination folder**. With the default settings, importing this ZIP from the command palette creates `Imports/ChatGPT/chatgpt-export-json-project-test-project`. If you started from the context menu, the plugin creates a folder with the same name under the folder you right-clicked. You can edit the path before converting.
4. Click **Convert**. When the import finishes, open `chatgpt-to-canvas.canvas` in the destination folder.

## FAQ

### How do I hide the YAML at the top of each card?

The YAML at the start of each card records the titles and IDs of its source chats. You can hide these properties on the canvas with a CSS snippet.

1. In Obsidian, open **Settings → Appearance → CSS snippets** and click **Open snippets folder**.
2. Create `canvas-hide-yaml.css`, paste in the following CSS, and save the file.

   ```css
   /* Hide Properties when a card is unfocused or selected */
   .canvas-node {
       --metadata-display-reading: none;
   }

   /* Hide Properties in edit mode */
   .mod-inside-iframe {
       --metadata-display-editing: none;
   }
   ```

3. Return to **CSS snippets**, click **Reload snippets**, and enable `canvas-hide-yaml.css`.

### How do I import multiple exports?

The plugin imports one ZIP or extracted directory at a time. To process several exports, use a script to run `chatgpt-to-canvas-cli` once per export.

Install Node.js 24.15.0, then clone the repository, build the project, and register the CLI command.

```sh
git clone https://github.com/chansey97/obsidian-chatgpt-to-canvas.git
cd obsidian-chatgpt-to-canvas
npm install
npm run build
npm link
chatgpt-to-canvas-cli --help
```

For example, run the following PowerShell command in the directory containing your ZIP files. Each ZIP gets its own subdirectory under `output`, named after the ZIP without its extension. Each destination subdirectory must be new or empty.

```powershell
Get-ChildItem -File -Filter '*.zip' | ForEach-Object {
    chatgpt-to-canvas-cli $_.FullName -o (Join-Path output $_.BaseName)
}
```

## Privacy and Security

- The plugin accesses files outside the Obsidian vault only when the user selects an exported ZIP archive or directory for import.
- The plugin does not collect telemetry or analytics.
- The entire import runs locally on your device.
