const { chromium } = require("/home/bee/.npm/_npx/e41f203b7505f1fb/node_modules/playwright-core");

const chrome = "/usr/bin/google-chrome";
const cytoscape = "/home/bee/Pro/beeui/src/beeui_module/web/static/vendor/cytoscape/cytoscape.min.js";
const research = "/home/bee/Pro/beeui/src/beeui_module/web/static/js/research.js";
const node = (id, kind, label, status = "RUNNING") => ({ id, kind, label, status, position_key: "a".repeat(Math.max(0, 64 - id.length)) + "b".repeat(Math.min(64, id.length)) });
const projection = (nodes, edges = []) => ({ canvas_key: "case-a", nodes, edges });

(async () => {
  const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ["--no-sandbox"] });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await page.setContent(`<div class="beeui-canvas-workspace" data-canvas-workspace data-workspace-case-id="case-a"><div data-beeui-research data-graph-workspace="case-a"><p data-graph-runtime-status hidden></p><input data-graph-search><select data-graph-kind><option value=""></option></select><p data-graph-empty hidden></p><details data-graph-list><summary>Nodes</summary><div class="list-group"></div></details><div data-graph-controls><button data-graph-fit></button><button data-graph-reset></button><output data-graph-zoom-output></output></div><div data-graph-filters></div><div data-graph-canvas></div><script type="application/json" data-graph-data>{"nodes":[],"edges":[]}</script></div><div data-workspace-graph-navigation><input data-workspace-graph-search><div data-workspace-graph-nodes></div><details><ul></ul></details></div></div>`);
    await page.addScriptTag({ path: cytoscape });
    await page.evaluate(() => { const real = window.cytoscape; window.__graphCreations = 0; window.cytoscape = function (options) { const graph = real(options); window.__graph = graph; window.__graphCreations += 1; return graph; }; });
    await page.addScriptTag({ path: research });
    await page.evaluate(() => window.beeuiInitResearch(document));
    const apply = async (value) => page.evaluate((next) => document.querySelector("[data-beeui-research]").beeuiUpdateGraph(next), value);
    if (await page.evaluate(() => window.__graph.nodes().length) !== 0) throw new Error("initial graph must be empty");
    const run = node("run-a", "execution", "Case / Run");
    const discovery = node("discovery-a", "action", "Discovery");
    const observation = node("http-a", "observation", "HTTP observation");
    const verification = node("verify-a", "finding", "Verification", "COMPLETED");
    await apply(projection([run]));
    await apply(projection([run, discovery], [{ id: "edge-a", source: "run-a", target: "discovery-a", label: "runs" }]));
    await apply(projection([run, discovery, observation], [{ id: "edge-a", source: "run-a", target: "discovery-a", label: "runs" }, { id: "edge-b", source: "discovery-a", target: "http-a", label: "observed" }]));
    await apply(projection([{ ...run, status: "COMPLETED" }, discovery, observation, verification], [{ id: "edge-a", source: "run-a", target: "discovery-a", label: "runs" }, { id: "edge-b", source: "discovery-a", target: "http-a", label: "observed" }, { id: "edge-c", source: "http-a", target: "verify-a", label: "verified" }]));
    await apply(projection([{ ...run, status: "COMPLETED" }, discovery, verification], [{ id: "edge-a", source: "run-a", target: "discovery-a", label: "runs" }, { id: "edge-c", source: "discovery-a", target: "verify-a", label: "verified" }]));
    const state = await page.evaluate(() => ({ nodes: window.__graph.nodes().length, nav: document.querySelectorAll("[data-workspace-node-select]").length, edges: document.querySelectorAll("[data-workspace-graph-navigation] li").length, caseId: document.querySelector("[data-canvas-workspace]").dataset.workspaceCaseId, focused: document.querySelector("[data-beeui-research]").beeuiFocusNode("verify-a"), selected: window.__graph.$("node:selected").id(), creations: window.__graphCreations }));
    if (JSON.stringify(state) !== JSON.stringify({ nodes: 3, nav: 3, edges: 2, caseId: "case-a", focused: true, selected: "verify-a", creations: 1 }) || errors.length) throw new Error("live graph state mismatch: " + JSON.stringify({ state, errors }));
  } finally { await browser.close(); }
})().catch((error) => { console.error(error); process.exitCode = 1; });
