# Zotero Gemini Copilot

[![Zotero 7](https://img.shields.io/badge/Zotero-7-green?style=flat-square&logo=zotero&logoColor=CC2936)](https://www.zotero.org)  
在 Zotero 中通过 Gemini API 对当前文献/笔记提问、整篇文档或选区提问的助手面板。

[English](#english) | 简体中文

---

## 功能

- **独立 Copilot 窗口**：右键文献 →「Gemini Copilot: 工具」打开聊天面板
- **与当前条目关联**：针对当前选中的文献进行问答
- **对选中提问**：在 PDF 阅读器中选中文字后，在 Copilot 中点击「对选中提问」
- **整篇文档提问**：基于当前条目下的 PDF 附件做整篇摘要/提问
- **历史对话**：多轮对话、历史会话列表与持久化
- **MinerU 解析**（可选）：配合 MinerU 服务解析 PDF 后提问

## 安装

### 方式一：安装 XPI（推荐）

1. 在本仓库 [Releases](https://github.com/Passionate0424/zotero-gemini-copilot/releases) 下载最新 `.xpi`
2. 打开 Zotero → **工具** → **附加组件** → **设置** → **Install Add-on From File…**，选择该 XPI

### 方式二：从源码构建

```bash
git clone <本仓库地址>
cd zotero-gemini-copilot
npm install
npm run build
```

产物在 `.scaffold/build/zotero-gemini-copilot.xpi`，按方式一从文件安装即可。

## 配置

使用前需配置 **Gemini API Key**（本插件使用 Google Gemini API，不支持本地 CLI）：

1. 获取 Key：[Google AI Studio](https://aistudio.google.com/app/apikey) 创建 API Key
2. 在 Zotero：**编辑** → **首选项** → **Zotero Gemini Copilot** → 填写 **Gemini API Key** 与模型（默认 `gemini-1.5-flash`）

详细说明见 [配置 Gemini](doc/配置Gemini.md)。

## 使用

1. 在文献列表中选中一条文献
2. **右键** → **Gemini Copilot: 工具**，打开 Copilot 窗口
3. 在输入框中输入问题，回车或点击「发送」
4. 若已打开 PDF，可选中一段文字后，在 Copilot 中点击「对选中提问」或「整篇文档提问」

## 开发

```bash
npm install
npm start    # 开发模式：监听源码并热重载
npm run build
```

- 调试输出：Zotero 菜单 **帮助** → **Debug Output Logging** → **Restart with Logging Enabled…**
- 基于 [Zotero Plugin Template](https://github.com/windingwind/zotero-plugin-template)，使用 [zotero-plugin-toolkit](https://github.com/windingwind/zotero-plugin-toolkit) 与 [zotero-plugin-scaffold](https://github.com/northword/zotero-plugin-scaffold)。

## 目录结构（简要）

```
addon/          # 静态资源、manifest、locale、copilot.html
src/            # 主逻辑
  addon.ts      # Copilot 面板注册、LLM 调用、UI 绑定
  hooks.ts      # 启动/主窗口/关闭钩子
  lib/          # LLM、MinerU 等
doc/            # 配置说明、调试说明
```

## 许可证

AGPL-3.0-or-later，见 [LICENSE](LICENSE)。

---

## English

**Zotero Gemini Copilot** adds a Copilot panel to [Zotero](https://www.zotero.org) that uses the Google Gemini API to answer questions about the current item, selected PDF text, or full document.

### Features

- Standalone Copilot window (right-click item → “Gemini Copilot: 工具”)
- Chat tied to the current Zotero item
- “Ask about selection” and “Ask about full document” when viewing a PDF
- Chat history and persistence
- Optional MinerU integration for PDF parsing

### Install

- Download the latest `.xpi` from [Releases](https://github.com/Passionate0424/zotero-gemini-copilot/releases) and install via **Tools** → **Add-ons** → **Settings** → **Install Add-on From File…**
- Or build from source: `npm install && npm run build`, then install `.scaffold/build/zotero-gemini-copilot.xpi`

### Config

Set your **Gemini API Key** in Zotero: **Edit** → **Preferences** → **Zotero Gemini Copilot**. Get a key at [Google AI Studio](https://aistudio.google.com/app/apikey). See [配置 Gemini](doc/配置Gemini.md) for details.

### License

AGPL-3.0-or-later.
