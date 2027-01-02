const fs = require("node:fs");
const path = require("node:path");
const beeAgentRoot = path.resolve(__dirname, "../../beeagent");
const playwrightModule = process.env.BEEAGENT_PLAYWRIGHT_MODULE || require.resolve("playwright-core", { paths: [beeAgentRoot] });
const { chromium } = require(playwrightModule);
const chrome = process.env.BEEAGENT_BROWSER_EXECUTABLE || "/usr/bin/google-chrome";
const source = fs.readFileSync(path.resolve(__dirname, "../src/beeui_module/web/static/js/beeui.js"), "utf8");
const start = source.indexOf("    async function syncTerminalGraph(");
const end = source.indexOf("    function syncGraphForProjection(", start);
if (start < 0 || end < 0) throw new Error("Graph synchronization handler is unavailable");
const syncSource = source.slice(start, end);
const projectionStart = end;
const projectionEnd = source.indexOf("    function startGraphSync(", projectionStart);
if (projectionEnd < 0) throw new Error("Graph projection fingerprint handler is unavailable");
const projectionSource = source.slice(projectionStart, projectionEnd);

(async () => {
  const browser = await chromium.launch({ executablePath: chrome, headless: true, chromiumSandbox: true });
  try {
    const page = await browser.newPage();
    await page.setContent(`<html lang="en"><body><main data-canvas-workspace><section data-graph-workspace><p data-graph-runtime-status hidden></p></section><section data-canvas-chat></section></main></body></html>`);
    const outcomes = await page.evaluate(async ({ syncSource, projectionSource }) => {
      const graphSection = document.querySelector("[data-graph-workspace]");
      const canvasChat = document.querySelector("[data-canvas-chat]");
      let responseCalls = 0;
      let response;
      window.fetch = async () => { responseCalls += 1; return response; };
      const messageUrl = (value) => new URL(value, "http://beeui.test/");
      const canvasControlsHref = () => "/api/beescan/status?run_id=case-a";
      const boundedJson = (value) => value.json();
      const isCurrentPageContext = () => true;
      const syncHandle = new Function(
        "canvasChat", "messageUrl", "canvasControlsHref", "boundedJson", "isCurrentPageContext", "window", "document", "AbortController", "setTimeout", "clearTimeout",
        "var graphSyncRevision = 1; var graphController = null; var graphEventDeferredFingerprint = \"\"; " +
        syncSource + "; return { syncTerminalGraph: syncTerminalGraph, deferred: function () { return graphEventDeferredFingerprint; } };"
      )(canvasChat, messageUrl, canvasControlsHref, boundedJson, isCurrentPageContext, window, document, AbortController, window.setTimeout.bind(window), window.clearTimeout.bind(window));
      const syncTerminalGraph = syncHandle.syncTerminalGraph;
      const caseUpdateFingerprint = JSON.stringify(["1", [["execution-child", 5, "parent", "parent", "Running", "blue"]]]);
      const projection = { canvas_key: "case-a", nodes: [{ id: "node-current" }], edges: [] };
      const envelope = (revision, ok = true) => ({ ok, data: { revision, presentation: { canvas_graph: projection } }, error: ok ? null : { code: "ownership_refused" } });
      response = { ok: true, json: async () => envelope(1) };
      const rendererMissing = await syncTerminalGraph("case-a", 1, {}, 1, "renderer-missing");
      const pendingProjection = graphSection.beeuiPendingGraph;
      const noRendererWarning = !graphSection.querySelector("[data-graph-runtime-status]").hidden;
      response = { ok: true, json: async () => envelope(2) };
      const staleRevision = await syncTerminalGraph("case-a", 1, {}, 1, "stale-revision");
      const staleRevisionWarning = !graphSection.querySelector("[data-graph-runtime-status]").hidden;
      response = { ok: false, status: 409, json: async () => ({ ok: false, error: { code: "case_updating" } }) };
      const beforeUpdating = responseCalls;
      const caseUpdating = await syncTerminalGraph("case-a", 1, {}, 1, caseUpdateFingerprint);
      const caseUpdatingResult = { warningVisible: !graphSection.querySelector("[data-graph-runtime-status]").hidden, deferred: syncHandle.deferred(), requests: responseCalls - beforeUpdating };
      response = { ok: false, status: 403, json: async () => envelope(1, false) };
      const realRefusal = await syncTerminalGraph("case-a", 1, {}, 1, "ownership-refused");
      const status = graphSection.querySelector("[data-graph-runtime-status]");
      const refusal = { visible: !status.hidden, code: status.dataset.graphFailure };
      graphSection.beeuiUpdateGraph = (value) => { graphSection.beeuiGraphFingerprint = JSON.stringify(value); };
      response = { ok: true, json: async () => envelope(1) };
      const applied = await syncTerminalGraph("case-a", 1, {}, 1, "current-projection");
      const identity = { id: "execution-child", sequence_revision: 5, source: "parent", run_id: "parent", status: "Running", tone: "blue", completed: 0, total: 25 };
      const graphEvents = [[identity.id, identity.sequence_revision, identity.source, identity.run_id, identity.status, identity.tone]];
      let started = 0;
      const syncGraphForProjection = new Function(
        "canvasChat", "startGraphSync", "graphEventFingerprint", "graphEventInFlightFingerprint", "graphEventDeferredFingerprint", "graphSyncPromise", "graphSyncPending", "graphSyncRevision",
        projectionSource + "; return syncGraphForProjection;"
      )(canvasChat, () => { started += 1; }, JSON.stringify(["1", graphEvents]), "", "", null, null, 1);
      const message = (completed, statusText = "Running") => ({
        id: identity.id, sequence_revision: identity.sequence_revision, source: identity.source,
        run_id: identity.run_id, type: "execution", status: statusText,
        execution: { tone: "blue", progress: { completed, total: 25, tone: "blue" } }
      });
      syncGraphForProjection("case-a", 1, {}, [message(0)]);
      syncGraphForProjection("case-a", 1, {}, [message(8)]);
      const counterOnlySyncs = started;
      syncGraphForProjection("case-a", 1, {}, [message(25, "Completed")]);
      const statusChangeSyncs = started;
      let deferredStarts = 0;
      const deferredProjectionSync = new Function(
        "canvasChat", "startGraphSync", "graphEventFingerprint", "graphEventInFlightFingerprint", "graphEventDeferredFingerprint", "graphSyncPromise", "graphSyncPending", "graphSyncRevision",
        projectionSource + "; return syncGraphForProjection;"
      )(canvasChat, () => { deferredStarts += 1; }, "", "", caseUpdateFingerprint, null, null, 1);
      deferredProjectionSync("case-a", 1, {}, [message(0)]);
      return {
        rendererMissing,
        pendingGraphSaved: JSON.stringify(pendingProjection) === JSON.stringify(projection),
        noRendererWarning,
        staleRevision,
        staleRevisionWarning,
        caseUpdating,
        caseUpdatingResult,
        caseUpdateFingerprint,
        realRefusal,
        refusal,
        applied,
        warningCleared: status.hidden,
        counterOnlySyncs,
        statusChangeSyncs,
        deferredStarts
      };
    }, { syncSource, projectionSource });
    if (outcomes.rendererMissing || !outcomes.pendingGraphSaved || outcomes.noRendererWarning ||
        outcomes.staleRevision || outcomes.staleRevisionWarning || outcomes.realRefusal ||
        outcomes.caseUpdating || outcomes.caseUpdatingResult.warningVisible ||
        outcomes.caseUpdatingResult.deferred !== outcomes.caseUpdateFingerprint || outcomes.caseUpdatingResult.requests !== 1 ||
        !outcomes.refusal.visible || outcomes.refusal.code !== "terminal_graph_unavailable" ||
        !outcomes.applied || !outcomes.warningCleared || outcomes.counterOnlySyncs !== 0 ||
        outcomes.statusChangeSyncs !== 1 || outcomes.deferredStarts !== 0) {
      throw new Error("Graph lifecycle regression: " + JSON.stringify(outcomes));
    }
    console.log(JSON.stringify({ rendererPending: true, staleRevisionIgnored: true, caseUpdatingSuppressed: true, counterOnlyGraphReads: 0, terminalGraphReadScheduled: true, ownershipRefusalVisible: true, currentProjectionApplied: true, warningCleared: true }));
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error.stack); process.exitCode = 1; });
