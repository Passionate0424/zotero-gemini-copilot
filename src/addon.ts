import { config } from "../package.json";
import { createZToolkit } from "./utils/ztoolkit";
import { getLocaleID } from "./utils/locale";
import hooks from "./hooks";
import { LLMProvider, type ChatTurn } from "./lib/llm";
import { MinerUProvider } from "./lib/mineru";

const CHAT_SESSIONS_PREF = `${config.prefsPrefix}.chatSessions`;
const MAX_CHAT_SESSIONS = 30;

const COPILOT_ROOT_OPEN =
  '<html:div id="gemini-copilot-root" style="display:flex;flex-direction:column;height:100%;min-height:280px;padding:12px;box-sizing:border-box;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;font-size:13px">';
const COPILOT_ROOT_CLOSE = "</html:div>";
const COPILOT_UI_PARTS = [
  '<html:div id="gemini-chat-topbar" style="display:flex;align-items:center;gap:6px;margin-bottom:10px;flex-shrink:0;padding:4px 0">',
  '<html:button id="gemini-new-chat-btn" type="button" style="padding:6px 12px;font-size:12px;font-weight:500;cursor:pointer;background:#2563eb;color:#fff;border:none;border-radius:8px;box-shadow:0 1px 2px rgba(0,0,0,0.05)">新建对话</html:button>',
  '<html:div style="position:relative">',
  '<html:button id="gemini-history-btn" type="button" style="padding:6px 12px;font-size:12px;cursor:pointer;background:transparent;color:#374151;border:1px solid #d1d5db;border-radius:8px">历史对话 ▼</html:button>',
  '<html:div id="gemini-history-dropdown" style="display:none;position:absolute;top:100%;left:0;background:#fff;border:1px solid #e5e7eb;border-radius:8px;max-height:240px;overflow-y:auto;z-index:100;min-width:220px;margin-top:6px;box-shadow:0 4px 12px rgba(0,0,0,0.1)">',
  "</html:div>",
  "</html:div>",
  "</html:div>",
  '<html:div id="gemini-chat-container" style="flex:1;min-height:100px;overflow-y:auto;margin-bottom:10px;display:flex;flex-direction:column;gap:12px;padding:6px 0;align-content:flex-start;background:transparent">',
  "</html:div>",
  '<html:div id="gemini-input-area" style="flex-shrink:0;padding-top:10px;border-top:1px solid #e5e7eb">',
  '<html:textarea id="gemini-chat-input" placeholder="输入问题，Enter 发送，Shift+Enter 换行" style="width:100%;min-height:48px;font-size:13px;line-height:1.4;box-sizing:border-box;resize:none;padding:10px 12px;border:1px solid #d1d5db;border-radius:10px;background:#fafafa;transition:border-color 0.15s,box-shadow 0.15s"></html:textarea>',
  '<html:div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:8px">',
  '<html:button id="gemini-send-btn" type="button" style="padding:7px 14px;font-size:12px;font-weight:500;cursor:pointer;background:#2563eb;color:#fff;border:none;border-radius:8px;box-shadow:0 1px 2px rgba(0,0,0,0.05)">发送</html:button>',
  '<html:button id="gemini-ask-selection-btn" type="button" style="padding:6px 11px;font-size:11px;cursor:pointer;background:#f3f4f6;color:#374151;border:1px solid #e5e7eb;border-radius:8px">对选中提问</html:button>',
  '<html:button id="gemini-ask-full-doc-btn" type="button" style="padding:6px 11px;font-size:11px;cursor:pointer;background:#f3f4f6;color:#374151;border:1px solid #e5e7eb;border-radius:8px">整篇文档提问</html:button>',
  '<html:button id="gemini-clear-btn" type="button" style="padding:6px 11px;font-size:11px;cursor:pointer;background:#f3f4f6;color:#374151;border:1px solid #e5e7eb;border-radius:8px">新对话</html:button>',
  '<html:button id="gemini-parse-btn" type="button" style="padding:6px 11px;font-size:11px;cursor:pointer;background:#f3f4f6;color:#374151;border:1px solid #e5e7eb;border-radius:8px">MinerU 解析</html:button>',
  "</html:div>",
  "</html:div>",
  "</html:div>",
];

