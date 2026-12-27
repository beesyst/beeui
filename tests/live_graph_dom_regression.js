const path = require("node:path");
const beeAgentRoot = path.resolve(__dirname, "../../beeagent");
const playwrightModule = process.env.BEEAGENT_PLAYWRIGHT_MODULE || require.resolve("playwright-core", { paths: [beeAgentRoot] });
const { chromium } = require(playwrightModule);

const chrome = process.env.BEEAGENT_BROWSER_EXECUTABLE || require("node:child_process").execFileSync("which", ["google-chrome"], { encoding: "utf8" }).trim();
const cytoscape = path.resolve(__dirname, "../src/beeui_module/web/static/vendor/cytoscape/cytoscape.min.js");
const research = path.resolve(__dirname, "../src/beeui_module/web/static/js/research.js");
const tablerCss = path.resolve(__dirname, "../src/beeui_module/web/static/vendor/tabler/css/tabler.min.css");
const node = (id, kind, label, status = "RUNNING") => ({ id, kind, label, status, position_key: "a".repeat(Math.max(0, 64 - id.length)) + "b".repeat(Math.min(64, id.length)) });
const projection = (nodes, edges = []) => ({ canvas_key: "case-a", nodes, edges });

async function createGraph(browser, width, height, initialProjection = projection([])) {
  const page = await browser.newPage({ viewport: { width, height } });
  const errors = [];
  const categoryTypes = { domains: { types: ["domain", "host"], label: "Domains" }, subdomains: { types: [], label: "Subdomains" }, related_domains: { types: [], label: "Related domains" }, dns: { types: [], label: "DNS" }, certificates: { types: [], label: "Certificates" }, mail: { types: [], label: "Mail" }, profiles: { types: ["account", "profile"], label: "Profiles" }, web_resources: { types: ["service", "resource"], label: "Web resources" } };
  const categoryMarkup = Object.entries(categoryTypes).map(([key, types]) => {
    const count = initialProjection.nodes.filter((item) => item.kind === "entity" && types.types.includes(item.entity_type)).length;
    return `<label class="form-check form-check-inline mb-0"><input class="form-check-input" type="checkbox" data-graph-category="${key}"${count ? " checked" : " disabled"}><span class="form-check-label">${types.label} <span data-graph-category-count="${key}">${count}</span></span></label>`;
  }).join("");
  page.on("pageerror", (error) => errors.push(error.stack || error.message));
  await page.route("http://beeui.test/**", (route) => route.fulfill({
    status: 200,
    contentType: "text/html",
    body: "<!doctype html><html><head></head><body></body></html>"
  }));
  await page.goto("http://beeui.test/");
  await page.setContent(`<style>
    * { box-sizing: border-box; }
    html, body { margin: 0; width: 100%; height: 100%; overflow: hidden; font: 14px sans-serif; }
    [data-canvas-workspace] { position: relative; width: 100vw; height: 100vh; }
    [data-graph-canvas] { position: absolute; inset: 0; width: 100%; height: 100%; background: #fafafa; }
    [data-workspace-graph-navigation] { position: absolute !important; z-index: 4; top: 12px !important; right: 12px !important; left: auto !important; width: 340px !important; max-height: calc(100vh - 72px); overflow: auto; }
    .beeui-graph-toolbar { position: absolute; z-index: 3; right: 8px; bottom: 8px; }
    [data-canvas-chat] { position: absolute; z-index: 2; bottom: 16px; left: 50%; transform: translateX(-50%); width: min(672px, calc(100% - 32px)); height: 76px; background: white; border: 1px solid #aaa; }
    [data-canvas-chat][data-mode="expanded"] { height: 280px; }
    [data-canvas-chat][data-mode="docked"] { top: 48px; bottom: 16px; left: 16px; transform: none; width: min(400px, calc(50% - 12px)); height: auto; }
    [data-canvas-chat][data-mode="compact"] { height: 76px; }
  </style>
  <div data-canvas-workspace><div data-beeui-research data-graph-workspace="case-a" data-canvas-view="true">
    <div data-chat-inspector><h3 data-inspector-title></h3><p data-inspector-context hidden></p><p data-inspector-notice></p></div>
    <p data-graph-runtime-status hidden></p><p data-graph-empty hidden></p>
    <details data-graph-list><summary>Nodes</summary><div class="list-group"></div></details>
    <div class="beeui-graph-toolbar" data-graph-controls><button data-graph-zoom="1.2">Zoom in</button><button data-graph-fit>Fit</button><button data-graph-reset>Reset</button><output data-graph-zoom-output></output></div>
    <div data-graph-canvas></div>
    <script type="application/json" data-graph-data>${JSON.stringify({ nodes: initialProjection.nodes, edges: initialProjection.edges })}</script>
  </div><section data-canvas-chat data-mode="expanded"></section>
  <div data-workspace-graph-navigation class="card"><div class="card-header"><h3 class="card-title">Graph tools</h3></div><div class="card-body"><div data-graph-filters class="d-grid gap-2"><input class="form-control form-control-sm" data-workspace-graph-search data-graph-search type="search" aria-label="Search nodes" placeholder="Search nodes"><div><div class="form-label">Entities</div><div class="d-flex flex-wrap gap-2">${categoryMarkup}</div></div><div><div class="form-label">Vulnerabilities</div><div class="d-flex flex-wrap gap-2"><label class="form-check form-check-inline mb-0"><input class="form-check-input" type="checkbox" data-graph-severity="high" checked><span class="form-check-label">High</span></label><label class="form-check form-check-inline mb-0"><input class="form-check-input" type="checkbox" data-graph-severity="medium" checked><span class="form-check-label">Medium</span></label><label class="form-check form-check-inline mb-0"><input class="form-check-input" type="checkbox" data-graph-severity="low" checked><span class="form-check-label">Low</span></label></div></div></div><div data-workspace-graph-nodes class="list-group list-group-flush mt-3"></div><details><ul></ul></details></div></div></div>`);
  await page.addStyleTag({ path: tablerCss });
  await page.evaluate(() => {
    window.__inspections = [];
    window.beeuiCreateExecutionInspector = function () {
      return {
        open: function (id, title, href, button, context) {
          window.__inspections.push({ id, title, href, context, buttonText: button.textContent });
          const contextNode = document.querySelector("[data-inspector-context]");
          contextNode.textContent = context || "";
          contextNode.hidden = !context;
        },
        cancel: function () {}
      };
    };
    const values = new Map();
    values.set("beeui-graph-viewport:undefined:case-a", JSON.stringify({ zoom: 0.3, pan: { x: 20, y: 20 } }));
    window.__localStorageValues = values;
    Object.defineProperty(window, "localStorage", { value: {
      getItem: (key) => values.has(key) ? values.get(key) : null,
      setItem: (key, value) => values.set(key, String(value))
    } });
    window.__filterListenerCounts = new Map();
    document.querySelectorAll("[data-graph-search], [data-graph-category], [data-graph-severity]").forEach((element) => {
      const key = element.dataset.graphSearch !== undefined ? "search" :
        element.dataset.graphCategory !== undefined ? element.dataset.graphCategory : element.dataset.graphSeverity;
      const add = element.addEventListener.bind(element);
      const remove = element.removeEventListener.bind(element);
      element.addEventListener = (type, handler, options) => {
        if (type === "input" || type === "change") {
          const current = window.__filterListenerCounts.get(key) || { added: 0, removed: 0 };
          current.added += 1; window.__filterListenerCounts.set(key, current);
        }
        return add(type, handler, options);
      };
      element.removeEventListener = (type, handler, options) => {
        if (type === "input" || type === "change") {
          const current = window.__filterListenerCounts.get(key) || { added: 0, removed: 0 };
          current.removed += 1; window.__filterListenerCounts.set(key, current);
        }
        return remove(type, handler, options);
      };
    });
  });
  await page.addScriptTag({ path: cytoscape });
  await page.evaluate(() => {
    const real = window.cytoscape;
    window.cytoscape = function (options) { window.__graph = real(options); return window.__graph; };
  });
  await page.evaluate((initialNodes) => {
    const list = document.querySelector("[data-graph-list] .list-group");
    initialNodes.forEach((item) => {
      const row = document.createElement("div");
      row.className = "list-group-item";
      row.dataset.graphNode = item.id;
      row.dataset.nodePositionKey = item.position_key;
      row.dataset.nodeKind = item.kind;
      row.dataset.nodeEntityType = item.entity_type || "";
      row.dataset.nodeSeverity = item.severity || "";
      row.dataset.nodeStatus = item.status || "";
      row.dataset.nodeResourceState = item.resource_state || "";
      row.dataset.nodePresentationGroup = item.presentation_group_key || "";
      row.dataset.nodePresentationLabel = item.presentation_group_label || "";
      const label = document.createElement("span");
      label.dataset.nodeLabel = "";
      label.textContent = item.label;
      const button = document.createElement("button");
      button.dataset.graphSelect = "";
      row.append(label, button);
      if (item.inspector_href) {
        const inspect = document.createElement("button");
        inspect.dataset.nodeInspect = item.inspector_href;
        inspect.dataset.inspectionId = item.inspector_id;
        inspect.dataset.inspectionContext = item.provenance_note || "";
        row.append(inspect);
      }
      list.append(row);
      const navigationRow = document.createElement("button");
      navigationRow.type = "button";
      navigationRow.dataset.workspaceNodeSelect = item.id;
      navigationRow.dataset.nodeEntityType = item.entity_type || "";
      navigationRow.dataset.nodeSeverity = item.severity || "";
      navigationRow.textContent = item.label;
      document.querySelector("[data-workspace-graph-nodes]").append(navigationRow);
    });
  }, initialProjection.nodes);
  await page.addScriptTag({ path: research });
  await page.evaluate(() => window.beeuiInitResearch(document));
  return { page, errors };
}

