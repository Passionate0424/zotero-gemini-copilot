# Zotero Gemini Copilot 配置说明

## 为什么「发送」没反应？

插件在 Zotero 里运行，**无法调用本机的 Gemini CLI**（没有 Node 环境）。  
必须使用 **Gemini API（网页接口）**，在首选项里填 **API Key** 后，「发送」才会真正请求 Gemini。

---

## 1. 获取 Gemini API Key

1. 打开 [Google AI Studio](https://aistudio.google.com/app/apikey)（需 Google 账号）。
2. 点击 **Create API key**，选一个项目或新建项目。
3. 复制生成的 API Key（形如 `AIza...`），妥善保存。

## 2. 在 Zotero 里配置

1. 打开 Zotero → **编辑** → **首选项**（或 **Preferences**）。
2. 左侧找到 **Zotero Gemini Copilot**。
3. 在 **Gemini API Key** 中粘贴你的 API Key。
4. **模型** 保持默认 `gemini-1.5-flash` 即可（也可改为 `gemini-1.5-pro` 等）。
5. 关闭首选项，回到文献库，在 **Gemini Copilot** 面板里输入问题并点 **发送**。

无需重启 Zotero，保存首选项后即可使用。

---

## 3. 若仍无反应

- 看对话区是否出现 **「正在请求…」**：有则说明点击已生效，多半是 API Key 错误或网络问题。
- 若出现 **「请在首选项中设置 Gemini API Key」**：说明未读到 Key，请确认在 **Zotero Gemini Copilot** 那一页填的是 **Gemini API Key** 且已保存。
- 若出现 **「Gemini API 错误: 403」** 等：检查 Key 是否有效、是否启用了 Generative Language API。

---

## 关于「Gemini CLI」本地命令

- **Gemini CLI**（如 `gemini -p "..."`）是在**终端/Node 环境**里用的，Zotero 插件里**不能**直接调用。
- 本插件只支持 **Gemini API**（Google 官方 REST API），用 API Key 即可，无需安装 CLI。
