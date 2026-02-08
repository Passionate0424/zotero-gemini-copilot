declare const Zotero: any;
declare const __env__: "development" | "production";

export interface LLMConfig {
  type: "local" | "api";
  apiKey?: string;
  baseUrl?: string;
  model?: string;
}

export type ChatTurn = { role: "user" | "model"; text: string };

export class LLMProvider {
  constructor(private config: LLMConfig) {}

  async ask(prompt: string, context?: string): Promise<string> {
    const fullPrompt = context
      ? `Context:\n${context}\n\nQuestion: ${prompt}`
      : prompt;

    const type = this.config.type === "local" ? "api" : this.config.type;
    const raw = this.config.model;
    const model =
      raw && String(raw).trim() && String(raw) !== "undefined"
        ? String(raw).toLowerCase()
        : "gemini-1.5-flash";
    const useGemini = type === "api" && model.includes("gemini");

    if (useGemini) return this.askGoogleGemini(fullPrompt);
    return this.askOpenAICompatible(fullPrompt);
  }

  /** 多轮对话：带上历史并返回本轮回复 */
  async askWithHistory(
    history: ChatTurn[],
    userMessage: string,
    context?: string,
  ): Promise<string> {
    const type = this.config.type === "local" ? "api" : this.config.type;
    const raw = this.config.model;
    const model =
      raw && String(raw).trim() && String(raw) !== "undefined"
        ? String(raw).toLowerCase()
        : "gemini-1.5-flash";
    const useGemini = type === "api" && model.includes("gemini");

    const fullMessage = context
      ? `Context:\n${context}\n\nQuestion: ${userMessage}`
      : userMessage;

    if (useGemini) return this.askGoogleGeminiWithHistory(history, fullMessage);
    return this.askOpenAICompatibleWithHistory(history, fullMessage);
  }

  private safeJsonParse<T>(text: string, fallback: T): T {
    if (!text || !text.trim()) return fallback;
    try {
      return JSON.parse(text) as T;
    } catch {
      return fallback;
    }
  }

  /** Google Gemini API (generativelanguage.googleapis.com) */
  private async askGoogleGemini(prompt: string): Promise<string> {
    return this.askGoogleGeminiWithHistory([], prompt);
  }

  private async askGoogleGeminiWithHistory(
    history: ChatTurn[],
    newUserMessage: string,
  ): Promise<string> {
    const rawModel = this.config.model;
    const model =
      rawModel && String(rawModel).trim() && String(rawModel) !== "undefined"
        ? String(rawModel).trim()
        : "gemini-1.5-flash";
    const apiKey = this.config.apiKey;
    if (!apiKey || String(apiKey).trim() === "" || String(apiKey) === "undefined") {
      return "未检测到 API Key。请确认：(1) 在 编辑→首选项→Zotero Gemini Copilot 中填写 Gemini API Key；(2) 点击「确定」关闭首选项窗口后再点发送。";
    }
    const contents: { role: string; parts: { text: string }[] }[] = [];
    for (const t of history) {
      contents.push({
        role: t.role === "model" ? "model" : "user",
        parts: [{ text: t.text }],
      });
    }
    contents.push({ role: "user", parts: [{ text: newUserMessage }] });

    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents,
          generationConfig: { temperature: 0.7, maxOutputTokens: 2048 },
        }),
      });
      const bodyText = await response.text();
      if (!response.ok) {
        throw new Error(`${response.status}: ${bodyText.slice(0, 300)}`);
      }
      const data = this.safeJsonParse<Record<string, unknown>>(bodyText, {});
      const text = (data?.candidates as any)?.[0]?.content?.parts?.[0]?.text;
      if (text != null) return String(text);
      throw new Error("Invalid Gemini response: no text");
    } catch (e: any) {
      return `Gemini API 错误: ${e?.message ?? String(e)}`;
    }
  }

  /** OpenAI 兼容接口 (或自定义 baseUrl) */
  private async askOpenAICompatible(prompt: string): Promise<string> {
    return this.askOpenAICompatibleWithHistory([], prompt);
  }

  private async askOpenAICompatibleWithHistory(
    history: ChatTurn[],
    newUserMessage: string,
  ): Promise<string> {
    const baseUrl =
      this.config.baseUrl && String(this.config.baseUrl).trim() && String(this.config.baseUrl) !== "undefined"
        ? String(this.config.baseUrl).trim()
        : "https://api.openai.com/v1";
    const rawModel = this.config.model;
    const model =
      rawModel && String(rawModel).trim() && String(rawModel) !== "undefined"
        ? String(rawModel).trim()
        : "gpt-3.5-turbo";
    const apiKey = this.config.apiKey;
    if (!apiKey || String(apiKey).trim() === "" || String(apiKey) === "undefined") {
      return "请在首选项中设置 API Key。编辑 → 首选项 → Zotero Gemini Copilot";
    }
    const messages: { role: string; content: string }[] = [];
    for (const t of history) {
      messages.push({
        role: t.role === "model" ? "assistant" : "user",
        content: t.text,
      });
    }
    messages.push({ role: "user", content: newUserMessage });

    try {
      const response = await fetch(`${baseUrl.replace(/\/$/, "")}/chat/completions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ model, messages }),
      });
      const bodyText = await response.text();
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${bodyText.slice(0, 300)}`);
      }
      const data = this.safeJsonParse<Record<string, unknown>>(bodyText, {});
      const content = (data?.choices as any)?.[0]?.message?.content;
      return content != null ? String(content) : "Empty response";
    } catch (e: any) {
      return `API 错误: ${e?.message ?? String(e)}`;
    }
  }
}
