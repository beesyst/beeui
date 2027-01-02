const fs = require("node:fs");
const path = require("node:path");
const beeAgentRoot = path.resolve(__dirname, "../../beeagent");
const playwrightModule = process.env.BEEAGENT_PLAYWRIGHT_MODULE || require.resolve("playwright-core", { paths: [beeAgentRoot] });
const { chromium } = require(playwrightModule);
const chrome = process.env.BEEAGENT_BROWSER_EXECUTABLE || require("node:child_process").execFileSync("which", ["google-chrome"], { encoding: "utf8" }).trim();
const source = fs.readFileSync(path.resolve(__dirname, "../src/beeui_module/web/static/js/beeui.js"), "utf8");
const renameStart = source.indexOf('workspace.addEventListener("click", function (event) {\n      var title = event.target.closest("[data-workspace-title-rename]");');
const renameEnd = source.indexOf("    function openResultCard", renameStart);
const refreshStart = source.indexOf("workspace.beeuiRefreshCaseHeader = async function (projectedHeader)");
const refreshEnd = source.indexOf("    function stopNetworkRefresh()", refreshStart);
if (renameStart < 0 || renameEnd < 0 || refreshStart < 0 || refreshEnd < 0) throw new Error("Case title handlers are unavailable");
const renameHandler = source.slice(renameStart, renameEnd);
const refreshHandler = source.slice(refreshStart, refreshEnd);

async function run() {
  const browser = await chromium.launch({ executablePath: chrome, headless: true, chromiumSandbox: true });
  try {
    const page = await browser.newPage();
    await page.setContent(`<html lang="en"><body><main id="workspace" data-canvas-workspace>
      <button type="button" data-workspace-case-title data-workspace-title-rename='{"action_id":"beescan_case_rename","args":{"case_id":"case-a"},"fields":[]}'>Case A</button>
      <p data-workspace-case-error hidden></p><div data-chat-notice></div><section data-beeui-chat></section>
    </main></body></html>`);
    await page.evaluate(({ renameHandler, refreshHandler }) => {
      const workspace = document.querySelector("[data-canvas-workspace]");
      const title = workspace.querySelector("[data-workspace-case-title]");
      const chat = workspace.querySelector("[data-beeui-chat]");
      window.renameActions = [];
      chat.addEventListener("beeuiworkspaceaction", (event) => window.renameActions.push(event.detail.action.action_id));
      new Function("workspace", renameHandler)(workspace);
      let readFails = true;
      window.retryRenameRead = null;
      const activeCaseId = () => "case-a";
      const readCaseHeader = async () => {
        if (readFails) {
          readFails = false;
          throw Object.assign(new Error("Case is updating"), { status: 409, code: "case_updating" });
        }
        return { case_id: "case-a", title: "Case A", version: "a".repeat(64), rename: { action_id: "beescan_case_rename", args: { case_id: "case-a", nonce: "n" }, fields: [{ value: "Case A" }], disabled: false } };
      };
      const updateCaseRow = () => {};
      const offerReadRetry = (_error, retry) => { window.retryRenameRead = retry; };
      new Function("workspace", "activeCaseId", "readCaseHeader", "updateCaseRow", "offerReadRetry", "var headerGeneration = 0;" + refreshHandler)(workspace, activeCaseId, readCaseHeader, updateCaseRow, offerReadRetry);
    }, { renameHandler, refreshHandler });
    const title = page.locator("[data-workspace-case-title]");
    await title.click();
    await title.press("Enter");
    await title.press("Space");
    await title.evaluate((button) => { button.disabled = true; button.click(); });
    const actions = await page.evaluate(() => window.renameActions);
    if (actions.length !== 3 || actions.some((action) => action !== "beescan_case_rename")) throw new Error("Single click or keyboard did not open Rename exactly once");
    const refresh = await page.evaluate(async () => {
      const workspace = document.querySelector("[data-canvas-workspace]");
      const titleButton = workspace.querySelector("[data-workspace-case-title]");
      await workspace.beeuiRefreshCaseHeader();
      return { disabled: titleButton.disabled, error: workspace.querySelector("[data-workspace-case-error]").textContent, retry: typeof window.retryRenameRead === "function" };
    });
    if (!refresh.disabled || !refresh.retry || !/updating/i.test(refresh.error)) throw new Error("Failed header read did not preserve authority and show recovery state");
    const restoredDisabled = await page.evaluate(async () => {
      await window.retryRenameRead();
      return document.querySelector("[data-workspace-case-title]").disabled;
    });
    if (restoredDisabled) throw new Error("Fresh server projection did not restore Rename availability");
    console.log(JSON.stringify({ singleClick: true, keyboard: true, unauthorizedDisabled: true, transientReadRecovery: true, authoritativeEnable: true }));
  } finally {
    await browser.close();
  }
}

run().catch((error) => { console.error(error); process.exitCode = 1; });
