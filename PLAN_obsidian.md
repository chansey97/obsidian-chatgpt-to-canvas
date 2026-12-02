# obsidian-chatgpt-to-canvas 项目转换计划

在当前项目仓库的中增加 Obsidian 桌面插件。

## 1. 从当前项目开始

当前项目 chatgpt-to-ob-canvas 已经是一个完整的 **本地 CLI ** 程序，并已经能成功把 ChatGPT Exporter 导出的 JSON (ZIP) 或 解压目录转换成 Obsidian Canvas。

你的任务是重构当前项目，加入 **Obsidian 原生插件** 支持。

完成后，开发者运行一次 `npm run build`，就能得到可独立运行的 **本地 CLI** 工具 和可安装的 **Obsidian 插件**。两者调用同一份 TypeScript 核心代码。

Obsidian 插件：用户安装后可直接使用（无需额外配置 CLI Executable）。

本地 CLI 工具：需要批处理或复现问题时，可以在本地用 node 运行 CLI。

| 名称或产物 | 首版约定 |
| --- | --- |
| 项目 / 仓库名 | `obsidian-chatgpt-to-canvas` |
| 插件显示名 / 安装 ID | `ChatGPT to Canvas` / `chatgpt-to-canvas`，首版 `0.1.0` 与当前 `package.json` 版本一致 |
| 插件运行环境 | Obsidian 桌面版，`minAppVersion` 取 `1.15.1`，`isDesktopOnly` 取 `true` |
| CLI 命令 | 原 `chatgpt-to-ob-canvas` 改名为 `chatgpt-to-canvas-cli` |
| 开发与测试基线       | Node.js `v24.15.0`，本地和 GitHub Actions 使用同一版本       |

## 2. 一个核心，两个入口

把原项目中的核心模块移动到 `core`。如下是一个简单示意图：

```
\---src
    |   cli.ts
    |   plugin.ts
    |
    \---core
            assets.ts
            diagnostics.ts
            markdown.ts
            messageMarkdown.ts
            model.ts
            phaseBuildTurns.ts
            phaseCanvas.ts
            phaseLayout.ts
            phaseLoad.ts
            phaseMerge.ts
            phaseOperations.ts
            phaseRender.ts
            phaseWrite.ts
            pipeline.ts
```

其中 `core/` 为当前 chatgpt-to-ob-canvas 中的可复用的代码；`cli.ts` 为本地 CLI 入口代码；`plugin.ts` 为 Obsidian 插件代码。

Obsidian 插件代码 和 本地 CLI  均依赖 `core`。

本地 CLI 保留原行为，方便已有脚本迁移、后续复现问题及老版本对照。

注：

- 本地 CLI 版本的产物 `chatgpt-to-ob-canvas.canvas` 改成  `chatgpt-to-canvas.canvas` ；原 `chatgpt-to-ob-canvas.log` 改成  `chatgpt-to-canvas.log`
- 若 Obsidian 插件代码过于庞大，一个 `plugin.ts` 模块不够，也可以建立 `plugin/` 文件夹。

## 3. Obsidian 插件的使用体验

Obsidian 插件 ChatGPT to Canvas 安装完成后，用户有两种操作方法。

### 3.1 方法一　从左侧文件列表右键导入

1. 在 Obsidian 左侧文件列表中，用户右键一个文件夹（该文件夹将会作为存放导入结果的父文件夹），打开上下文菜单，展开 **ChatGPT to Canvas** 子菜单。
2. 选择 **Import From JSON (Zip)** 打开系统文件选择器 或 选择 **Import From JSON (Unzipped)** 打开系统目录选择器。
3. 在选择器里选中由 ChatGPT Exporter 导出的 ZIP 文件 或 其解压目录，并确认。
4. Obsidian 打开 **Convert ChatGPT to Canvas** 对话框。

### 3.2 方法二　从命令面板导入

1. 打开 Obsidian 命令面板执行对应命令。
   - **ZIP 文件**。执行 `ChatGPT to Canvas: Import from JSON (Zip)`，打开系统文件选择器。
   - **已解压的目录**。执行 `ChatGPT to Canvas: Import from JSON (Unzipped)`，打开系统目录选择器。
2. 在选择器里选中由 ChatGPT Exporter 导出的 ZIP 文件 或 其解压目录，并确认。
3. Obsidian 打开 **Convert ChatGPT to Canvas** 对话框。

两个命令分别注册为 `import-from-json-zip` 和 `import-from-json-unzipped`，显示名称中的插件名前缀由 Obsidian 自动添加。

