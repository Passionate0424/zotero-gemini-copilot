(function() {
  var addon = "ZoteroGeminiCopilot";
  function doInject() {
    try {
      if (window.opener && window.opener.Zotero && window.opener.Zotero[addon]) {
        window.opener.Zotero[addon].injectCopilotPanel(window);
      }
    } catch (e) {}
  }
  if (document.readyState === "complete") {
    setTimeout(doInject, 0);
  } else {
    window.addEventListener("load", function() { setTimeout(doInject, 0); }, { once: true });
  }
})();
