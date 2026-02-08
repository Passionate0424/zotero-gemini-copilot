/**
 * 离线逻辑模拟测试
 * 验证 LLM 逻辑是否能正确拼接 Context 并调用 CLI/API
 */
const { LLMProvider } = require('./src/lib/llm.ts'); 

// 模拟 Zotero 环境
global.Zotero = {
  debug: console.log,
  Prefs: {
    get: (key) => {
      const prefs = {
        'extensions.zotero.geminicopilot.llmType': 'local',
        'extensions.zotero.geminicopilot.model': 'gemini-1.5-pro'
      };
      return prefs[key];
    }
  }
};

async function testOfflineWorkflow() {
  console.log("=== Testing Offline Workflow ===");
  
  const llm = new LLMProvider({ type: 'local' });
  
  const mockPDFText = "Abstract: This paper presents a new method for Zotero plugin development...";
  const userQuery = "What is this paper about?";
  
  console.log("User asks:", userQuery);
  console.log("Injecting Context (length):", mockPDFText.length);
  
  // 模拟调用 ask (实际运行会由于 gemini cli 未验证失败，但我们可以测试 prompt 生成)
  // 我们修改 llm.ts 打印出最终发送给 shell 的命令
  const originalAskLocal = llm.askLocal;
  llm.askLocal = async (prompt) => {
    console.log("\n[PROMPT DEBUG]:");
    console.log(prompt);
    return "SUCCESS_STUB";
  };

  await llm.ask(userQuery, mockPDFText);
}

testOfflineWorkflow();
