# obsidian-chatgpt-to-canvas

把 ChatGPT Exporter 的 OpenAI Official Format JSON 导出包转换成 Obsidian Canvas。每次读取一个 ZIP 或它的解压目录。聊天的公共历史只显示一次，每个提问和回复各占一张卡。连线上的 `edit`、`retry` 和 `branch` 分别表示编辑提问、重新生成回复和创建分支。

Obsidian 桌面插件 **ChatGPT to Canvas** 和命令行工具 `chatgpt-to-canvas-cli` 共用同一套转换代码。

## 构建

开发和 GitHub Actions 使用 Node.js 24.15.0。在项目根目录运行以下命令。

```sh
npm ci
npm run build
```

构建会生成命令行入口 `dist/cli.js` 和仓库根目录的插件文件 `main.js`。单独构建其中一个时，使用 `npm run build:cli` 或 `npm run build:plugin`。

## 安装和使用桌面插件

1. 在 Vault 的配置目录下创建 `plugins/chatgpt-to-canvas/`。默认完整位置是 `<Vault>/.obsidian/plugins/chatgpt-to-canvas/`。
2. 将仓库根目录的 `main.js`、`manifest.json` 和 `styles.css` 复制到该目录。重新加载 Obsidian，在社区插件设置中启用 **ChatGPT to Canvas**。支持 Obsidian 桌面版 1.15.1 及以上版本。
3. 在文件列表右键目标父文件夹，展开 **ChatGPT to Canvas**，选择 **Import From JSON (Zip)** 或 **Import From JSON (Unzipped)**。也可以在命令面板搜索这两个导入命令。
4. 在系统选择器中选择导出包。转换对话框会显示来源和目标目录。例如，在 `Research` 文件夹上右键导入 `session.zip`，默认写入 `Research/session`。从命令面板导入时默认写入 `Imports/ChatGPT/session`。可以直接编辑目标，也可以用 **Browse…** 选择 Vault 根目录或其他父文件夹。
5. 确认 **Card format** 和 **Write Log** 的选项。选择 **File Mode** 可为每张卡片生成单独的 Markdown 文件，插件会自动填入卡片在 Vault 中的路径。需要保留警告时勾选 **Write Log**。点击 **Convert** 后，在目标目录中打开 `chatgpt-to-canvas.canvas`。

### 设置导入默认值

在 **Settings → Community plugins → ChatGPT to Canvas** 中可以设置导入时建议的目录、卡片格式和日志选项。这些设置保存在当前 Vault。每次打开转换对话框时会按设置预选，临时改选只影响本次导入。

- **Default parent folder** 指定从命令面板导入时使用的父目录，默认是 `Imports/ChatGPT`。留空表示 Vault 根目录。右键文件夹或点击 **Browse…** 时，所选文件夹作为父目录。
- **Folder name prefix to remove** 指定要从新文件夹名称开头移除的文字，默认为空。ZIP 先去掉 `.zip` 扩展名，解压目录直接使用目录名，再区分大小写匹配一次。例如，填入 `chatgpt-export-json-` 后，在 `Research` 上右键导入 `chatgpt-export-json-session.zip`，建议路径为 `Research/session`。如果整个名称都被移除，可以在转换对话框中填写目标目录。
- **Default card format** 可以选择 **Text Mode** 或 **File Mode**，默认是 **Text Mode**。
- **Write log by default** 默认关闭。开启后，转换对话框会预先勾选 **Write Log**，转换成功时会在 Canvas 旁写入 `chatgpt-to-canvas.log`。

## 运行本地 CLI

```sh
node dist/cli.js export.zip -o output
```

运行 `npm link` 后可以直接使用 `chatgpt-to-canvas-cli` 命令。`--help` 显示用法，`--version` 显示版本号。已有脚本可将原命令 `chatgpt-to-ob-canvas` 替换为新命令，参数用法相同。

## 在 Obsidian 中打开

默认的 `text` 模式将 Markdown 嵌入卡片。把 `output` 中的 Canvas 和资源目录一起放入 Vault，再打开 `chatgpt-to-canvas.canvas`。从 `Conversation root` 入口卡向下阅读，展开折叠块可以查看该轮的工具调用、思考和上下文。

如果希望在 Obsidian 中单独编辑每张卡片的 Markdown，使用 `file` 模式。例如，准备把导出结果放在 Vault 的 `Imports/ChatGPT` 目录时，运行以下命令。

```sh
chatgpt-to-canvas-cli extracted-directory -o output-file --mode file --vault-prefix Imports/ChatGPT
```

把 `output-file` **里面的所有文件和目录**放入 Vault 的 `Imports/ChatGPT`。如果放在 Vault 根目录，省略 `--vault-prefix`。两种模式都需要一个新目录或空目录作为输出位置。

## 图片、附件和警告

在 ChatGPT Exporter 中将图片设为独立文件。转换在本地运行，只复制卡片实际引用的包内资源。同一张图片可以在多轮提问中显示，输出目录中只保存一份。导出包缺少上传附件时，卡片会保留原文件名并注明原因。Markdown 链接指向的文件缺失时，卡片会保留完整原链接，在后面追加 `(original file not included in the export)`，并为该链接输出一条警告。

CLI 将警告写入标准错误流，插件在转换对话框的 **Log** 中显示警告。在任一模式下加上 `--write-log` 或勾选 **Write Log**，成功后可以在 Canvas 旁的 `chatgpt-to-canvas.log` 查看相同的警告。转录中的时间使用运行转换时的系统本地时区。

## 运行测试

```sh
npm test
```

测试会先构建 CLI 和插件，再通过 Node.js 内置测试运行器检查转换核心和 CLI，包括 R01 至 R09 的真实样本及带冒号的 ZIP 成员名。桌面插件的菜单、选择器和导入体验按上面的安装和使用步骤手工验收。样本的预期结果见 [SAMPLE_SPEC.md](SAMPLE_SPEC.md)。