async function assertFindingInspector(browser) {
  const finding = {
    ...node("entity:finding-controlled", "entity", "Potential IDOR", "candidate"),
    entity_type: "finding",
    severity: "high",
    evidence_count: 2,
    inspector_id: "execution-run-controlled",
    inspector_href: "/api/beescan/execution?case_id=case-a&run_id=run-controlled&execution_id=execution-run-controlled",
    provenance_note: "Potential access-control issue. Linked by signed own/foreign HTTP evidence and shared response refs. Inspect Evidence; explicitly approve any new check."
  };
  const expected = {
    id: finding.inspector_id,
    title: finding.label,
    href: finding.inspector_href,
    context: "Finding · status candidate. Potential access-control issue. Linked by signed own/foreign HTTP evidence and shared response refs. Inspect Evidence; explicitly approve any new check."
  };
  if (expected.context.length > 180) throw new Error("Finding Inspector context exceeds the shared bound");
  const restored = await createGraph(browser, 1000, 700, projection([finding]));
  const live = await createGraph(browser, 1000, 700);
  const open = async (page) => page.evaluate((id) => {
    window.__graph.getElementById(id).emit("tap");
    return window.__inspections[0];
  }, finding.id);
  try {
    await live.page.evaluate((value) => {
      document.querySelector("[data-beeui-research]").beeuiUpdateGraph(value);
    }, projection([finding]));
    const restoredResult = await open(restored.page);
    const liveResult = await open(live.page);
    for (const [label, result] of [["restored", restoredResult], ["live", liveResult]]) {
      if (!result || result.id !== expected.id || result.title !== expected.title ||
          result.href !== expected.href || result.context !== expected.context) {
        throw new Error(label + " Finding tap did not open the bound Inspector: " + JSON.stringify(result));
      }
    }
    const liveButtonResult = await live.page.evaluate(() => {
      document.querySelector('[data-node-inspect="/api/beescan/execution?case_id=case-a&run_id=run-controlled&execution_id=execution-run-controlled"]').click();
      return window.__inspections[1];
    });
    if (!liveButtonResult || liveButtonResult.id !== expected.id || liveButtonResult.context !== expected.context) {
      throw new Error("live Finding Inspector button did not open the bound details: " + JSON.stringify(liveButtonResult));
    }
    return { inspectorId: expected.id, linkedBy: expected.context };
  } finally {
    await restored.page.close();
    await live.page.close();
  }
}

