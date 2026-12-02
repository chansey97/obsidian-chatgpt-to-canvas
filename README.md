# chatgpt-to-ob-canvas

把 ChatGPT Exporter 的 OpenAI Official Format JSON 导出包转换成 Obsidian Canvas。每次读取一个 ZIP 或它的解压目录。聊天的公共历史只显示一次，每个提问和回复各占一张卡。连线上的 `edit`、`retry` 和 `branch` 分别表示编辑提问、重新生成回复和创建分支。

## 安装和运行

安装 Node.js 22 或更高版本，在项目根目录运行以下命令。

```sh
npm install
npm run build
node dist/cli.js export.zip -o output
```

运行 `npm link` 后可以直接使用 `chatgpt-to-ob-canvas` 命令。`--help` 显示用法，`--version` 显示版本号。

## 在 Obsidian 中打开

默认的 `text` 模式将 Markdown 嵌入卡片。把 `output` 中的 Canvas 和资源目录一起放入 Vault，再打开 `chatgpt-to-ob-canvas.canvas`。从 `Conversation root` 入口卡向下阅读，展开折叠块可以查看该轮的工具调用、思考和上下文。

如果希望在 Obsidian 中单独编辑每张卡片的 Markdown，使用 `file` 模式。例如，准备把导出结果放在 Vault 的 `Imports/ChatGPT` 目录时，运行以下命令。

```sh
chatgpt-to-ob-canvas extracted-directory -o output-file --mode file --vault-prefix Imports/ChatGPT
```

把 `output-file` **里面的所有文件和目录**放入 Vault 的 `Imports/ChatGPT`。如果放在 Vault 根目录，省略 `--vault-prefix`。两种模式都需要一个新目录或空目录作为输出位置。

## 图片、附件和警告

在 ChatGPT Exporter 中将图片设为独立文件。转换在本地运行，只复制卡片实际引用的包内资源。同一张图片可以在多轮提问中显示，输出目录中只保存一份。导出包缺少附件时，卡片会保留原文件名并注明原因。

警告会立即写入标准错误流。在任一模式下加上 `--write-log`，成功后可以在 Canvas 旁的 `chatgpt-to-ob-canvas.log` 查看相同的警告。转录中的时间使用运行转换时的系统本地时区。

## 运行测试

```sh
npm test
```

测试会先编译 TypeScript，再通过 Node.js 内置测试运行器检查各阶段及 R01 至 R09 的真实样本。样本的预期结果见 [SAMPLE_SPEC.md](SAMPLE_SPEC.md)。
