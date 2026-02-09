import { config } from "../package.json";
import { createZToolkit } from "./utils/ztoolkit";
import { getLocaleID } from "./utils/locale";
import hooks from "./hooks";
import { LLMProvider, type ChatTurn } from "./lib/llm";
import { MinerUProvider } from "./lib/mineru";

const CHAT_SESSIONS_PREF = `${config.prefsPrefix}.chatSessions`;
const MAX_CHAT_SESSIONS = 30;

const COPILOT_ROOT_OPEN =
  '<html:div id="gemini-copilot-root">';
const COPILOT_ROOT_CLOSE = "</html:div>";
const COPILOT_UI_PARTS = [
  '<html:style>',
  '  #gemini-copilot-root { background: #ffffff; display: flex; flex-direction: column; width: 100%; max-width: 100%; min-width: 0; height: 100%; min-height: 0; flex: 1; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; box-sizing: border-box; overflow: hidden; }',
  '  #gemini-chat-topbar { flex-shrink: 0; display: flex; align-items: center; justify-content: space-between; padding: 12px 16px; border-bottom: 1px solid #efefef; background: #fff; }',
  '  .topbar-title { font-weight: 600; font-size: 14px; color: #1a1a1a; }',
  '  #gemini-chat-container { flex: 1; min-height: 0; overflow-y: auto; padding: 20px 16px; display: flex; flex-direction: column; gap: 24px; scroll-behavior: smooth; }',
  '  .chat-bubble { max-width: 85%; padding: 12px 16px; border-radius: 12px; font-size: 14px; line-height: 1.5; position: relative; }',
  '  .user-bubble { align-self: flex-end; background: #2563eb; color: #fff; border-bottom-right-radius: 4px; }',
  '  .assistant-bubble { align-self: flex-start; background: #f3f4f6; color: #1f2937; border-bottom-left-radius: 4px; border: 1px solid #e5e7eb; }',
  '  .context-chip { display: inline-flex; align-items: center; background: rgba(37,99,235,0.1); color: #2563eb; padding: 2px 8px; border-radius: 6px; font-size: 11px; margin-bottom: 4px; font-weight: 500; }',
  '  #gemini-pending-context { flex-shrink: 0; padding: 8px 16px; background: rgba(37,99,235,0.08); border-bottom: 1px solid #e5e7eb; font-size: 12px; color: #1e40af; display: none; white-space: pre-wrap; word-break: break-word; max-height: 120px; overflow-y: auto; }',
  '  #gemini-input-area { flex-shrink: 0; padding: 16px; border-top: 1px solid #efefef; background: #fff; }',
  '  .input-wrapper { position: relative; background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 12px; padding: 8px 12px; transition: border-color 0.2s, box-shadow 0.2s; }',
  '  .input-wrapper:focus-within { border-color: #2563eb; box-shadow: 0 0 0 2px rgba(37,99,235,0.1); }',
  '  #gemini-chat-input { width: 100%; border: none; background: #f9fafb; resize: none; outline: none; font-size: 14px; color: #1a1a1a; min-height: 24px; max-height: 150px; padding: 4px 0; }',
  '  .action-bar { display: flex; align-items: center; justify-content: space-between; margin-top: 8px; }',
  '  .secondary-actions { display: flex; gap: 8px; }',
  '  .icon-btn { cursor: pointer; border: 1px solid #e5e7eb; background: #fff; color: #4b5563; padding: 4px 8px; border-radius: 6px; font-size: 11px; transition: all 0.2s; }',
  '  .icon-btn:hover { background: #f3f4f6; border-color: #d1d5db; }',
  '  #gemini-send-btn { background: #2563eb; color: #fff; border: none; padding: 6px 16px; border-radius: 8px; font-size: 12px; font-weight: 600; cursor: pointer; transition: opacity 0.2s; }',
  '  #gemini-send-btn:hover { opacity: 0.9; }',
  '  #gemini-send-btn:disabled { background: #9ca3af; cursor: not-allowed; }',
  '  pre { background: #1e1e1e; color: #d4d4d4; padding: 12px; border-radius: 8px; overflow-x: auto; margin: 8px 0; font-family: "Fira Code", monospace; font-size: 12px; }',
  '  code { font-family: inherit; }',
  '</html:style>',
  '<html:div id="gemini-chat-topbar">',
  '  <html:div class="topbar-title">Gemini Copilot</html:div>',
  '  <html:div style="display:flex; gap:8px; position:relative">',
  '    <html:button id="gemini-history-btn" class="icon-btn">历史</html:button>',
  '    <html:div id="gemini-history-dropdown" style="display:none;position:absolute;top:100%;left:0;margin-top:4px;background:#fff;border:1px solid #e5e7eb;border-radius:8px;max-height:240px;overflow-y:auto;z-index:100;min-width:220px;box-shadow:0 4px 12px rgba(0,0,0,0.1)"></html:div>',
  '    <html:button id="gemini-new-chat-btn" class="icon-btn" style="background:#f3f4f6">新对话</html:button>',
  '  </html:div>',
  '</html:div>',
  '<html:div id="gemini-chat-container"></html:div>',
  '<html:div id="gemini-pending-context"></html:div>',
  '<html:div id="gemini-input-area">',
  '  <html:div class="input-wrapper">',
  '    <html:textarea id="gemini-chat-input" tabindex="0" placeholder="问问这篇文献... (Shift+Enter 换行)"></html:textarea>',
  '    <html:div class="action-bar">',
  '      <html:div class="secondary-actions">',
  '        <html:button id="gemini-ask-selection-btn" class="icon-btn">引用选中</html:button>',
  '        <html:button id="gemini-ask-full-doc-btn" class="icon-btn">整篇解析</html:button>',
  '        <html:button id="gemini-add-to-chat-btn" class="icon-btn">添加到对话</html:button>',
  '        <html:button id="gemini-parse-btn" class="icon-btn">MinerU 解析</html:button>',
  '      </html:div>',
  '      <html:button id="gemini-send-btn">发送</html:button>',
  '    </html:div>',
  '  </html:div>',
  '</html:div>',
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
    /** 从阅读器选区浮层「Add to Chat」传入的待发送上下文，打开 Copilot 面板后会被消费 */
    pendingAddToChatContext?: string | null;
    /** 侧栏已绑定时推送待发送上下文 */
    sidebarSetPendingContext?: (value: string | null) => void;
    /** 悬浮窗已绑定时推送待发送上下文（先打开悬浮窗再点 Add to Chat 时需推送） */
    standaloneSetPendingContext?: (value: string | null) => void;
    /** 侧栏引用条 DOM 引用，用于阅读器 Add to Chat 时直接更新（回调可能因跨文档未执行） */
    sidebarPendingContextEl?: HTMLElement | null;
    /** 当前条目全文缓存，同一文献只拉取一次，切换条目时清空（参考 PapersGPT/ChatZotero 等插件的上下文策略） */
    cachedFullText?: { itemID: number; text: string } | null;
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

  /** 在主窗口工具栏添加入口（若存在），点击打开 Copilot 悬浮窗。工具菜单项由 hooks 里 ztoolkit.Menu.register("menuTools", ...) 注册。 */
  public registerToolbarButton(win: Window) {
    const doc = win.document;
    if (!doc || doc.getElementById("zotero-gemini-copilot-toolbar-btn")) return;
    const iconUrl = `chrome://${config.addonRef}/content/icons/favicon@0.5x.png`;
    const tryToolbars = [
      "#zotero-toolbar",
      "#library-toolbar",
      "#main-toolbar",
      "#toolbar",
      "[id*='toolbar']",
      "toolbar",
    ];
    let toolbar: Element | null = null;
    for (const sel of tryToolbars) {
      toolbar = doc.querySelector(sel);
      if (toolbar) break;
    }
    if (!toolbar) return;
    try {
      const NS = "http://www.mozilla.org/keymaster/gatekeeper/there.is.only.xul";
      const btn = doc.createElementNS(NS, "toolbarbutton") as XUL.ToolBarButton;
      btn.id = "zotero-gemini-copilot-toolbar-btn";
      btn.setAttribute("label", "Gemini Copilot");
      btn.setAttribute("tooltiptext", "打开 Gemini Copilot 对话窗口");
      btn.setAttribute("image", iconUrl);
      btn.style.cursor = "pointer";
      btn.addEventListener("command", () => this.openStandalonePanel(), { capture: false });
      toolbar.appendChild(btn);
      Zotero.debug("Gemini Copilot: toolbar button registered");
    } catch (e: any) {
      Zotero.debug("Gemini Copilot toolbar error: " + (e?.message ?? ""));
    }
  }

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
      if (panelWin) {
        const { root } = self.getPanelContentDocument(panelWin);
        if (root) {
          Zotero.debug("Gemini Copilot: panel content ready, injecting/binding");
          self.injectCopilotPanel(panelWin);
          return;
        }
      }
      if (attempts < maxAttempts) {
        (ownerWindow as Window & { setTimeout: typeof setTimeout }).setTimeout(tryOnce, 80);
      } else {
        Zotero.debug("Gemini Copilot: polling gave up after " + maxAttempts + " attempts");
      }
    }
    (ownerWindow as Window & { setTimeout: typeof setTimeout }).setTimeout(tryOnce, 100);
  }

  /** 向独立面板窗口注入或绑定 Copilot UI（内容已存在时只绑定事件）。支持 chrome 窗口内通过 browser 加载内容的情况。 */
  public injectCopilotPanel(panelWindow: Window) {
    const { doc, root } = this.getPanelContentDocument(panelWindow);
    if (!doc || !root) {
      Zotero.debug("Gemini Copilot: injectCopilotPanel - no root in document");
      return;
    }
    if (!root.querySelector("#gemini-chat-topbar")) {
      root.innerHTML = this.getCopilotInnerHTML();
      Zotero.debug("Gemini Copilot: injectCopilotPanel - set innerHTML");
    }
    this.bindCopilotUI(root, doc, "standalone");
    const inputEl = root.querySelector("#gemini-chat-input") as HTMLTextAreaElement;
    if (inputEl) {
      inputEl.setAttribute("tabindex", "0");
      try {
        (doc.defaultView as Window)?.setTimeout(() => inputEl.focus(), 150);
      } catch (_) {}
    }
    Zotero.debug("Gemini Copilot: injectCopilotPanel - bindCopilotUI done");
  }

  /** 获取面板实际内容文档（chrome 窗口可能用 browser 承载，需取 contentDocument） */
  private getPanelContentDocument(panelWindow: Window): { doc: Document | null; root: HTMLElement | null } {
    let doc = panelWindow.document;
    let root = doc?.getElementById?.("gemini-copilot-root") as HTMLElement | null;
    if (root) return { doc: doc!, root };
    const win = panelWindow as Window & { document?: Document };
    const outerDoc = win.document;
    if (!outerDoc) return { doc: null, root: null };
    const browser = outerDoc.querySelector?.("browser") as (HTMLIFrameElement & { contentDocument?: Document }) | null;
    if (browser?.contentDocument) {
      doc = browser.contentDocument;
      root = doc.getElementById("gemini-copilot-root") as HTMLElement | null;
      if (root) return { doc, root };
    }
    const iframe = outerDoc.querySelector?.("iframe");
    if (iframe?.contentDocument) {
      doc = iframe.contentDocument;
      root = doc.getElementById("gemini-copilot-root") as HTMLElement | null;
      if (root) return { doc, root };
    }
    return { doc: outerDoc, root: null };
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
   * 在给定 document 及其内嵌 browser/iframe 中递归查找 #gemini-pending-context。
   */
  private findSidebarPendingEl(doc: Document): HTMLElement | null {
    if (!doc) return null;
    const d = doc as Document & { getElementById?(id: string): HTMLElement | null };
    let el = d.getElementById?.("gemini-pending-context") ?? (doc.querySelector?.("[id='gemini-pending-context']") as HTMLElement | null) ?? null;
    if (el) return el;
    const browsers = doc.querySelectorAll?.("browser, iframe") ?? [];
    for (let i = 0; i < browsers.length; i++) {
      const b = browsers[i] as HTMLIFrameElement & { contentDocument?: Document };
      el = this.findSidebarPendingEl(b.contentDocument as Document);
      if (el) return el;
    }
    return null;
  }

  /**
   * 在主窗口及其内嵌 browser/iframe 中查找侧栏的 #gemini-pending-context，并更新为给定上下文的预览。
   */
  public updateSidebarPendingContextInMainWindow(combined: string): void {
    try {
      const win = Zotero.getMainWindow();
      if (!win?.document) return;
      const el = this.findSidebarPendingEl(win.document as Document);
      if (el?.isConnected) {
        const { text, title } = this.pendingContextPreview(combined);
        el.style.display = "block";
        el.textContent = "";
        el.offsetHeight;
        el.textContent = text;
        el.setAttribute("title", title || "下次发送时将附带上述上下文");
      }
    } catch (_) {}
  }

  /**
   * 在主窗口 document 上监听自定义事件，收到后更新侧栏引用条（保证与阅读器/悬浮窗同源更新）。
   */
  public registerSidebarContextListener(win: Window): void {
    const doc = (win as Window & { document?: Document }).document;
    if (!doc?.addEventListener) return;
    doc.addEventListener("gemini-pending-context-update", ((e: CustomEvent<{ combined: string }>) => {
      const combined = e?.detail?.combined;
      if (combined) this.updateSidebarPendingContextInMainWindow(combined);
    }) as EventListener);
  }

  /**
   * 从待发送上下文字符串生成简短预览（选中内容前约 150 字 + 是否含整篇文档），供侧栏/悬浮窗显示与推送回调共用。
   */
  public pendingContextPreview(s: string): { text: string; title: string } {
    const selMatch = s.match(/^【选中内容】\n([\s\S]*?)(?=\n\n【整篇文档】|$)/);
    const hasFull = s.includes("【整篇文档】");
    const sel = (selMatch ? selMatch[1] : "").trim().replace(/\s+/g, " ");
    const maxLen = 150;
    const preview = sel.length > maxLen ? sel.slice(0, maxLen) + "…" : sel;
    const suffix = hasFull ? " (+ 整篇文档)" : "";
    if (!preview && !hasFull) return { text: "", title: "" };
    if (hasFull && !preview) return { text: "已添加整篇文档为上下文，请输入问题后点击发送。", title: s.slice(0, 500) + (s.length > 500 ? "…" : "") };
    return { text: preview + suffix + " — 请输入问题后点击发送。", title: s.slice(0, 800) + (s.length > 800 ? "…" : "") };
  }

  /**
   * 获取指定条目的全文（带缓存）：同一 itemID 只拉取一次，切换条目后下次再取会重新拉取。
   * 供 Add to Chat / 整篇解析 等复用，避免每次点击都请求全文。
   */
  public async getFullTextForItemCached(item: Zotero.Item | null | undefined): Promise<string> {
    if (!item) return "";
    const id = item.id;
    const cached = this.data.cachedFullText;
    if (cached && cached.itemID === id) return cached.text;
    const text = await this.getFullTextForItem(item);
    this.data.cachedFullText = { itemID: id, text };
    return text;
  }

  /**
   * 获取指定条目（或其附件）的全文，仅支持已建索引的 PDF/HTML，最多约 8 万字符。
   * 供侧栏/独立窗口与阅读器选区浮层「Add to Chat」共用。
   */
  public async getFullTextForItem(item: Zotero.Item | null | undefined): Promise<string> {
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
  }

  /**
   * 阅读器选区：注册 renderTextSelectionPopup 在选区浮层注入「Add to Chat」按钮；
   * 其他阅读器事件可在此扩展。
   */
  private registerReaderObserver() {
    const self = this;
    try {
      (Zotero.Reader as any).registerEventListener(
        "renderTextSelectionPopup",
        (event: { reader: any; doc: Document; params: { annotation?: { text?: string } }; append: (...nodes: (Node | string)[]) => void }) => {
          const { reader, doc, params, append } = event;
          const btn = doc.createElement("button");
          btn.textContent = "Add to Chat";
          btn.setAttribute("type", "button");
          (btn as HTMLElement).style.cssText =
            "margin-left:6px;padding:4px 10px;border-radius:6px;border:1px solid #d1d5db;background:#fff;cursor:pointer;font-size:12px;color:#1f2937;";
          btn.addEventListener("click", async () => {
            const selection =
              (params?.annotation?.text ?? self.data.ztoolkit?.Reader?.getSelectedText?.(reader) ?? "").trim();
            const item = (reader as any)._item as Zotero.Item | undefined;
            const push = (combined: string) => {
              self.data.pendingAddToChatContext = combined;
              self.data.sidebarSetPendingContext?.(combined);
              self.data.standaloneSetPendingContext?.(combined);
              const win = Zotero.getMainWindow();
              if (win?.document) {
                try {
                  win.document.dispatchEvent(new CustomEvent("gemini-pending-context-update", { detail: { combined } }));
                } catch (_) {}
                const run = () => {
                  if (self.data.sidebarPendingContextEl?.isConnected) {
                    try {
                      const { text, title } = self.pendingContextPreview(combined);
                      const el = self.data.sidebarPendingContextEl;
                      el.style.display = "block";
                      el.textContent = "";
                      el.offsetHeight;
                      el.textContent = text;
                      el.setAttribute("title", title || "下次发送时将附带上述上下文");
                    } catch (_) {}
                  } else {
                    self.updateSidebarPendingContextInMainWindow(combined);
                  }
                };
                const w = win as Window & { requestAnimationFrame?: (cb: () => void) => number };
                if (typeof w.requestAnimationFrame === "function") w.requestAnimationFrame(run);
                else w.setTimeout(run, 0);
              }
            };
            const partsFirst: string[] = [];
            if (selection) partsFirst.push("【选中内容】\n" + selection);
            const combinedFirst = partsFirst.length ? partsFirst.join("\n\n") : "";
            if (combinedFirst) {
              push(combinedFirst);
              self.openStandalonePanel();
            }
            const fullText = item ? await self.getFullTextForItemCached(item) : "";
            const parts: string[] = [];
            if (selection) parts.push("【选中内容】\n" + selection);
            if (fullText.trim()) parts.push("【整篇文档】\n" + fullText.trim());
            const combined = parts.length ? parts.join("\n\n") : "";
            if (combined) {
              if (combined !== combinedFirst) push(combined);
              if (!combinedFirst) self.openStandalonePanel();
            }
            // #region agent log
            fetch("http://localhost:7244/ingest/d8b4d359-af46-4b0f-92b9-9478b23ab7dd", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                location: "addon.ts:reader Add to Chat click",
                message: "set pendingAddToChatContext",
                data: { len: combined.length },
                hypothesisId: "H1",
                timestamp: Date.now(),
              }),
            }).catch(() => {});
            // #endregion
          });
          append(btn);
        },
        config.addonID,
      );
    } catch (e: any) {
      Zotero.debug("Gemini Copilot registerReaderObserver: " + (e?.message ?? String(e)));
    }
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
        const nextId = item?.id ?? 0;
        if (self.data.cachedFullText && self.data.cachedFullText.itemID !== nextId) {
          self.data.cachedFullText = null;
        }
        self.data.currentItem = item ?? undefined;
        setEnabled(true);
        return true;
      },
      onRender: ({ body, item }) => {
        const doc = body.ownerDocument;
        if (!doc) return;
        self.data.currentItem = item ?? undefined;
        const bodyEl = body as HTMLElement;
        bodyEl.style.width = "100%";
        bodyEl.style.minWidth = "0";
        bodyEl.style.maxWidth = "100%";
        bodyEl.style.height = "100vh";
        bodyEl.style.maxHeight = "100vh";
        bodyEl.style.overflow = "hidden";
        bodyEl.style.boxSizing = "border-box";
        bodyEl.style.display = "flex";
        bodyEl.style.flexDirection = "column";
        const root = (body.querySelector("#gemini-copilot-root") || body) as HTMLElement;
        if (root.dataset?.geminiBound === "1") return;
        (doc.defaultView as Window)?.setTimeout(() => {
          if (root.dataset?.geminiBound === "1") return;
          self.bindCopilotUI(root, doc, "sidebar");
        }, 80);
      },
    });
  }

  private bindCopilotUI(root: HTMLElement, doc: Document, source?: "sidebar" | "standalone") {
    if (root.dataset.geminiBound === "1") return;
    root.dataset.geminiBound = "1";
    const self = this;
    // #region agent log
    fetch("http://localhost:7244/ingest/d8b4d359-af46-4b0f-92b9-9478b23ab7dd", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        location: "addon.ts:bindCopilotUI entry",
        message: "bindCopilotUI entered",
        data: { source: source ?? "unknown", pendingLen: self.data.pendingAddToChatContext?.length ?? 0 },
        hypothesisId: "H2",
        timestamp: Date.now(),
      }),
    }).catch(() => {});
    // #endregion
    const NS = "http://www.w3.org/1999/xhtml";
    let container = root.querySelector("#gemini-chat-container") as HTMLElement | null;
    let sendBtn = root.querySelector("#gemini-send-btn");
    let clearBtn = root.querySelector("#gemini-clear-btn");
    let inputEl = root.querySelector("#gemini-chat-input") as HTMLTextAreaElement | null;
    let historyBtn = root.querySelector("#gemini-history-btn");
    let historyDropdown = root.querySelector("#gemini-history-dropdown") as HTMLElement | null;
    let newChatBtn = root.querySelector("#gemini-new-chat-btn");
    let pendingContextEl = root.querySelector("#gemini-pending-context") as HTMLElement | null;
    if (source === "sidebar" && doc.getElementById) {
      container = container || (doc.getElementById("gemini-chat-container") as HTMLElement | null);
      sendBtn = sendBtn || doc.getElementById("gemini-send-btn");
      inputEl = inputEl || (doc.getElementById("gemini-chat-input") as HTMLTextAreaElement | null);
      if (!pendingContextEl) pendingContextEl = doc.getElementById("gemini-pending-context") as HTMLElement | null;
    }
    if (source === "sidebar" && pendingContextEl) {
      self.data.sidebarPendingContextEl = pendingContextEl;
      self.data.sidebarSetPendingContext = (value: string | null) => {
        const el = self.data.sidebarPendingContextEl;
        if (!el || !el.isConnected) return;
        if (value) {
          const { text, title } = self.pendingContextPreview(value);
          el.style.display = "block";
          el.textContent = "";
          el.offsetHeight;
          el.textContent = text;
          el.setAttribute("title", title || "下次发送时将附带上述上下文");
        } else {
          el.style.display = "none";
          el.textContent = "";
        }
      };
      if (self.data.pendingAddToChatContext) {
        self.data.sidebarSetPendingContext(self.data.pendingAddToChatContext);
      }
      // #region agent log
      fetch("http://localhost:7244/ingest/d8b4d359-af46-4b0f-92b9-9478b23ab7dd", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          location: "addon.ts:sidebar callback registered",
          message: "sidebarSetPendingContext set",
          data: {},
          runId: "H4",
          timestamp: Date.now(),
        }),
      }).catch(() => {});
      // #endregion
    }
    if (!container || !sendBtn || !inputEl) {
      // #region agent log
      fetch("http://localhost:7244/ingest/d8b4d359-af46-4b0f-92b9-9478b23ab7dd", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          location: "addon.ts:bindCopilotUI early return",
          message: "missing container/sendBtn/inputEl",
          data: { source: source ?? "unknown", hasContainer: !!container, hasSendBtn: !!sendBtn, hasInputEl: !!inputEl },
          runId: "H4",
          timestamp: Date.now(),
        }),
      }).catch(() => {});
      // #endregion
      return;
    }
    let pendingContext: string | null = null;
    const updatePendingUI = () => {
      if (!pendingContextEl) return;
      if (pendingContext) {
        const { text, title } = self.pendingContextPreview(pendingContext);
        pendingContextEl.style.display = "block";
        pendingContextEl.textContent = "";
        pendingContextEl.offsetHeight;
        pendingContextEl.textContent = text;
        pendingContextEl.setAttribute("title", title || "下次发送时将附带上述上下文");
      } else {
        pendingContextEl.style.display = "none";
        pendingContextEl.textContent = "";
      }
    };

    if (source === "standalone") {
      self.data.standaloneSetPendingContext = (value: string | null) => {
        pendingContext = value;
        updatePendingUI();
      };
    }

    if (self.data.pendingAddToChatContext) {
      pendingContext = self.data.pendingAddToChatContext;
      // #region agent log
      fetch("http://localhost:7244/ingest/d8b4d359-af46-4b0f-92b9-9478b23ab7dd", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          location: "addon.ts:bindCopilotUI consumed",
          message: "consumed pendingAddToChatContext",
          data: { source: source ?? "unknown", len: pendingContext.length },
          hypothesisId: "H3",
          timestamp: Date.now(),
        }),
      }).catch(() => {});
      // #endregion
      updatePendingUI();
    }

    inputEl.setAttribute("tabindex", "0");
    inputEl.removeAttribute("readonly");
    inputEl.removeAttribute("disabled");

    if (doc.createElementNS) {
      const styleEl = doc.createElementNS(NS, "style");
      styleEl.setAttribute("type", "text/css");
      styleEl.textContent = "#gemini-copilot-root{width:100%!important;max-width:100%!important;min-width:0!important;height:100%!important;min-height:0!important;flex:1!important}#gemini-chat-container{flex:1!important;min-height:0!important;overflow-y:auto!important}#gemini-history-dropdown .gemini-history-item:hover{background:#f3f4f6}#gemini-chat-input{background:#f9fafb!important;color:#1a1a1a!important}#gemini-chat-input:focus{border-color:#2563eb;outline:none;box-shadow:0 0 0 2px rgba(37,99,235,0.2)}";
      root.insertBefore(styleEl, root.firstChild);
    }

    const loadSessions = (): ChatSession[] => {
          try {
            const raw = Zotero.Prefs.get(CHAT_SESSIONS_PREF);
            if (raw == null || typeof raw !== "string") return [];
            const s = String(raw).trim();
            if (!s) return [];
            const parsed = JSON.parse(s) as ChatSession[];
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
          const h4Style = "font-size:1em;font-weight:700;margin:10px 0 4px 0;color:inherit";
          const h5Style = "font-size:0.95em;font-weight:600;margin:8px 0 4px 0;color:inherit";
          for (let i = 0; i < lines.length; i++) {
            let line = lines[i];
            const trimmed = line.trimStart();
            if (/^#####\s/.test(trimmed)) {
              flushList();
              out.push(`<h5 style="${h5Style}">${applyInlineMarkdown(trimmed.slice(6))}</h5>`);
            } else if (/^####\s/.test(trimmed)) {
              flushList();
              out.push(`<h4 style="${h4Style}">${applyInlineMarkdown(trimmed.slice(5))}</h4>`);
            } else if (/^###\s/.test(trimmed)) {
              flushList();
              out.push(`<h3 style="${blockHeadingStyle}">${applyInlineMarkdown(trimmed.slice(4))}</h3>`);
            } else if (/^##\s/.test(trimmed)) {
              flushList();
              out.push(`<h2 style="font-size:1.1em;font-weight:700;margin:14px 0 6px 0;color:inherit">${applyInlineMarkdown(trimmed.slice(3))}</h2>`);
            } else if (/^#\s/.test(trimmed)) {
              flushList();
              out.push(`<h1 style="font-size:1.15em;font-weight:700;margin:14px 0 8px 0;color:inherit">${applyInlineMarkdown(trimmed.slice(2))}</h1>`);
            } else if (/^>\s?/.test(trimmed)) {
              flushList();
              out.push(`<blockquote style="margin:8px 0;padding:8px 12px;border-left:4px solid #2563eb;background:rgba(37,99,235,0.06);color:inherit;border-radius:0 6px 6px 0">${applyInlineMarkdown(trimmed.replace(/^>\s?/, ""))}</blockquote>`);
            } else if (/^---\s*$/.test(trimmed) || /^\*\*\*\s*$/.test(trimmed)) {
              flushList();
              out.push('<hr style="margin:12px 0;border:none;border-top:1px solid #e5e7eb"/>');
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
              const para = applyInlineMarkdown(line);
              out.push(para ? `<p style="margin:6px 0;line-height:1.55">${para}</p>` : "<br/>");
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
            "你好，我是 Gemini Copilot。在左侧选中一条文献后，右侧栏会显示「Gemini Copilot」标签，点开即可在此使用。选中文献后点「整篇解析」可针对全文提问；在阅读器中选中文字后点「引用选中」或浮层「Add to Chat」可针对选中内容提问；输入问题点「发送」即可对话（若有已添加的选中/全文会一并作为上下文）。可随时点「新对话」清空重来。",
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
          pendingContext = null;
          self.data.pendingAddToChatContext = null;
          self.data.sidebarSetPendingContext?.(null);
          self.data.standaloneSetPendingContext?.(null);
          updatePendingUI();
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

        const onHistoryClick = () => {
          if (!historyDropdown) return;
          const open = historyDropdown.style.display === "block";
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
        };
        doc.addEventListener("click", (e: Event) => {
          const t = e.target as Node;
          if (historyDropdown && historyBtn && !historyDropdown.contains(t) && !historyBtn.contains(t)) {
            historyDropdown.style.display = "none";
          }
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
          const userMsgDiv = doc.createElementNS(NS, "div");
          userMsgDiv.setAttribute("class", "chat-bubble user-bubble");
          if (contextText) {
            const chipLabel = contextText.includes("【整篇文档】") ? "已引用：选中+整篇" : "已引用选中内容";
            userMsgDiv.innerHTML = `<div class="context-chip">${escapeHtml(chipLabel)}</div>` + escapeHtml(userPrompt).replace(/\n/g, "<br/>");
          } else {
            userMsgDiv.innerHTML = escapeHtml(userPrompt).replace(/\n/g, "<br/>");
          }
          container.appendChild(userMsgDiv);
          container.scrollTop = container.scrollHeight;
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

        const onAskSelectionClick = async () => {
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
        };

        /** 获取当前条目的全文（带缓存，同一文献只拉取一次） */
        const getFullTextForCurrentItem = (): Promise<string> =>
          self.getFullTextForItemCached(self.data.currentItem ?? null);

        const onAskFullDocClick = async () => {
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
        };
        const onParseClick = () => {
          if (!self.mineru) {
            addAssistantBubble(
              simpleMarkdown("请在首选项中配置 MinerU Token 后使用「MinerU 解析」功能。"),
            );
            return;
          }
          addAssistantBubble(
            simpleMarkdown("MinerU 解析：请选择要解析的 PDF 附件后，在后续版本中将支持一键解析。"),
          );
        };

        /** Add to Chat：将当前选中 + 整篇文档设为上下文，并同步到全局与悬浮窗 */
        const onAddToChatClick = async () => {
          const selection = await getCurrentReaderSelection();
          const fullText = await getFullTextForCurrentItem();
          const hasSelection = selection.trim().length > 0;
          const hasFull = fullText.trim().length > 0;
          if (!hasSelection && !hasFull) {
            addAssistantBubble(
              simpleMarkdown("请先在左侧选中一条文献，并在阅读器中选中文字（可选）；或确保该条目有已索引的 PDF/HTML 全文。"),
            );
            return;
          }
          const parts: string[] = [];
          if (hasSelection) parts.push("【选中内容】\n" + selection.trim());
          if (hasFull) parts.push("【整篇文档】\n" + fullText.trim());
          const combined = parts.join("\n\n");
          pendingContext = combined;
          self.data.pendingAddToChatContext = combined;
          self.data.standaloneSetPendingContext?.(combined);
          updatePendingUI();
          inputEl.focus();
        };

        const performSend = async () => {
          try {
            const input = (root.querySelector("#gemini-chat-input") as HTMLTextAreaElement)?.value?.trim();
            if (!input) return;
            let context: string;
            if (self.data.pendingAddToChatContext) {
              context = self.data.pendingAddToChatContext;
              self.data.pendingAddToChatContext = null;
              pendingContext = null;
              self.data.sidebarSetPendingContext?.(null);
              self.data.standaloneSetPendingContext?.(null);
              updatePendingUI();
            } else if (pendingContext) {
              context = pendingContext;
              pendingContext = null;
              self.data.sidebarSetPendingContext?.(null);
              self.data.standaloneSetPendingContext?.(null);
              updatePendingUI();
            } else {
              context = await getCurrentReaderSelection();
            }
            await askWithContext(input, context);
          } catch (e: any) {
            addAssistantBubble(
              '<span style="color:#c62828">发送失败: ' + escapeHtml(e?.message ?? String(e)) + "</span>",
            );
          }
        };

        inputEl.addEventListener("keydown", (e: Event) => {
          const ke = e as KeyboardEvent;
          if (ke.key === "Enter" && !ke.shiftKey) {
            ke.preventDefault();
            performSend();
          }
        });

        root.addEventListener("click", (e: Event) => {
          const t = e.target as HTMLElement;
          const btn = t?.closest?.("[id^='gemini-']");
          if (!btn?.id) return;
          e.preventDefault();
          if (btn.id === "gemini-send-btn") performSend();
          else if (btn.id === "gemini-history-btn") onHistoryClick();
          else if (btn.id === "gemini-new-chat-btn" || btn.id === "gemini-clear-btn") startNewChat();
          else if (btn.id === "gemini-parse-btn") onParseClick();
          else if (btn.id === "gemini-add-to-chat-btn") onAddToChatClick();
          else if (btn.id === "gemini-ask-selection-btn") onAskSelectionClick();
          else if (btn.id === "gemini-ask-full-doc-btn") onAskFullDocClick();
        });
  }
}

export default Addon;
