const fs = require("node:fs");
const path = require("node:path");
const beeAgentRoot = path.resolve(__dirname, "../../beeagent");
const playwrightModule = process.env.BEEAGENT_PLAYWRIGHT_MODULE || require.resolve("playwright-core", { paths: [beeAgentRoot] });
const { chromium } = require(playwrightModule);
const chrome = process.env.BEEAGENT_BROWSER_EXECUTABLE || "/usr/bin/google-chrome";
const source = fs.readFileSync(path.resolve(__dirname, "../src/beeui_module/web/static/js/beeui.js"), "utf8");
const createStart = source.indexOf("    function createCase(openInNewTab) {");
const createEnd = source.indexOf("    var closeRowOverlay", createStart);
if (createStart < 0 || createEnd < 0) throw new Error("Case creation handler is unavailable");
const createSource = source.slice(createStart, createEnd);
const clickStart = source.indexOf('    if (createButton) createButton.addEventListener("click", function (event) {');
const clickEnd = source.indexOf("    var closeRowOverlay", clickStart);
const clickHandlers = source.slice(clickStart, clickEnd);

async function setup(page, shouldFail) {
  await page.route("http://beeui.test/**", (route) => route.fulfill({ status: 200, body: "<!doctype html>" }));
  await page.goto("http://beeui.test/beescan?run_id=case-current");
  await page.setContent(`<html lang="en"><body data-beeui-route-prefix=""><main data-canvas-workspace data-workspace-case-id="case-current" data-workspace-status-href="/api/beescan/status"><button type="button" data-workspace-new-case='{"action_id":"create_case","args":{"case_id":"case-current"}}'>+</button><p data-workspace-case-error hidden></p><p data-workspace-bootstrap-status hidden></p></main></body></html>`);
  await page.evaluate(({ createSource, clickHandlers, shouldFail }) => {
    const workspace = document.querySelector("[data-canvas-workspace]");
    const createButton = workspace.querySelector("[data-workspace-new-case]");
    const caseError = workspace.querySelector("[data-workspace-case-error]");
    let keepEmptyAfterDelete = false;
    const emptyAfterDeleteKey = "test";
    const bootstrap = false;
    const showCaseError = (message) => {
      caseError.textContent = message;
      caseError.hidden = !message;
    };
    window.__posts = [];
    sessionStorage.removeItem("case-create-test-posts");
    window.fetch = async () => ({
      ok: true,
      json: async () => ({ ok: true, data: { case_selector: { new_action: { action_id: "create_case", args: { nonce: "fresh" } } } } })
    });
    window.requestBoundedAction = async (_kind, payload, _lang, onAttempt) => {
      onAttempt();
      window.__posts.push(payload);
      sessionStorage.setItem("case-create-test-posts", String(window.__posts.length));
      if (shouldFail) throw new Error("connection lost");
      return { ok: true, data: { case_id: "case-created" } };
    };
    const createCase = new Function("workspace", "createButton", "bootstrap", "showCaseError", "keepEmptyAfterDelete", "emptyAfterDeleteKey", createSource + "; return createCase;")(
      workspace, createButton, bootstrap, showCaseError, keepEmptyAfterDelete, emptyAfterDeleteKey
    );
    new Function("createButton", "keepEmptyAfterDelete", "emptyAfterDeleteKey", "createCase", clickHandlers)(
      createButton, keepEmptyAfterDelete, emptyAfterDeleteKey, createCase
    );
  }, { createSource, clickHandlers, shouldFail });
}

(async () => {
  const browser = await chromium.launch({ executablePath: chrome, headless: true, chromiumSandbox: true });
  try {
    const context = await browser.newContext();
    await context.route("http://beeui.test/**", (route) => route.fulfill({ status: 200, body: "<!doctype html>" }));
    const page = await context.newPage();
    await setup(page, false);
    const currentUrl = page.url();
    const popupPromise = context.waitForEvent("page");
    await page.locator("[data-workspace-new-case]").click({ button: "middle" });
    const popup = await popupPromise;
    await popup.waitForURL(/run_id=case-created/);
    const success = await page.evaluate(() => ({
      posts: window.__posts.length,
      url: location.href,
      errorHidden: document.querySelector("[data-workspace-case-error]").hidden
    }));
    const opener = await popup.evaluate(() => window.opener === null);
    if (success.posts !== 1 || success.url !== currentUrl || !success.errorHidden || !opener) {
      throw new Error("Middle click changed the current Case, duplicated creation, or retained an opener");
    }
    const failedPage = await context.newPage();
    await setup(failedPage, true);
    const failedPopupPromise = context.waitForEvent("page");
    await failedPage.locator("[data-workspace-new-case]").click({ button: "middle" });
    const failedPopup = await failedPopupPromise;
    await failedPage.waitForFunction(() => window.__posts.length === 1);
    await failedPage.waitForTimeout(100);
    const failure = await failedPage.evaluate(() => ({
      posts: window.__posts.length,
      url: location.href,
      error: document.querySelector("[data-workspace-case-error]").textContent
    }));
    if (!failedPopup.isClosed() || failure.posts !== 1 || failure.url !== currentUrl || !/Could not confirm Case creation/.test(failure.error)) {
      throw new Error("Failed creation retried automatically or changed the current Case");
    }
    const normalPage = await context.newPage();
    await setup(normalPage, false);
    await normalPage.locator("[data-workspace-new-case]").click();
    await normalPage.waitForURL(/run_id=case-created/);
    const normalPosts = await normalPage.evaluate(() => Number(sessionStorage.getItem("case-create-test-posts")));
    console.log(JSON.stringify({
      normalClickCreatesOneCase: normalPosts === 1,
      middleClickCreatesOneCase: success.posts === 1,
      currentCasePreserved: success.url === currentUrl,
      openerIsNull: opener,
      uncertainPostNotRetried: failure.posts === 1
    }));
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error.stack); process.exitCode = 1; });