export interface ChatSession {
  id: string;
  title: string;
  updatedAt: number;
  messages: ChatTurn[];
}

class Addon {
  public data: {
    alive: boolean;
    config: typeof config;
    env: "development" | "production";
    initialized?: boolean;
    copilotInitialized?: boolean;
    ztoolkit: any;
    /** 当前侧栏对应的 Zotero 条目（用于整篇文档提问） */
    currentItem?: any;
  };
  public hooks: typeof hooks;
  private llm: LLMProvider | null = null;
  private mineru: MinerUProvider | null = null;

  constructor() {
    this.data = {
      alive: true,
      config,
      env: __env__,
      initialized: false,
      ztoolkit: createZToolkit(),
    };
    this.hooks = hooks;
  }

  public init() {
    if (this.data.copilotInitialized) return;
    try {
      this.initProviders();
      this.registerReaderObserver();
    } catch (e: any) {
      Zotero.debug("Gemini Copilot providers/observer error: " + (e?.message ?? String(e)));
    }
    this.data.copilotInitialized = true;
    Zotero.debug("Gemini Copilot initialized");
  }

  private itemPaneRegistered = false;

  /** 在主窗口加载时注册侧栏区块（与模板区块一起，保持之前可用的注册顺序） */
  public registerItemPaneSection() {
    if (this.itemPaneRegistered) return;
    if (typeof Zotero?.ItemPaneManager?.registerSection !== "function") {
      return;
    }
    try {
      this.registerSidebar();
      this.itemPaneRegistered = true;
      Zotero.debug("Gemini Copilot: item pane section registered");
    } catch (e: any) {
      Zotero.debug("Gemini Copilot registerSection error: " + (e?.message ?? String(e)));
    }
  }

  /** 打开 Copilot 窗口：始终加载 copilot.html（页面内已嵌完整 UI，不依赖主窗口写入），主窗口轮询绑定事件 */
  public openStandalonePanel() {
    Zotero.debug("Gemini Copilot: openStandalonePanel called");
    const win = Zotero.getMainWindow();
    if (!win) {
      Zotero.debug("Gemini Copilot: no main window");
      return;
    }
    const features = "chrome,resizable,width=420,height=700,minwidth=360,minheight=400";
    const url = `chrome://${config.addonRef}/content/copilot.html`;
    win.open(url, "zotero-gemini-copilot", features);
    this.tryInjectPanelByPolling(win, "zotero-gemini-copilot");
  }

  /** 轮询通过窗口名获取面板并注入（不依赖 openDialog 返回值，避免脚本在面板内被当正文显示） */
  private tryInjectPanelByPolling(ownerWindow: Window, panelName: string) {
    const self = this;
    let attempts = 0;
    const maxAttempts = 25;
    function tryOnce() {
      attempts += 1;
      let panelWin: Window | null = null;
      try {
        panelWin = ownerWindow.open("", panelName) as Window | null;
      } catch (_) {}
      if (panelWin && panelWin.document && panelWin.document.getElementById("gemini-copilot-root")) {
        if (!panelWin.document.querySelector("#gemini-chat-topbar")) {
          self.injectCopilotPanel(panelWin);
        } else {
          Zotero.debug("Gemini Copilot: panel has UI, binding events");
          self.injectCopilotPanel(panelWin);
        }
        return;
      }
      if (attempts < maxAttempts) {
        (ownerWindow as Window & { setTimeout: typeof setTimeout }).setTimeout(tryOnce, 80);
      } else {
        Zotero.debug("Gemini Copilot: polling gave up after " + maxAttempts + " attempts");
      }
    }
    (ownerWindow as Window & { setTimeout: typeof setTimeout }).setTimeout(tryOnce, 100);
  }

