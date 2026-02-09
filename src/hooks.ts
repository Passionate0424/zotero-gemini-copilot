import {
  BasicExampleFactory,
  HelperExampleFactory,
  KeyExampleFactory,
  PromptExampleFactory,
  UIExampleFactory,
} from "./modules/examples";
import { getString, initLocale } from "./utils/locale";
import { registerPrefsScripts } from "./modules/preferenceScript";
import { createZToolkit } from "./utils/ztoolkit";

let columnsAndSectionRegistered = false;

async function onStartup() {
  await Promise.all([
    Zotero.initializationPromise,
    Zotero.unlockPromise,
    Zotero.uiReadyPromise,
  ]);

  initLocale();

  BasicExampleFactory.registerPrefs();

  BasicExampleFactory.registerNotifier();

  // 关闭模板快捷键示例，避免出现「A Smaller!」等无关弹窗
  // KeyExampleFactory.registerShortcuts();

  // 列与侧栏改到 onMainWindowLoad 中注册，避免在 onStartup 触发 DB 事务导致 Waiting for DB transaction 阻塞
  // await UIExampleFactory.registerExtraColumn();
  // await UIExampleFactory.registerExtraColumnWithCustomCell();
  // UIExampleFactory.registerItemPaneSection();

  // 关闭模板的「自定义信息行」，避免 itemBox 刷新时 Node.insertBefore 报错
  // UIExampleFactory.registerItemPaneCustomInfoRow();
  addon.init();

  await Promise.all(
    Zotero.getMainWindows().map((win) => onMainWindowLoad(win)),
  );

  // Mark initialized as true to confirm plugin loading status
  // outside of the plugin (e.g. scaffold testing process)
  addon.data.initialized = true;
}

async function onMainWindowLoad(win: _ZoteroTypes.MainWindow): Promise<void> {
  // Create ztoolkit for every window
  addon.data.ztoolkit = createZToolkit();

  win.MozXULElement.insertFTLIfNeeded(
    `${addon.data.config.addonRef}-mainWindow.ftl`,
  );

  const popupWin = new ztoolkit.ProgressWindow(addon.data.config.addonName, {
    closeOnClick: true,
    closeTime: -1,
  })
    .createLine({
      text: getString("startup-begin"),
      type: "default",
      progress: 0,
    })
    .show();

  await Zotero.Promise.delay(1000);
  popupWin.changeLine({
    progress: 30,
    text: `[30%] ${getString("startup-begin")}`,
  });

  // 主窗口就绪后再注册列与侧栏，避免 onStartup 时触发 DB 事务等待
  if (!columnsAndSectionRegistered) {
    columnsAndSectionRegistered = true;
    UIExampleFactory.registerExtraColumn();
    UIExampleFactory.registerExtraColumnWithCustomCell();
    // 不注册模板的「插件模板: 条目信息」侧栏，只保留 Gemini Copilot 侧栏
    // UIExampleFactory.registerItemPaneSection();
    // 同步注册 Gemini Copilot 侧栏，使右侧边栏在首次构建时即包含该 tab
    addon.registerItemPaneSection();
  }

  addon.registerSidebarContextListener(win as Window);

  UIExampleFactory.registerStyleSheet(win);

  UIExampleFactory.registerRightClickMenuItem();

  addon.registerToolbarButton(win as Window);
  ztoolkit.Menu.register("menuTools", {
    tag: "menuitem",
    id: "zotero-gemini-copilot-tools-menuitem",
    label: "Gemini Copilot",
    icon: `chrome://${addon.data.config.addonRef}/content/icons/favicon@0.5x.png`,
    commandListener: () => addon.openStandalonePanel(),
  });

  UIExampleFactory.registerRightClickMenuPopup(win);

  UIExampleFactory.registerWindowMenuWithSeparator();

  PromptExampleFactory.registerNormalCommandExample();

  PromptExampleFactory.registerAnonymousCommandExample(win);

  PromptExampleFactory.registerConditionalCommandExample();

  await Zotero.Promise.delay(1000);

  popupWin.changeLine({
    progress: 100,
    text: `[100%] ${getString("startup-finish")}`,
  });
  popupWin.startCloseTimer(5000);

  // 测试用：若 pref 开启则 3 秒后自动打开 Copilot 面板（便于无界面环境验证）
  try {
    const autoOpen =
      (Zotero.Prefs.get(`${addon.data.config.prefsPrefix}.autoOpenTest`) as boolean) === true;
    if (autoOpen) {
      (win as Window & { setTimeout: typeof setTimeout }).setTimeout(() => {
        addon.openStandalonePanel();
      }, 3000);
    }
  } catch (_) {}
}

async function onMainWindowUnload(win: Window): Promise<void> {
  ztoolkit.unregisterAll();
  addon.data.dialog?.window?.close();
}

function onShutdown(): void {
  // 不主动 unregisterSection：Zotero 在插件禁用时已按 pluginID 自动注销所有 section，再调会报 "Can't remove unknown option"
  ztoolkit.unregisterAll();
  addon.data.dialog?.window?.close();
  // Remove addon object
  addon.data.alive = false;
  // @ts-expect-error - Plugin instance is not typed
  delete Zotero[addon.data.config.addonInstance];
}

/**
 * This function is just an example of dispatcher for Notify events.
 * Any operations should be placed in a function to keep this funcion clear.
 */
async function onNotify(
  event: string,
  type: string,
  ids: Array<string | number>,
  extraData: { [key: string]: any },
) {
  // You can add your code to the corresponding notify type
  ztoolkit.log("notify", event, type, ids, extraData);
  if (
    event == "select" &&
    type == "tab" &&
    extraData[ids[0]].type == "reader"
  ) {
    BasicExampleFactory.exampleNotifierCallback();
  } else {
    return;
  }
}

/**
 * This function is just an example of dispatcher for Preference UI events.
 * Any operations should be placed in a function to keep this funcion clear.
 * @param type event type
 * @param data event data
 */
async function onPrefsEvent(type: string, data: { [key: string]: any }) {
  switch (type) {
    case "load":
      registerPrefsScripts(data.window);
      break;
    default:
      return;
  }
}

function onShortcuts(type: string) {
  switch (type) {
    case "larger":
      KeyExampleFactory.exampleShortcutLargerCallback();
      break;
    case "smaller":
      KeyExampleFactory.exampleShortcutSmallerCallback();
      break;
    default:
      break;
  }
}

function onDialogEvents(type: string) {
  switch (type) {
    case "dialogExample":
      HelperExampleFactory.dialogExample();
      break;
    case "clipboardExample":
      HelperExampleFactory.clipboardExample();
      break;
    case "filePickerExample":
      HelperExampleFactory.filePickerExample();
      break;
    case "progressWindowExample":
      HelperExampleFactory.progressWindowExample();
      break;
    case "vtableExample":
      HelperExampleFactory.vtableExample();
      break;
    default:
      break;
  }
}

// Add your hooks here. For element click, etc.
// Keep in mind hooks only do dispatch. Don't add code that does real jobs in hooks.
// Otherwise the code would be hard to read and maintain.

export default {
  onStartup,
  onShutdown,
  onMainWindowLoad,
  onMainWindowUnload,
  onNotify,
  onPrefsEvent,
  onShortcuts,
  onDialogEvents,
};
