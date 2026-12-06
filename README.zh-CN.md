# ChatGPT to Canvas

[English](./README.md) | **简体中文**

ChatGPT to Canvas 是一款 Obsidian 插件，可以将 ChatGPT Exporter 导出的聊天记录转换成**对话树**，展示在 Obsidian Canvas 中。从 `Conversation root` 入口卡沿着连线向下读，你可以看到同一个提问有哪些回答，以及每条分支后来聊了什么。

## 核心功能

- **合并公共历史**　原聊天和分支共享的提问与回答只显示一次。
- **标记对话操作**　连线上的 `edit` 表示编辑了提问，`retry` 表示重新生成了回答，`branch` 表示从这里创建了分支聊天。
- **显示创建时间**　每张卡片的标题上方都显示创建时间。
- **按时间排列**　较早创建的对话树在左侧。同一张父卡下的分支也从左到右按创建时间排列。
- **查看工具调用**　工具调用默认折叠。展开图像生成记录，有时可以看到 ChatGPT 页面上未显示的 GPT Image 提示词。
- **File Mode**　选择此模式后，每张卡片都会单独保存为一个 Markdown 文件。

### 一个使用 ChatGPT 进行角色扮演的例子

左图是玩家在 ChatGPT 中探索不同剧情的过程，右图是这些对话在 Obsidian Canvas 中的样子。

<p align="center">
  <img src="./demo/demo.svg" width="45%">
  <img src="./demo/demo.png" width="45%">
</p>

## 安装

#### 从 Obsidian 插件市场安装

https://community.obsidian.md/plugins/chatgpt-to-canvas

### 手动安装

需要 Obsidian 桌面版 1.13.4 或更高版本。

1. 下载同一版本的 `main.js`、`manifest.json` 和 `styles.css`。[前往 Releases 页面](https://github.com/chansey97/obsidian-chatgpt-to-canvas/releases)
2. 在 Obsidian 中打开 **Settings → Community plugins**，在 **Installed plugins** 旁点击文件夹图标 **Open plugins folder**。
3. 在打开的目录中新建 `chatgpt-to-canvas` 文件夹，把三个文件放进去。
4. 回到 **Community plugins**，点击 **Reload plugins**，启用 **ChatGPT to Canvas**。

## 使用方法

### 下载 ChatGPT 聊天记录

1. 在浏览器中安装 [Tampermonkey 扩展](https://www.tampermonkey.net/)。
2. 通过 Tampermonkey 安装并启用 [ChatGPT Exporter 用户脚本](https://github.com/pionxzh/chatgpt-exporter)。
3. 打开 ChatGPT 网页，选择 **Export → Settings**。在 **Exporter Settings** 中，将 **Images** 设为 **Save as separate files (.zip)** 并保存。
4. 选择 **Export → Export All → Select Project**，选中要导出的项目，例如 `test-project`。点击 **Select All**，将格式设为 **JSON (ZIP)**，再点击 **Export**。

本例会下载 `chatgpt-export-json-project-test-project.zip`，其中包含所选项目的聊天记录。

### 在 Obsidian 中导入 ZIP 并生成 Canvas

1. 打开命令面板，选择 **ChatGPT to Canvas: Import from JSON (Zip)**。
   - 也可以在文件列表中右键目标父文件夹，选择 **ChatGPT to Canvas → Import From JSON (Zip)**。
2. 选择刚下载的 `chatgpt-export-json-project-test-project.zip`。
3. 在弹出的 **Convert ChatGPT to Canvas** 对话框中确认 **Destination folder**。
   - 按默认设置，从命令面板导入时，本例的目标目录为 `Imports/ChatGPT/chatgpt-export-json-project-test-project`。
   - 从右键菜单导入时，同名目录建在所选文件夹下。
   - 你可以在转换前修改这个路径。
4. 点击 **Convert**。转换完成后，在目标目录中打开 `chatgpt-to-canvas.canvas`。

## FAQ

### 如何隐藏 Canvas 卡片顶部的 YAML？

每张卡片开头的 YAML 记录了来源聊天的标题和 ID。如果希望在 Canvas 中隐藏这些信息，可以添加一个 CSS 片段。

1. 在 Obsidian 中打开 **Settings → Appearance → CSS snippets**，点击 **Open snippets folder**。
2. 新建 `canvas-hide-yaml.css`，粘贴以下代码并保存。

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

3. 回到 **CSS snippets**，点击 **Reload snippets**，启用 `canvas-hide-yaml.css`。

### 如何批量导入？

插件每次导入一个 ZIP 或解压目录。处理多个导出包时，可以用脚本逐个调用命令行工具 `chatgpt-to-canvas-cli`。

安装 Node.js 24.15.0 后，克隆仓库、编译并注册 CLI 命令。

```sh
git clone https://github.com/chansey97/obsidian-chatgpt-to-canvas.git
cd obsidian-chatgpt-to-canvas
npm install
npm run build
npm link
chatgpt-to-canvas-cli --help
```

例如，在存放 ZIP 的目录中运行以下 PowerShell 命令。每个包会写入 `output` 下以该 ZIP 命名的子目录。每个目标子目录须为空或尚未创建。

```powershell
Get-ChildItem -File -Filter '*.zip' | ForEach-Object {
    chatgpt-to-canvas-cli $_.FullName -o (Join-Path output $_.BaseName)
}
```

## 隐私与安全

- 只有在你选择导入 ZIP 导出包或解压目录时，插件才会读取 Obsidian 仓库（Vault）外的文件。
- 插件不收集遥测数据或使用情况分析数据。
- 整个导入过程均在本机完成。