注：Windows 和 Linux 上的 Electron 原生打开对话框每次只支持一种选择类型，每个命令直接打开对应的选择器。[Electron 文件选择器说明](https://www.electronjs.org/docs/latest/api/dialog)

### 3.3 Convert ChatGPT to Canvas 对话框

Convert ChatGPT to Canvas 对话框包含如下 5 组内容：

1. **Source ** 不可编辑 Label。表示导入的 ZIP 文件 / 解压目录的 源路径。
2. **Destination folder** 可直接编辑的 Vault 相对路径。点击 **Browse…** 列出 Vault 根目录和可见文件夹，选中目录后追加刚才的输入名。
3. **Card format** Radio Button。包含  **Text Mode** 和 **File Mode**。 默认选 **Text Mode**。
4. **Log** 一个带滚动条的不可编辑文本框 和 一个 Check Box **Write Log**。
5. **Cancel** 和 **Convert** 按钮

### 3.4 一个真实的用例

以下步骤由用户在 Obsidian 上手工操作。假设 Obsidian 插件已经安装。

1. 打开 Obsidian。

2. 右键左侧文件列表中的 `Imports/ChatGPT_2` 文件夹，在弹出的上下文菜单中，展开 **ChatGPT to Canvas**，选择 **From JSON (Zip)** 。

3. Obsidian 打开系统文件选择器。用户选择一个 ZIP 文件，如：`chatgpt-export-json-project-r02-edit-middle-3359.zip`。

4. Obsidian 打开 **Convert ChatGPT to Canvas** 对话框。**Destination folder** 自动被设为 `Imports/ChatGPT_2/chatgpt-export-json-project-r02-edit-middle-3359`。

   注：**Destination folder** 前缀默认值是 `Imports/ChatGPT` 。因此，若从命令面板执行 `ChatGPT to Canvas: Import from JSON (Zip)` 并选择相同的 ZIP 文件时，目标路径应为 `Imports/ChatGPT/chatgpt-export-json-project-r02-edit-middle-3359`。

5. 用户可进一步修改目标路径，比如：改为 `Imports/ChatGPT_2/project-r02-edit-middle-3359`（即：去掉 `chatgpt-export-json-` 头）。

6. 选择 **File Mode**。

7. 勾选 **Write Log**。

8. 点击 **Convert**。

9. 开始转换后，显示运行状态，禁用重复提交。日志显示在 **Log** 文本框中。

10. 转换成功后，在 `Imports/ChatGPT_2/project-r02-edit-middle-3359` 下会生成 `chatgpt-to-canvas.canvas` 、`chatgpt-to-canvas.log` 及其他产物。 遇到意外的 Node.js 异常，插件向用户简要提示失败，用 `console.error(error)` 把原始异常及堆栈交给 Obsidian 开发者控制台。

### 3.5 Obsidian 插件 与 CLI 参数 的对比

| Obsidian 插件          | CLI                            |
| ---------------------- | ------------------------------ |
| Source                 | INPUT                          |
| Destination folder     | `--output` 与 `--vault-prefix` |
| Text Mode 与 File Mode | `--mode`                       |
| Write Log              | `--write-log`                  |

上述 3.4 的例子，相当于执行

```
node dist/cli.js ".\samples\chatgpt-export-json-project-r02-edit-middle-3359.zip" --output "D:\notes\obsidian\main\Imports\ChatGPT_2\project-r02-edit-middle-3359" --mode file --vault-prefix "Imports\ChatGPT_2\project-r02-edit-middle-3359"
```

可见 Obsidian 插件 需要自动处理 `vaultPrefix`。

## 4. 双构建和本地安装

| 命令 | 结果 |
| --- | --- |
| `npm run build:cli` | 构建 `dist/cli.js`。 |
| `npm run build:plugin` | 构建单个 `main.js`，输出在仓库根目录。 |
| `npm run build` | 顺序执行上述两个构建。 |
| `npm test` | 先构建两个入口，再用 `node:test` 运行回归测试。 |

## 5. 测试与验收

### 4.1 转换核心和本地 CLI 的自动测试

- **验证本地 CLI** 的测试程序，并通过。

### 4.2 真实 Obsidian 插件由项目维护者手工验收

- 不主动启动 Obsidian 或其他桌面 GUI 应用进行端到端测试。
- 不主动创建临时 Vault、启动 Electron 调试实例、连接 CDP 或使用 Windows UI Automation。
- 真实桌面 GUI 验收由用户手动执行。
- 如果发现必须在真实桌面环境中验证的问题，报告原因、风险及建议的测试步骤，不自行展开测试。
- 完成功能实现、构建及常规测试后，立即交付，提供简洁的手动验收清单，不继续探索额外测试场景。



