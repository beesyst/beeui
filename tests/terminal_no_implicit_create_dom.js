const path = require("node:path");
const beeAgentRoot = path.resolve(__dirname, "../../beeagent");
const playwrightModule = process.env.BEEAGENT_PLAYWRIGHT_MODULE || require.resolve("playwright-core", { paths: [beeAgentRoot] });
const { chromium } = require(playwrightModule);
const assert = require("node:assert/strict");
const chrome = process.env.BEEAGENT_BROWSER_EXECUTABLE || require("node:child_process").execFileSync("which", ["google-chrome"], { encoding: "utf8" }).trim();
const script = path.resolve(__dirname, "../src/beeui_module/web/static/js/managed_terminal.js");
const actions = { create: "beescan_terminal_create", execute: "beescan_terminal_execute", close: "beescan_terminal_close" };
function terminal(state) {
  const context = JSON.stringify({ case_id: state.case, revision: String(state.revision), nonce: "nonce-" + state.revision });
  const tabs = state.tabs.map((id, index) => '<a data-terminal-session-link data-terminal-id="' + id + '" href="/beescan?run_id=' + state.case + '&panel=terminal&terminal_session=' + id + '">Shell ' + (index + 1) + '</a><button data-terminal-close="' + id + '">×</button>').join("");
  const history = state.history.map(item => '<div data-terminal-history="' + item.command + '"><pre>' + item.stdout + '</pre></div>').join("");
  return '<section data-workspace-panel="terminal"><div data-managed-terminal data-terminal-context=\'' + context + '\' data-terminal-actions=\'' + JSON.stringify(actions) + '\' data-terminal-selected="' + state.selected + '"><button data-terminal-create>+</button>' + tabs + history + (state.selected ? '<form data-terminal-form><input name="command"></form>' : '') + '<p data-terminal-error hidden></p></div></section>';
}
(async () => {
  const browser = await chromium.launch({ executablePath: chrome, headless: true, chromiumSandbox: true });
  try {
    const page = await browser.newPage(); const errors = [], navigations = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("request", request => { if (request.isNavigationRequest() && request.frame() === page.mainFrame()) navigations.push(request.url()); });
    await page.route("http://beeui.test/**", route => route.fulfill({ status: 200, body: "<!doctype html>" }));
    await page.goto("http://beeui.test/beescan?run_id=case-a&lang=ru");
    await page.setContent('<div data-canvas-workspace data-workspace-case-id="case-a"><div data-graph-workspace></div>' + terminal({ case: "case-a", revision: 1, tabs: ["a", "b"], selected: "a", history: [] }) + '</div>');
    await page.evaluate(() => {
      window.__state = { case: "case-a", revision: 1, tabs: ["a", "b"], selected: "a", history: [] }; window.__posts = []; window.__gets = [];
      window.__markup = function (s) {
        const c = JSON.stringify({ case_id: s.case, revision: String(s.revision), nonce: "nonce-" + s.revision });
        const t = s.tabs.map((id, i) => '<a data-terminal-session-link data-terminal-id="' + id + '" href="/beescan?run_id=' + s.case + '&panel=terminal&terminal_session=' + id + '">Shell ' + (i + 1) + '</a><button data-terminal-close="' + id + '">×</button>').join("");
        const h = s.history.map(x => '<div data-terminal-history="' + x.command + '"><pre>' + x.stdout + '</pre></div>').join("");
        return '<section data-workspace-panel="terminal"><div data-managed-terminal data-terminal-context=\'' + c + '\' data-terminal-actions=\'' + JSON.stringify({ create: "beescan_terminal_create", execute: "beescan_terminal_execute", close: "beescan_terminal_close" }) + '\' data-terminal-selected="' + s.selected + '"><button data-terminal-create>+</button>' + t + h + (s.selected ? '<form data-terminal-form><input name="command"></form>' : '') + '<p data-terminal-error hidden></p></div></section>';
      };
      window.fetch = async function (input, options) {
        const url = new URL(typeof input === "string" ? input : input.url, location.href);
        if (url.pathname === "/auth/csrf") return { ok: true, json: async () => ({ data: { csrf_token: "csrf" } }) };
        if (url.pathname === "/api/actions/execute") { const p = JSON.parse(options.body); const s = window.__state; window.__posts.push(p); if (p.action_id === "beescan_terminal_create") { s.tabs.push("c"); s.selected = "c"; } if (p.action_id === "beescan_terminal_execute") s.history.push({ command: p.payload.command, stdout: "/case\n" }); if (p.action_id === "beescan_terminal_close") { s.tabs = s.tabs.filter(x => x !== p.payload.tab_id); s.selected = s.tabs[0] || ""; } s.revision++; return { ok: true, json: async () => ({ ok: true, data: { tab_id: s.selected } }) }; }
        if (url.pathname === "/api/beescan/status") return { ok: true, json: async () => ({ ok: true, data: { presentation: { canvas_graph: { canvas_key: "case-a", nodes: [], edges: [] }, canvas_composer: { args: { case_id: window.__state.case, revision: String(window.__state.revision), nonce: "nonce-" + window.__state.revision } } } } }) };
        if (url.searchParams.get("terminal_session")) window.__state.selected = url.searchParams.get("terminal_session");
        window.__gets.push(url.href); return { ok: true, text: async () => window.__markup(window.__state) };
      };
    });
    await page.addScriptTag({ path: script }); await page.evaluate(() => window.beeuiInitManagedTerminal(document)); const before = navigations.length;
    await page.locator('[data-terminal-session-link][data-terminal-id="b"]').click(); await page.waitForFunction(() => document.querySelector("[data-managed-terminal]").dataset.terminalSelected === "b");
    await page.locator("[data-terminal-create]").click(); await page.waitForFunction(() => document.querySelector("[data-managed-terminal]").dataset.terminalSelected === "c");
    await page.locator('[data-terminal-form] input').fill("pwd"); await page.locator('[data-terminal-form]').press("Enter"); await page.waitForFunction(() => document.body.textContent.includes("/case"));
    await page.locator('[data-terminal-close="c"]').click(); await page.waitForFunction(() => !document.querySelector('[data-terminal-session-link][data-terminal-id="c"]'));
    const result = await page.evaluate(() => ({ posts: window.__posts, gets: window.__gets, revision: JSON.parse(document.querySelector("[data-managed-terminal]").dataset.terminalContext).revision }));
    assert.deepEqual(result.posts.map(x => x.action_id), [actions.create, actions.execute, actions.close]); assert(result.gets.length >= 4); assert.equal(result.revision, "4"); assert.equal(navigations.length, before); assert.deepEqual(errors, []);
    console.log("terminal DOM regression passed");
  } finally { await browser.close(); }
})().catch(error => { console.error(error.stack); process.exitCode = 1; });