  /** 向独立面板窗口注入或绑定 Copilot UI（内容已存在时只绑定事件） */
  public injectCopilotPanel(panelWindow: Window) {
    const doc = panelWindow.document;
    const root = doc.getElementById("gemini-copilot-root") as HTMLElement;
    if (!root) {
      Zotero.debug("Gemini Copilot: injectCopilotPanel - no root");
      return;
    }
    if (!root.querySelector("#gemini-chat-topbar")) {
      root.innerHTML = this.getCopilotInnerHTML();
      Zotero.debug("Gemini Copilot: injectCopilotPanel - set innerHTML");
    }
    this.bindCopilotUI(root, doc);
    Zotero.debug("Gemini Copilot: injectCopilotPanel - bindCopilotUI done");
  }

  private getCopilotInnerHTML(): string {
    return COPILOT_UI_PARTS.join("").replace(/<\/?html:/g, (m) => (m.startsWith("</") ? "</" : "<"));
  }

  private initProviders() {
    // @ts-ignore
    const mineruToken = Zotero.Prefs.get(`${config.prefsPrefix}.mineruToken`);
    if (mineruToken) {
      this.mineru = new MinerUProvider({ token: mineruToken as string });
    }
  }

  /** 每次发送时用当前首选项创建 LLM，便于填好 API Key 后立即生效 */
  private getLLMConfig() {
    const prefix = config.prefsPrefix;
    // @ts-ignore
    const type = Zotero.Prefs.get(`${prefix}.llmType`) || "api";
    // @ts-ignore
    const apiKeyRaw = Zotero.Prefs.get(`${prefix}.apiKey`);
    const apiKey = apiKeyRaw != null ? String(apiKeyRaw).trim() : "";
    if (!apiKey && __env__ === "development") {
      Zotero.debug(`Gemini Copilot: apiKey pref key=${prefix}.apiKey, hasValue=${!!apiKeyRaw}`);
    }
    // @ts-ignore
    const baseUrl = String(Zotero.Prefs.get(`${prefix}.baseUrl`) ?? "").trim();
    // @ts-ignore
    const rawModel = Zotero.Prefs.get(`${prefix}.model`);
    const model =
      rawModel != null && String(rawModel).trim() && String(rawModel) !== "undefined"
        ? String(rawModel).trim()
        : "gemini-1.5-flash";
    return { type: type as "local" | "api", apiKey, baseUrl, model };
  }

  /**
   * 阅读器选区仅在用户点击「对选中提问」时通过 Reader.getReader() + getSelectedText() 获取，
   * 不依赖实时监听（Zotero 7 阅读器选区事件由插件在点击时按需读取）。
   */
  private registerReaderObserver() {
    // 预留：若后续 Zotero 提供阅读器选区变更事件，可在此注册并更新 addon.data.lastReaderSelection
  }

  private registerSidebar() {
    const self = this;
    const NS = "http://www.w3.org/1999/xhtml";

    Zotero.ItemPaneManager.registerSection({
      paneID: "gemini-copilot",
      pluginID: config.addonID,
      header: {
        l10nID: getLocaleID("item-section-gemini-head-text"),
        icon: "chrome://zotero/skin/16/universal/book.svg",
      },
      sidenav: {
        l10nID: getLocaleID("item-section-gemini-sidenav-tooltip"),
        icon: "chrome://zotero/skin/16/universal/book.svg",
      },
      bodyXHTML: [COPILOT_ROOT_OPEN, ...COPILOT_UI_PARTS, COPILOT_ROOT_CLOSE].join(""),
      onItemChange: ({ item, setEnabled, tabType }) => {
        self.data.currentItem = item ?? undefined;
        setEnabled(true);
        return true;
      },
      onRender: ({ body, item }) => {
        const doc = body.ownerDocument;
        if (!doc) return;
        self.data.currentItem = item ?? undefined;
        const root = (body.querySelector("#gemini-copilot-root") || body) as HTMLElement;
        if (root.dataset?.geminiBound === "1") return;
        root.dataset.geminiBound = "1";
        self.bindCopilotUI(root, doc);
      },
    });
  }