async function assertGraphFilters(browser) {
  const host = { ...node("entity:host-filter", "entity", "fixture.test"), entity_type: "host", evidence_count: 1 };
  const account = { ...node("entity:account-filter", "entity", "Account"), entity_type: "account", evidence_count: 1 };
  const findings = ["high", "medium", "low"].map((severity) => ({
    ...node("entity:finding-" + severity, "entity", "Finding " + severity),
    entity_type: "finding", severity, evidence_count: 1
  }));
  const graph = await createGraph(browser, 1000, 700, projection([host, account, ...findings]));
  try {
    const categories = await graph.page.locator("[data-graph-category]").evaluateAll((items) => items.map((item) => item.dataset.graphCategory));
    if (JSON.stringify(categories) !== JSON.stringify(["domains", "subdomains", "related_domains", "dns", "certificates", "mail", "profiles", "web_resources"]) ||
        !await graph.page.locator('[data-graph-category="subdomains"]').isDisabled() ||
        !await graph.page.locator('[data-graph-category="dns"]').isDisabled() ||
        await graph.page.locator('[data-graph-category="domains"]').evaluate((input) => !input.parentElement.classList.contains("form-check-inline")) ||
        await graph.page.locator("[data-graph-entity-type], [data-graph-secondary-toggle], details[data-display-settings]").count() !== 0 ||
        await graph.page.locator("[data-graph-filters]").evaluate((filters) => filters.hidden)) {
      throw new Error("Tabler entity categories or unsupported zero-count states differ: " + JSON.stringify(categories));
    }
    const visibleIds = () => graph.page.evaluate(() => window.__graph.nodes(":visible").map((item) => item.id()).sort());
    await graph.page.locator('[data-graph-severity="high"]').evaluate((input) => {
      input.checked = false;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
    let visible = await visibleIds();
    if (!visible.includes(host.id) || !visible.includes(account.id) || visible.includes("entity:finding-high") || visible.length !== 4) {
      throw new Error("High severity toggle filtered non-findings or kept a high finding: " + JSON.stringify(visible));
    }
    await graph.page.locator('[data-graph-category="domains"]').evaluate((input) => {
      input.checked = false;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
    visible = await visibleIds();
    if (visible.includes(host.id) || !visible.includes(account.id) || visible.includes("entity:finding-high")) {
      throw new Error("multi-category and independent severity filters do not compose: " + JSON.stringify(visible));
    }
    await graph.page.locator('[data-graph-category="domains"]').evaluate((input) => {
      input.checked = true;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await graph.page.locator('[data-graph-severity="high"]').evaluate((input) => {
      input.checked = true;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await graph.page.evaluate((value) => document.querySelector("[data-beeui-research]").beeuiUpdateGraph(value), projection([account]));
    const afterUpdate = await graph.page.evaluate(() => ({
      domainDisabled: document.querySelector('[data-graph-category="domains"]').disabled,
      domainCount: document.querySelector('[data-graph-category-count="domains"]').textContent,
      profileDisabled: document.querySelector('[data-graph-category="profiles"]').disabled,
      profileCount: document.querySelector('[data-graph-category-count="profiles"]').textContent,
      ids: window.__graph.nodes(":visible").map((item) => item.id()),
      navigation: Array.from(document.querySelectorAll("[data-workspace-node-select]")).filter((item) => !item.hidden).map((item) => item.dataset.workspaceNodeSelect)
    }));
    if (!afterUpdate.domainDisabled || afterUpdate.domainCount !== "0" || afterUpdate.profileDisabled || afterUpdate.profileCount !== "1" ||
        JSON.stringify(afterUpdate.ids) !== JSON.stringify(["entity:account-filter"]) ||
        JSON.stringify(afterUpdate.navigation) !== JSON.stringify(["entity:account-filter"])) {
      throw new Error("graph update did not refresh evidence-backed category counts or filters: " + JSON.stringify(afterUpdate));
    }
    await graph.page.evaluate(() => window.beeuiDestroyResearch(document));
    const listeners = await graph.page.evaluate(() => Array.from(window.__filterListenerCounts.values()));
    if (listeners.some((item) => item.added !== item.removed)) {
      throw new Error("graph filter listeners were not removed on teardown: " + JSON.stringify(listeners));
    }
    await graph.page.screenshot({ path: "/tmp/bs22-tabler-graph-tools-20261219.png" });
    return { categories, multiCategorySelection: true, severityIndependent: true, zeroCountDisabled: true, synchronizedList: true, filterListenersRemoved: true };
  } finally {
    await graph.page.close();
  }
}

async function assertInitialLiveParity(browser) {
  const nodes = [node("parity-run", "execution", "Run"), node("parity-evidence", "evidence", "Evidence")];
  const edges = [
    { id: "parity-primary", source: "parity-run", target: "parity-evidence", label: "produces" },
    { id: "parity-secondary", source: "parity-run", target: "parity-evidence", label: "supports", secondary: true }
  ];
  const expected = projection(nodes, edges);
  const initial = await createGraph(browser, 1440, 900, expected);
  const live = await createGraph(browser, 1440, 900);
  const apply = (page, value) => page.evaluate((next) => document.querySelector("[data-beeui-research]").beeuiUpdateGraph(next), value);
  try {
    await apply(live.page, expected);
    await apply(live.page, expected);
    const read = (page) => page.evaluate(() => ({
      allNodeCount: window.__graph.nodes().length,
      runtimeStatus: document.querySelector("[data-graph-runtime-status]").textContent,
      initialized: document.querySelector("[data-beeui-research]").dataset.researchInitialized,
      dataText: document.querySelector("[data-graph-data]").textContent.slice(0, 300),
      canvasHidden: document.querySelector("[data-graph-canvas]").hidden,
      controlsHidden: document.querySelector("[data-graph-controls]").hidden,
      nodeIds: window.__graph.nodes().map((item) => item.id()).sort(),
      edgeIds: window.__graph.edges().map((item) => item.id()).sort(),
      visibleEdges: window.__graph.edges().filter((item) => item.style("display") !== "none").map((item) => item.id()).sort(),
      secondaryStyle: window.__graph.getElementById("parity-secondary").style("line-style"),
      secondaryHidden: window.__graph.getElementById("parity-secondary").hidden(),
      secondaryValue: window.__graph.getElementById("parity-secondary").data("secondary"),
      primaryStyle: window.__graph.getElementById("parity-primary").style("line-style"),
      positions: window.__graph.nodes().map((item) => item.position()).sort((a, b) => a.x - b.x || a.y - b.y)
    }));
    const initialBefore = await read(initial.page), liveBefore = await read(live.page);
    if (JSON.stringify(initialBefore.nodeIds) !== JSON.stringify(liveBefore.nodeIds) ||
        JSON.stringify(initialBefore.edgeIds) !== JSON.stringify(liveBefore.edgeIds) ||
        JSON.stringify(initialBefore.visibleEdges) !== JSON.stringify(liveBefore.visibleEdges) ||
        initialBefore.edgeIds.length !== 2 || liveBefore.edgeIds.length !== 2 ||
        initialBefore.visibleEdges.length !== 2 || liveBefore.visibleEdges.length !== 2 ||
        !initialBefore.visibleEdges.includes("parity-primary") || !liveBefore.visibleEdges.includes("parity-primary") ||
        initialBefore.secondaryStyle !== "dashed" || initialBefore.primaryStyle === "dashed") {
      throw new Error("initial and live graph IDs/visibility differ: " + JSON.stringify({ initialBefore, liveBefore, initialErrors: initial.errors, liveErrors: live.errors }));
    }
    for (const page of [initial.page, live.page]) await page.evaluate(() => window.__graph.getElementById("parity-evidence").select());
    const initialAfter = await read(initial.page), liveAfter = await read(live.page);
    if (JSON.stringify(initialAfter.visibleEdges) !== JSON.stringify(liveAfter.visibleEdges) ||
        initialAfter.visibleEdges.length !== 2 ||
        initialAfter.positions.some((point) => !Number.isFinite(point.x) || !Number.isFinite(point.y) || Math.abs(point.x) > 100000 || Math.abs(point.y) > 100000)) {
      throw new Error("selected secondary relationships or initial placement differ: " + JSON.stringify({ initialAfter, liveAfter }));
    }
    await initial.page.screenshot({ path: "/tmp/bs22-current-graph-parity.png" });
    return { nodeIds: initialBefore.nodeIds, edgeIds: initialBefore.edgeIds, visibleBeforeSelection: initialBefore.visibleEdges, visibleAfterSelection: initialAfter.visibleEdges, layoutPositions: initialBefore.positions };
  } finally {
    await initial.page.close();
    await live.page.close();
  }
}

async function assertDiscoveredResourceGrouping(browser) {
  const key = "c".repeat(64);
  const resources = Array.from({ length: 4 }, (_, index) => ({
    ...node("resource:" + index, "entity", "/post · ?postId"),
    entity_type: "resource",
    evidence_count: 1,
    resource_state: "discovered-only",
    presentation_group_key: key,
    presentation_group_label: "/post"
  }));
  const root = node("source:blogs", "entity", "/blogs");
  root.entity_type = "resource"; root.evidence_count = 1; root.resource_state = "HTTP-observed";
  const edges = resources.map((item, index) => ({
    id: "author-edge:" + index, source: root.id, target: item.id,
    relation: "links_to", label: "Author", secondary: true
  }));
  const graph = await createGraph(browser, 1280, 800, projection([root, ...resources], edges));
  try {
    await graph.page.locator("[data-canvas-chat]").evaluate((chat) => { chat.hidden = true; });
    const collapsed = await graph.page.evaluate(() => ({
      nodeIds: window.__graph.nodes(":visible").map((item) => item.id()).sort(),
      edgeCount: window.__graph.edges(":visible").length,
      groupLabel: window.__graph.getElementById("presentation-group:" + "c".repeat(64)).data("label"),
      groupVisible: window.__graph.getElementById("presentation-group:" + "c".repeat(64)).visible(),
      groupBox: window.__graph.getElementById("presentation-group:" + "c".repeat(64)).renderedBoundingBox({ includeLabels: true }),
      headerCount: document.querySelectorAll("[data-graph-presentation-group]").length,
      viewport: { zoom: window.__graph.zoom(), pan: window.__graph.pan() },
      listVisible: Array.from(document.querySelectorAll("[data-graph-node]")).filter((row) => !row.hidden).length
    }));
    if (collapsed.nodeIds.length !== 2 || collapsed.edgeCount !== 1 ||
        collapsed.groupLabel !== "Resources /post (4)" || !collapsed.groupVisible ||
        collapsed.headerCount !== 1 || collapsed.listVisible !== 1 ||
        collapsed.groupBox.w <= 0 || collapsed.groupBox.h <= 0) {
      throw new Error("discovered resources did not collapse into a visible unique-resource group: " + JSON.stringify(collapsed));
    }
    const collapsedEdgesAfterToggle = await graph.page.evaluate(() => ({
      visible: window.__graph.edges(":visible").length,
      hiddenOriginals: Array.from({ length: 4 }, (_, index) =>
        window.__graph.getElementById("author-edge:" + index).hidden()).every(Boolean)
    }));
    if (collapsedEdgesAfterToggle.visible !== 1 || !collapsedEdgesAfterToggle.hiddenOriginals) {
      throw new Error("secondary relationship grouping exposed collapsed member edges: " + JSON.stringify(collapsedEdgesAfterToggle));
    }
    const clickGroupNode = async () => {
      const point = await graph.page.evaluate(() => {
        const element = window.__graph.getElementById("presentation-group:" + "c".repeat(64));
        const position = element.renderedPosition();
        const bounds = document.querySelector("[data-graph-canvas]").getBoundingClientRect();
        return { x: bounds.left + position.x, y: bounds.top + position.y };
      });
      await graph.page.mouse.click(point.x, point.y);
    };
    await clickGroupNode();
    const expanded = await graph.page.evaluate(() => ({
      nodeIds: window.__graph.nodes(":visible").map((item) => item.id()).sort(),
      edgeCount: window.__graph.edges(":visible").length,
      viewport: { zoom: window.__graph.zoom(), pan: window.__graph.pan() },
      resourceRows: Array.from(document.querySelectorAll('[data-graph-node="resource:0"], [data-graph-node="resource:1"], [data-graph-node="resource:2"], [data-graph-node="resource:3"]')).filter((row) => !row.hidden).length,
      collapseLabel: document.querySelector('[data-graph-presentation-group] button').textContent,
      filterVisible: !document.querySelector("[data-graph-filters]").hidden
    }));
    if (expanded.nodeIds.length !== 6 || expanded.edgeCount !== 4 || expanded.resourceRows !== 4 ||
        expanded.collapseLabel !== "Collapse" || !expanded.filterVisible ||
        JSON.stringify(collapsed.viewport) !== JSON.stringify(expanded.viewport)) {
      throw new Error("group expansion lost resources, edges, or viewport: " + JSON.stringify({ collapsed, expanded }));
    }
    await graph.page.locator("[data-graph-list]").evaluate((list) => { list.open = true; });
    await graph.page.locator('[data-graph-node="resource:2"] [data-graph-select]').evaluate((button) => button.click());
    const selected = await graph.page.evaluate(() => window.__graph.getElementById("resource:2").selected());
    if (!selected) throw new Error("expanded resource could not be selected from the node list");
    await clickGroupNode();
    const returned = await graph.page.evaluate(() => ({
      nodeCount: window.__graph.nodes(":visible").length,
      edgeCount: window.__graph.edges(":visible").length,
      label: window.__graph.getElementById("presentation-group:" + "c".repeat(64)).data("label")
    }));
    if (returned.nodeCount !== 2 || returned.edgeCount !== 1 || returned.label !== "Resources /post (4)") {
      throw new Error("group did not return to its collapsed presentation: " + JSON.stringify(returned));
    }
    return { collapsed: collapsed.nodeIds.length, groupedResources: 4, expanded: expanded.nodeIds.length - 1, expandedEdges: expanded.edgeCount, viewportPreserved: true };
  } finally {
    await graph.page.close();
  }
}

async function assertNodesWithinAvailableArea(page, mode, requireFit = true) {
  const result = await page.evaluate((expectedMode) => {
    const canvas = document.querySelector("[data-graph-canvas]").getBoundingClientRect();
    const chatElement = document.querySelector("[data-canvas-chat]");
    const chat = chatElement.getBoundingClientRect();
    const nodes = Array.from(window.__graph.nodes(":visible")).map((node) => node.renderedBoundingBox({ includeLabels: false }));
    const nodeOverlaps = [];
    for (let left = 0; left < nodes.length; left += 1) {
      for (let right = left + 1; right < nodes.length; right += 1) {
        if (nodes[left].x1 < nodes[right].x2 && nodes[left].x2 > nodes[right].x1 &&
            nodes[left].y1 < nodes[right].y2 && nodes[left].y2 > nodes[right].y1) {
          nodeOverlaps.push([left, right]);
        }
      }
    }
    const padding = 24;
    const width = canvas.width, height = canvas.height;
    const overlaps = chat.right > canvas.left && chat.left < canvas.right && chat.bottom > canvas.top && chat.top < canvas.bottom;
    const areas = overlaps ? [
      { name: "left", left: padding, top: padding, right: Math.min(width - padding, chat.left - canvas.left - padding), bottom: height - padding, side: true },
      { name: "right", left: Math.max(padding, chat.right - canvas.left + padding), top: padding, right: width - padding, bottom: height - padding, side: true },
      { name: "top", left: padding, top: padding, right: width - padding, bottom: Math.min(height - padding, chat.top - canvas.top - padding), side: false },
      { name: "bottom", left: padding, top: Math.max(padding, chat.bottom - canvas.top + padding), right: width - padding, bottom: height - padding, side: false }
    ].filter((area) => area.right > area.left && area.bottom > area.top) :
      [{ name: "canvas", left: padding, top: padding, right: width - padding, bottom: height - padding, side: false }];
    const fitsArea = (area) => nodes.every((box) => box.x1 >= area.left - 1 && box.x2 <= area.right + 1 && box.y1 >= area.top - 1 && box.y2 <= area.bottom + 1);
    const area = areas.find(fitsArea);
    const fits = Boolean(area);
    const sideFitsAtCurrentZoom = areas.some((candidate) => candidate.side && fitsArea(candidate));
    return { mode: expectedMode, count: nodes.length, fits, nodeOverlaps, nodes, zoom: window.__graph.zoom(), pan: window.__graph.pan(), dimensions: { width: window.__graph.width(), height: window.__graph.height() }, area, sideFitsAtCurrentZoom, chat: { x: chat.x, y: chat.y, width: chat.width, height: chat.height } };
  }, mode);
  if (requireFit && !result.fits) throw new Error("nodes overlap chat or leave usable viewport: " + JSON.stringify(result));
  if (requireFit && result.nodeOverlaps.length) throw new Error("graph nodes overlap: " + JSON.stringify(result.nodeOverlaps));
  return result;
}

async function runViewportChecks(browser, width, height) {
  const { page, errors } = await createGraph(browser, width, height);
  const apply = (value) => page.evaluate((next) => document.querySelector("[data-beeui-research]").beeuiUpdateGraph(next), value);
  try {
    if (await page.evaluate(() => window.__graph.nodes().length) !== 0) throw new Error("new Case must begin with an empty graph");
    const initialChain = Array.from({ length: 24 }, (_, index) => node("initial-" + index, "execution", "Initial " + index));
    const initialEdges = initialChain.slice(1).map((item, index) => ({ id: "initial-edge-" + index, source: initialChain[index].id, target: item.id, label: "next" }));
    await apply(projection(initialChain, initialEdges));
    const initialViewport = await page.evaluate(() => {
      const bounds = window.__graph.nodes().renderedBoundingBox({ includeLabels: false });
      return { zoom: window.__graph.zoom(), centerX: (bounds.x1 + bounds.x2) / 2, centerY: (bounds.y1 + bounds.y2) / 2, width: window.__graph.width(), height: window.__graph.height() };
    });
    if (Math.abs(initialViewport.zoom - 1) > 0.001 || Math.abs(initialViewport.centerX - initialViewport.width / 2) > 1 || Math.abs(initialViewport.centerY - initialViewport.height / 2) > 1) {
      throw new Error("initial graph did not start at 100% centered on the Canvas: " + JSON.stringify(initialViewport));
    }
    const initialViewportSaved = await page.evaluate(() => window.__localStorageValues.has("beeui-graph-viewport:v2:undefined:case-a"));
    if (initialViewportSaved) throw new Error("automatic initial centering was persisted as a user viewport");
    await page.locator("[data-graph-fit]").click();
    const explicitFit = await assertNodesWithinAvailableArea(page, "expanded");
    if (!(explicitFit.zoom < 1)) throw new Error("Fit did not scale the large graph to its actual bounds: " + JSON.stringify(explicitFit));
    await page.locator("[data-graph-reset]").click();
    const resetChain = await page.evaluate(() => {
      const bounds = window.__graph.nodes().renderedBoundingBox({ includeLabels: false });
      return { zoom: window.__graph.zoom(), centerX: (bounds.x1 + bounds.x2) / 2, centerY: (bounds.y1 + bounds.y2) / 2, width: window.__graph.width(), height: window.__graph.height() };
    });
    if (Math.abs(resetChain.zoom - 1) > 0.001 || Math.abs(resetChain.centerX - resetChain.width / 2) > 1 || Math.abs(resetChain.centerY - resetChain.height / 2) > 1) {
      throw new Error("Reset did not restore 100% and center the large graph: " + JSON.stringify(resetChain));
    }
    await apply(projection([]));
    const host = { ...node("entity:host", "entity", "fixture.test"), entity_type: "host", evidence_count: 1 };
    const service = { ...node("entity:service", "entity", "https://fixture.test"), entity_type: "service", evidence_count: 1 };
    await apply(projection([host, service], [{ id: "relation:service", source: host.id, target: service.id, label: "Service", relation: "service" }]));
    if (await page.evaluate(() => window.__graph.nodes().length) !== 2) throw new Error("source-backed Host and Service graph was rejected");
    await apply(projection([]));
    const run = node("run-a", "execution", "Case / Run");
    const discovery = node("discovery-a", "action", "Discovery");
    const evidence = node("evidence-a", "evidence", "Evidence");
    const execution = node("verify-a", "execution", "Verification", "COMPLETED");
    await apply(projection([run]));
    const expanded = await assertNodesWithinAvailableArea(page, "expanded");
    await apply(projection([run, discovery], [{ id: "edge-a", source: "run-a", target: "discovery-a", label: "runs" }]));
    await apply(projection([run, discovery, evidence], [
      { id: "edge-a", source: "run-a", target: "discovery-a", label: "runs" },
      { id: "edge-b", source: "discovery-a", target: "evidence-a", label: "evidence" }
    ]));
    await page.screenshot({ path: width === 390 ? "/tmp/bs22-graph-before-mobile.png" : "/tmp/bs22-graph-before-desktop.png" });
    const threeNodeExpanded = await assertNodesWithinAvailableArea(page, "expanded", false);
    await page.screenshot({ path: width === 390 ? "/tmp/bs22-graph-after-mobile.png" : "/tmp/bs22-graph-after-desktop.png" });
    if (Math.abs(threeNodeExpanded.zoom - 1) > 0.001) {
      throw new Error("new nodes automatically changed the initial 100% zoom: " + JSON.stringify(threeNodeExpanded));
    }
    const restoredModes = [];
    for (const mode of ["compact", "expanded", "compact", "docked", "compact"]) {
      await page.locator("[data-canvas-chat]").evaluate((chat, value) => { chat.dataset.mode = value; }, mode);
      await page.waitForTimeout(80);
      restoredModes.push(await assertNodesWithinAvailableArea(page, mode, false));
    }
    if (restoredModes[2].zoom < restoredModes[1].zoom * 0.9 ||
        restoredModes[4].zoom < restoredModes[3].zoom * 0.9) {
      throw new Error("compact chat did not restore the usable graph scale: " + JSON.stringify(restoredModes));
    }
    await apply(projection([run, discovery, execution, evidence], [
      { id: "edge-a", source: "run-a", target: "discovery-a", label: "runs" },
      { id: "edge-b", source: "discovery-a", target: "verify-a", label: "verifies" },
      { id: "edge-c", source: "verify-a", target: "evidence-a", label: "evidence" }
    ]));
    const beforeManual = await assertNodesWithinAvailableArea(page, "compact", false);
    await page.evaluate(() => {
      const canvas = document.querySelector("[data-graph-canvas]");
      canvas.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
      document.querySelector('[data-graph-zoom="1.2"]').click();
      const pan = window.__graph.pan();
      window.__graph.pan({ x: pan.x + 60, y: pan.y + 35 });
      window.__manualViewport = { zoom: window.__graph.zoom(), pan: window.__graph.pan() };
    });
    const extra = node("evidence-b", "evidence", "Additional evidence");
    await apply(projection([run, discovery, execution, evidence, extra], [
      { id: "edge-a", source: "run-a", target: "discovery-a", label: "runs" },
      { id: "edge-b", source: "discovery-a", target: "verify-a", label: "verifies" },
      { id: "edge-c", source: "verify-a", target: "evidence-a", label: "evidence" },
      { id: "edge-d", source: "verify-a", target: "evidence-b", label: "evidence" }
    ]));
    const stayedManual = await page.evaluate(() => JSON.stringify(window.__manualViewport) === JSON.stringify({ zoom: window.__graph.zoom(), pan: window.__graph.pan() }));
    if (!stayedManual) throw new Error("polling reset the manually changed viewport");
    await page.locator("[data-canvas-chat]").evaluate((chat) => { chat.dataset.mode = "expanded"; });
    await page.waitForTimeout(80);
    await page.locator("[data-canvas-chat]").evaluate((chat) => { chat.dataset.mode = "compact"; });
    await page.waitForTimeout(80);
    const stayedManualAcrossChat = await page.evaluate(() => JSON.stringify(window.__manualViewport) === JSON.stringify({ zoom: window.__graph.zoom(), pan: window.__graph.pan() }));
    if (!stayedManualAcrossChat) throw new Error("chat mode change reset a conscious user viewport");
    await page.setViewportSize({ width: Math.max(320, width - 120), height: Math.max(480, height - 100) });
    await page.waitForTimeout(100);
    const stayedManualAcrossResize = await page.evaluate(() => JSON.stringify(window.__manualViewport) === JSON.stringify({ zoom: window.__graph.zoom(), pan: window.__graph.pan() }));
    if (!stayedManualAcrossResize) throw new Error("resize reset a conscious user viewport");
    await page.evaluate(() => { const pan = window.__graph.pan(); window.__graph.pan({ x: pan.x + 21, y: pan.y - 13 }); });
    const beforeStable = await page.evaluate(() => ({ zoom: window.__graph.zoom(), pan: window.__graph.pan() }));
    await apply(projection([run, discovery, execution, evidence, extra], [
      { id: "edge-a", source: "run-a", target: "discovery-a", label: "runs" },
      { id: "edge-b", source: "discovery-a", target: "verify-a", label: "verifies" },
      { id: "edge-c", source: "verify-a", target: "evidence-a", label: "evidence" },
      { id: "edge-d", source: "verify-a", target: "evidence-b", label: "evidence" }
    ]));
    const stable = await page.evaluate((prior) => JSON.stringify(prior) === JSON.stringify({ zoom: window.__graph.zoom(), pan: window.__graph.pan() }), beforeStable);
    if (!stable) throw new Error("unchanged graph fingerprint moved the viewport");
    const beforeReload = await page.evaluate(() => ({ zoom: window.__graph.zoom(), pan: window.__graph.pan() }));
    const reloadProjection = projection([run, discovery, execution, evidence, extra], [
      { id: "edge-a", source: "run-a", target: "discovery-a", label: "runs" },
      { id: "edge-b", source: "discovery-a", target: "verify-a", label: "verifies" },
      { id: "edge-c", source: "verify-a", target: "evidence-a", label: "evidence" },
      { id: "edge-d", source: "verify-a", target: "evidence-b", label: "evidence" }
    ]);
    await page.evaluate((value) => {
      document.querySelector("[data-graph-data]").textContent = JSON.stringify({
        nodes: value.nodes.map((item) => item.id), edges: value.edges
      });
      const section = document.querySelector("[data-beeui-research]");
      window.beeuiDestroyResearch(document);
      delete section.dataset.researchInitialized;
      window.beeuiInitResearch(document);
    }, reloadProjection);
    await apply(reloadProjection);
    const restoredViewport = await page.evaluate(() => ({ zoom: window.__graph.zoom(), pan: window.__graph.pan() }));
    if (JSON.stringify(beforeReload) !== JSON.stringify(restoredViewport)) {
      throw new Error("reload reset the saved manual viewport: " + JSON.stringify({ beforeReload, restoredViewport }));
    }
    const reloadedGraph = await page.evaluate(() => ({
      nodeIds: window.__graph.nodes().map((item) => item.id()).sort(),
      edgeIds: window.__graph.edges().map((item) => item.id()).sort(),
      visibleEdges: window.__graph.edges().filter((item) => item.style("display") !== "none").map((item) => item.id()).sort()
    }));
    if (reloadedGraph.nodeIds.length !== 5 || reloadedGraph.edgeIds.length !== 4 ||
        reloadedGraph.visibleEdges.length !== 4) {
      throw new Error("reload changed graph identity or visible relationships: " + JSON.stringify(reloadedGraph));
    }
    const savedCaseAViewport = await page.evaluate(() => ({ zoom: window.__graph.zoom(), pan: window.__graph.pan() }));
    await page.evaluate(() => {
      const section = document.querySelector("[data-beeui-research]");
      section.dataset.graphWorkspace = "case-b";
      document.querySelector("[data-graph-data]").textContent = JSON.stringify({ nodes: [], edges: [] });
      window.beeuiDestroyResearch(document);
      delete section.dataset.researchInitialized;
      window.beeuiInitResearch(document);
    });
    const caseBNode = node("case-b-run", "execution", "Case B");
    await page.evaluate((item) => document.querySelector("[data-beeui-research]").beeuiUpdateGraph({ canvas_key: "case-b", nodes: [item], edges: [] }), caseBNode);
    const caseBViewport = await page.evaluate(() => {
      const bounds = window.__graph.nodes().renderedBoundingBox({ includeLabels: false });
      return { zoom: window.__graph.zoom(), centerX: (bounds.x1 + bounds.x2) / 2, centerY: (bounds.y1 + bounds.y2) / 2, width: window.__graph.width(), height: window.__graph.height() };
    });
    if (Math.abs(caseBViewport.zoom - 1) > 0.001 || Math.abs(caseBViewport.centerX - caseBViewport.width / 2) > 1 || Math.abs(caseBViewport.centerY - caseBViewport.height / 2) > 1) {
      throw new Error("Case B inherited Case A graph viewport: " + JSON.stringify(caseBViewport));
    }
    await page.evaluate((value) => {
      const section = document.querySelector("[data-beeui-research]");
      section.dataset.graphWorkspace = "case-a";
      document.querySelector("[data-graph-data]").textContent = JSON.stringify({ nodes: value.nodes.map((item) => item.id), edges: value.edges });
      window.beeuiDestroyResearch(document);
      delete section.dataset.researchInitialized;
      window.beeuiInitResearch(document);
      section.beeuiUpdateGraph(value);
    }, reloadProjection);
    const restoredCaseAViewport = await page.evaluate(() => ({ zoom: window.__graph.zoom(), pan: window.__graph.pan() }));
    if (JSON.stringify(savedCaseAViewport) !== JSON.stringify(restoredCaseAViewport)) {
      throw new Error("Case A did not restore its own saved viewport: " + JSON.stringify({ savedCaseAViewport, restoredCaseAViewport }));
    }
    const modes = [];
    for (const mode of ["compact", "docked", "expanded"]) {
      await page.locator("[data-canvas-chat]").evaluate((chat, value) => { chat.dataset.mode = value; }, mode);
      await page.waitForTimeout(80);
      await page.locator("[data-graph-fit]").click();
      modes.push(await assertNodesWithinAvailableArea(page, mode));
    }
    await page.locator("[data-graph-reset]").click();
    const reset = await assertNodesWithinAvailableArea(page, "expanded", false);
    if (Math.abs(reset.zoom - 1) > 0.001) throw new Error("Reset did not restore 100%: " + JSON.stringify(reset));
    await page.screenshot({ path: width === 390 ? "/tmp/bs22-current-graph-mobile.png" : "/tmp/bs22-current-graph-desktop.png" });
    if (errors.length) throw new Error("browser errors: " + errors.join(" | "));
    const modeSummary = (item) => ({ mode: item.mode, nodeCount: item.count, allNodesVisible: item.fits, chat: item.chat });
    return {
      viewport: { width, height },
      firstRun: modeSummary(expanded),
      initialLargeGraph: { zoom: initialViewport.zoom, fitZoom: explicitFit.zoom, resetZoom: resetChain.zoom },
      threeNode: { zoom: threeNodeExpanded.zoom, allNodesVisible: threeNodeExpanded.fits },
      graph: modeSummary(beforeManual),
      modes: modes.map(modeSummary),
      restoredModes: restoredModes.map((item) => ({ mode: item.mode, zoom: item.zoom, allNodesVisible: item.fits })),
      manualViewportPreserved: stayedManual,
      manualViewportPreservedAcrossChat: stayedManualAcrossChat,
      manualViewportPreservedAcrossResize: stayedManualAcrossResize,
      fingerprintStable: stable,
      resetFitsAllNodes: reset.fits,
      nodeCount: 5
    };
  } finally { await page.close(); }
}

(async () => {
  const browser = await chromium.launch({ executablePath: chrome, headless: true, chromiumSandbox: true });
  try {
    const graphParity = await assertInitialLiveParity(browser);
    const findingInspector = await assertFindingInspector(browser);
    const graphFilters = await assertGraphFilters(browser);
    const discoveredGrouping = await assertDiscoveredResourceGrouping(browser);
    const desktop = await runViewportChecks(browser, 1440, 900);
    const mobile = await runViewportChecks(browser, 390, 844);
    console.log(JSON.stringify({ graphParity, findingInspector, graphFilters, discoveredGrouping, desktop, mobile }));
  } finally { await browser.close(); }
})().catch((error) => { console.error(error); process.exitCode = 1; });