  private bindCopilotUI(root: HTMLElement, doc: Document) {
    if (root.dataset.geminiBound === "1") return;
    root.dataset.geminiBound = "1";
    const self = this;
    const NS = "http://www.w3.org/1999/xhtml";
    const container = root.querySelector("#gemini-chat-container") as HTMLElement;
    const sendBtn = root.querySelector("#gemini-send-btn");
    const clearBtn = root.querySelector("#gemini-clear-btn");
    const inputEl = root.querySelector("#gemini-chat-input") as HTMLTextAreaElement;
    const historyBtn = root.querySelector("#gemini-history-btn");
    const historyDropdown = root.querySelector("#gemini-history-dropdown") as HTMLElement;
    const newChatBtn = root.querySelector("#gemini-new-chat-btn");
    if (!container || !sendBtn || !inputEl) return;

    if (doc.createElementNS) {
      const styleEl = doc.createElementNS(NS, "style");
      styleEl.setAttribute("type", "text/css");
      styleEl.textContent = "#gemini-history-dropdown .gemini-history-item:hover{background:#f3f4f6}#gemini-chat-input:focus{border-color:#2563eb;outline:none;box-shadow:0 0 0 2px rgba(37,99,235,0.2)}";
      root.insertBefore(styleEl, root.firstChild);
    }

    const loadSessions = (): ChatSession[] => {
          try {
            const raw = Zotero.Prefs.get(CHAT_SESSIONS_PREF);
            if (!raw || typeof raw !== "string") return [];
            const parsed = JSON.parse(raw) as ChatSession[];
            return Array.isArray(parsed) ? parsed : [];
          } catch {
            return [];
          }
        };
        const saveSessions = (sessions: ChatSession[]) => {
          const trimmed = sessions.slice(0, MAX_CHAT_SESSIONS);
          Zotero.Prefs.set(CHAT_SESSIONS_PREF, JSON.stringify(trimmed));
        };

        const escapeHtml = (s: string) =>
          s
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
        /** 对已转义行应用内联 Markdown：加粗、斜体、删除线、链接、行内代码（不破坏 HTML） */
        const applyInlineMarkdown = (line: string) => {
          let t = line;
          const codeStyle = "background:rgba(0,0,0,0.06);padding:2px 5px;border-radius:4px;font-size:0.95em;font-family:monospace";
          t = t.replace(/`([^`]+)`/g, `<code style="${codeStyle}">$1</code>`);
          t = t.replace(/\*\*\*(.+?)\*\*\*/g, "<b><i>$1</i></b>");
          t = t.replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
          t = t.replace(/\*(.+?)\*/g, "<i>$1</i>");
          t = t.replace(/_(.+?)_/g, "<i>$1</i>");
          t = t.replace(/~~(.+?)~~/g, "<s style=\"color:#666\">$1</s>");
          t = t.replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, (_: string, text: string, url: string) => {
            const safeUrl = url.replace(/"/g, "&quot;");
            return `<a href="${safeUrl}" target="_blank" rel="noopener noreferrer" style="color:#1565c0;text-decoration:none">${text}</a>`;
          });
          return t;
        };
        /** 将 Markdown 转为安全 HTML：标题、列表、加粗、斜体、删除线、链接、行内代码、代码块、换行 */
        const renderMarkdown = (s: string) => {
          if (!s || !s.trim()) return "";
          const parts: string[] = [];
          let rest = s;
          let idx = 0;
          const codeBlockRe = /```[\s\S]*?```/g;
          let m: RegExpExecArray | null;
          const placeholders: string[] = [];
          while ((m = codeBlockRe.exec(s)) !== null) {
            const raw = m[0];
            const content = raw.replace(/^```\n?|```$/g, "").trim();
            const safe = escapeHtml(content);
            placeholders.push(`<pre style="background:rgba(0,0,0,0.05);padding:10px 12px;border-radius:8px;overflow:auto;font-size:11px;margin:8px 0;border:1px solid rgba(0,0,0,0.06)"><code>${safe}</code></pre>`);
            rest = rest.replace(raw, `\x00P${idx}\x00`);
            idx++;
          }
          rest = escapeHtml(rest);
          const lines = rest.split("\n");
          const out: string[] = [];
          let inList = false;
          const flushList = () => {
            if (inList) {
              out.push("</ul>");
              inList = false;
            }
          };
          const blockHeadingStyle = "font-size:1.05em;font-weight:700;margin:12px 0 6px 0;color:inherit";
          for (let i = 0; i < lines.length; i++) {
            let line = lines[i];
            const trimmed = line.trimStart();
            if (/^###\s/.test(trimmed)) {
              flushList();
              out.push(`<h3 style="${blockHeadingStyle}">${applyInlineMarkdown(trimmed.slice(4))}</h3>`);
            } else if (/^##\s/.test(trimmed)) {
              flushList();
              out.push(`<h2 style="font-size:1.1em;font-weight:700;margin:14px 0 6px 0;color:inherit">${applyInlineMarkdown(trimmed.slice(3))}</h2>`);
            } else if (/^#\s/.test(trimmed)) {
              flushList();
              out.push(`<h1 style="font-size:1.15em;font-weight:700;margin:14px 0 8px 0;color:inherit">${applyInlineMarkdown(trimmed.slice(2))}</h1>`);
            } else if (/^[\*\-]\s/.test(trimmed) || /^\d+\.\s/.test(trimmed)) {
              if (!inList) {
                out.push("<ul style=\"margin:6px 0;padding-left:20px;line-height:1.5\">");
                inList = true;
              }
              const content = trimmed.replace(/^[\*\-]\s/, "").replace(/^\d+\.\s/, "");
              out.push("<li style=\"margin:2px 0\">" + applyInlineMarkdown(content) + "</li>");
            } else if (/^\x00P\d+\x00$/.test(line)) {
              flushList();
              const num = parseInt(line.replace(/\D/g, ""), 10);
              if (placeholders[num]) out.push(placeholders[num]);
              if (i < lines.length - 1) out.push("<br/>");
            } else {
              flushList();
              out.push(applyInlineMarkdown(line) + (i < lines.length - 1 ? "<br/>" : ""));
            }
          }
          flushList();
          return out.join("");
        };
        const simpleMarkdown = renderMarkdown;

        const scrollToBottom = () => {
          container.scrollTop = container.scrollHeight;
        };

        const addWelcome = () => {
          if (container.children.length > 0) return;
          const wrap = doc.createElementNS(NS, "div");
          wrap.setAttribute("style", "display:flex;justify-content:flex-start;width:100%");
          const bubble = doc.createElementNS(NS, "div");
          bubble.setAttribute(
            "style",
            "max-width:90%;padding:12px 14px;border-radius:12px;font-size:13px;line-height:1.55;background:#f3f4f6;color:#374151;border:1px solid #e5e7eb;box-shadow:0 1px 2px rgba(0,0,0,0.04)",
          );
          bubble.innerHTML = simpleMarkdown(
            "你好，我是 Gemini Copilot。选中文献后点「整篇文档提问」可针对该条目的全文提问；在阅读器中选中文字后点「对选中提问」可针对选中内容提问；输入问题点「发送」即可对话（若有选中文字会一并作为上下文）。可随时点「新对话」清空重来。",
          );
          wrap.appendChild(bubble);
          container.appendChild(wrap);
          scrollToBottom();
        };
        addWelcome();

        const addUserBubble = (text: string) => {
          const wrap = doc.createElementNS(NS, "div");
          wrap.setAttribute("style", "display:flex;justify-content:flex-end;width:100%");
          const bubble = doc.createElementNS(NS, "div");
          bubble.setAttribute(
            "style",
            "max-width:90%;padding:10px 14px;border-radius:12px;font-size:13px;line-height:1.5;background:#2563eb;color:#fff;box-shadow:0 1px 3px rgba(37,99,235,0.25)",
          );
          bubble.innerHTML = simpleMarkdown(text);
          wrap.appendChild(bubble);
          container.appendChild(wrap);
          scrollToBottom();
        };

        const addAssistantBubble = (html: string) => {
          const wrap = doc.createElementNS(NS, "div");
          wrap.setAttribute("style", "display:flex;justify-content:flex-start;width:100%");
          const bubble = doc.createElementNS(NS, "div");
          bubble.setAttribute(
            "style",
            "max-width:90%;padding:12px 14px;border-radius:12px;font-size:13px;line-height:1.55;background:#fff;color:#1f2937;border:1px solid #e5e7eb;white-space:pre-wrap;word-break:break-word;box-shadow:0 1px 2px rgba(0,0,0,0.04)",
          );
          bubble.innerHTML = html;
          wrap.appendChild(bubble);
          container.appendChild(wrap);
          scrollToBottom();
        };

        const addLoadingBubble = () => {
          const wrap = doc.createElementNS(NS, "div");
          wrap.setAttribute("style", "display:flex;justify-content:flex-start;width:100%");
          wrap.id = "gemini-loading-bubble";
          const bubble = doc.createElementNS(NS, "div");
          bubble.setAttribute(
            "style",
            "max-width:90%;padding:10px 14px;border-radius:12px;font-size:13px;color:#6b7280;background:#f9fafb;border:1px solid #e5e7eb",
          );
          bubble.textContent = "正在请求…";
          wrap.appendChild(bubble);
          container.appendChild(wrap);
          scrollToBottom();
          return wrap;
        };

        const removeLoadingBubble = () => {
          const el = container.querySelector("#gemini-loading-bubble");
          if (el) el.remove();
        };

        /** 多轮对话历史，用于发给 LLM 的上下文 */
        let chatHistory: ChatTurn[] = [];
        /** 当前会话 ID，null 表示未保存的新对话 */
        let currentSessionId: string | null = null;

        const renderMessages = (messages: ChatTurn[]) => {
          container.innerHTML = "";
          for (const m of messages) {
            if (m.role === "user") addUserBubble(m.text);
            else addAssistantBubble(simpleMarkdown(m.text));
          }
          scrollToBottom();
        };

        const getSessionTitle = (messages: ChatTurn[]) => {
          const firstUser = messages.find((t) => t.role === "user")?.text ?? "";
          let t = firstUser.replace(/\s+/g, " ").trim();
          const q = "Question: ";
          if (t.includes(q)) t = t.slice(t.indexOf(q) + q.length).trim();
          return (t || "未命名对话").slice(0, 36);
        };

        const startNewChat = () => {
          if (chatHistory.length > 0) {
            const title = getSessionTitle(chatHistory);
            const session: ChatSession = {
              id: Date.now().toString(),
              title: title || "未命名对话",
              updatedAt: Date.now(),
              messages: [...chatHistory],
            };
            const sessions = [session, ...loadSessions()];
            saveSessions(sessions);
          }
          chatHistory = [];
          currentSessionId = null;
          container.innerHTML = "";
          addWelcome();
          scrollToBottom();
        };

        const loadSession = (session: ChatSession) => {
          currentSessionId = session.id;
          chatHistory = [...session.messages];
          renderMessages(session.messages);
          if (historyDropdown) historyDropdown.style.display = "none";
        };

        const persistCurrentChat = () => {
          if (chatHistory.length === 0) return;
          const title = getSessionTitle(chatHistory);
          const sessions = loadSessions();
          const now = Date.now();
          if (currentSessionId) {
            const idx = sessions.findIndex((s) => s.id === currentSessionId);
            if (idx >= 0) {
              sessions[idx].messages = [...chatHistory];
              sessions[idx].updatedAt = now;
              sessions[idx].title = title;
            } else {
              sessions.unshift({ id: currentSessionId, title, updatedAt: now, messages: [...chatHistory] });
            }
          } else {
            currentSessionId = now.toString();
            sessions.unshift({ id: currentSessionId, title, updatedAt: now, messages: [...chatHistory] });
          }
          saveSessions(sessions);
        };

        newChatBtn?.addEventListener("click", startNewChat);
        clearBtn?.addEventListener("click", startNewChat);

        historyBtn?.addEventListener("click", () => {
          const open = historyDropdown?.style.display === "block";
          if (open) {
            historyDropdown.style.display = "none";
            return;
          }
          const sessions = loadSessions();
          historyDropdown.innerHTML = "";
          if (sessions.length === 0) {
            const empty = doc.createElementNS(NS, "div");
            empty.setAttribute("style", "padding:10px 12px;color:#666;font-size:12px");
            empty.textContent = "暂无历史对话";
            historyDropdown.appendChild(empty);
          } else {
            for (const s of sessions) {
              const row = doc.createElementNS(NS, "div");
              row.setAttribute("class", "gemini-history-item");
              row.setAttribute(
                "style",
                "padding:10px 12px;font-size:12px;cursor:pointer;border-bottom:1px solid #f3f4f6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#374151",
              );
              const date = new Date(s.updatedAt);
              row.textContent = `${s.title} · ${date.getMonth() + 1}/${date.getDate()}`;
              row.addEventListener("click", () => loadSession(s));
              historyDropdown.appendChild(row);
            }
          }
          historyDropdown.style.display = "block";
        });
        doc.addEventListener("click", (e: Event) => {
          const t = e.target as Node;
          if (historyDropdown && historyBtn && !historyDropdown.contains(t) && !historyBtn.contains(t)) {
            historyDropdown.style.display = "none";
          }
        });

        const parseBtn = root.querySelector("#gemini-parse-btn");
        parseBtn?.addEventListener("click", () => {
          if (!self.mineru) {
            addAssistantBubble(
              simpleMarkdown("请在首选项中配置 MinerU Token 后使用「MinerU 解析」功能。"),
            );
            return;
          }
          addAssistantBubble(
            simpleMarkdown("MinerU 解析：请选择要解析的 PDF 附件后，在后续版本中将支持一键解析。"),
          );
        });

        /** 获取当前阅读器中的选中文本（无则返回空字符串） */
        const getCurrentReaderSelection = async (): Promise<string> => {
          try {
            const reader = await self.data.ztoolkit.Reader.getReader(2000);
            if (!reader) return "";
            return self.data.ztoolkit.Reader.getSelectedText(reader) ?? "";
          } catch {
            return "";
          }
        };

        const askWithContext = async (userPrompt: string, contextText: string) => {
          addUserBubble(userPrompt + (contextText ? "\n\n[已附带当前选中/阅读内容]" : ""));
          inputEl.value = "";
          const loadingEl = addLoadingBubble();
          try {
            const llm = new LLMProvider(self.getLLMConfig());
            const response = await llm.askWithHistory(
              chatHistory,
              userPrompt,
              contextText || undefined,
            );
            const fullUserMessage = contextText
              ? `Context:\n${contextText}\n\nQuestion: ${userPrompt}`
              : userPrompt;
            chatHistory.push({ role: "user", text: fullUserMessage });
            chatHistory.push({ role: "model", text: response });
            removeLoadingBubble();
            addAssistantBubble(simpleMarkdown(response));
            persistCurrentChat();
          } catch (e: any) {
            removeLoadingBubble();
            addAssistantBubble(
              '<span style="color:#c62828">错误: ' + escapeHtml(e?.message ?? String(e)) + "</span>",
            );
          }
        };

        const askSelectionBtn = root.querySelector("#gemini-ask-selection-btn");
        askSelectionBtn?.addEventListener("click", async () => {
          const reader = await self.data.ztoolkit.Reader.getReader(2000);
          if (!reader) {
            addAssistantBubble(simpleMarkdown("请先打开一篇文献的阅读器（在 Zotero 中双击 PDF 等附件打开）。"));
            return;
          }
          const selected = (self.data.ztoolkit.Reader.getSelectedText(reader) ?? "").trim();
          if (!selected) {
            addAssistantBubble(simpleMarkdown("请在阅读器中用鼠标选中一段文字后，再点击「对选中提问」。"));
            return;
          }
          const prompt = "请解释或总结以下选中的内容，并可根据需要补充要点。";
          await askWithContext(prompt, selected);
        });

        /** 获取当前条目（或其附件）的全文，仅支持已建索引的 PDF/HTML，最多返回约 8 万字符 */
        const getFullTextForCurrentItem = async (): Promise<string> => {
          const item = self.data.currentItem;
          if (!item) return "";
          const maxLen = 80000;
          const parts: string[] = [];
          try {
            if (item.isRegularItem && item.isRegularItem()) {
              const attachmentIDs = item.getAttachments();
              for (const id of attachmentIDs) {
                if (parts.join("").length >= maxLen) break;
                const att = Zotero.Items.get(id);
                const contentType = (att as any).attachmentContentType;
                if (contentType !== "application/pdf" && contentType !== "text/html") continue;
                const text = await (att as any).attachmentText;
                if (text && typeof text === "string") parts.push(text);
              }
            } else if (item.isAttachment && item.isAttachment()) {
              const contentType = (item as any).attachmentContentType;
              if (contentType === "application/pdf" || contentType === "text/html") {
                const text = await (item as any).attachmentText;
                if (text && typeof text === "string") parts.push(text);
              }
            }
          } catch (e) {
            Zotero.debug("Gemini Copilot getFullText: " + (e as Error)?.message);
            return "";
          }
          return parts.join("\n\n").slice(0, maxLen);
        };

        const askFullDocBtn = root.querySelector("#gemini-ask-full-doc-btn");
        askFullDocBtn?.addEventListener("click", async () => {
          const item = self.data.currentItem;
          if (!item) {
            addAssistantBubble(simpleMarkdown("请先在左侧选中一条文献或附件，再点击「整篇文档提问」。"));
            return;
          }
          const fullText = await getFullTextForCurrentItem();
          if (!fullText || !fullText.trim()) {
            addAssistantBubble(
              simpleMarkdown(
                "该条目暂无可用全文。请确保：(1) 有 PDF 或 HTML 附件；(2) 在 Zotero 首选项→搜索 中已开启全文检索并等待索引完成。",
              ),
            );
            return;
          }
          const userQuestion =
            (root.querySelector("#gemini-chat-input") as HTMLTextAreaElement)?.value?.trim() ||
            "请根据以下整篇文档进行总结，并提炼核心观点与关键信息。";
          await askWithContext(userQuestion, fullText);
        });

        const performSend = async () => {
          const input = (root.querySelector("#gemini-chat-input") as HTMLTextAreaElement)?.value?.trim();
          if (!input) return;
          const context = await getCurrentReaderSelection();
          await askWithContext(input, context);
        };

        inputEl.addEventListener("keydown", (e: Event) => {
          const ke = e as KeyboardEvent;
          if (ke.key === "Enter" && !ke.shiftKey) {
            ke.preventDefault();
            performSend();
          }
        });

        sendBtn.addEventListener("click", () => performSend());
  }
}

export default Addon;
