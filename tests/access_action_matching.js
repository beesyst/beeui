const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const sourcePath = path.resolve(__dirname, "../src/beeui_module/web/static/js/beeui.js");
const source = fs.readFileSync(sourcePath, "utf8");
const start = source.indexOf("      function matchingControl(candidate, original) {");
const end = source.indexOf("\n      function currentControl", start);
assert(start >= 0 && end > start, "Could not locate the production control matcher");
const matchingControl = new Function(source.slice(start, end) + "\nreturn matchingControl;")();
const accessCaseId = source.indexOf("      var accessCaseId =", end);
assert(accessCaseId > end, "Could not locate the production control lookup");
const controlFunctions = source.slice(start, accessCaseId);

function control(continueAccess, sourceRunId, revision, nonce) {
  const args = { case_id: "case-1", revision, nonce };
  if (continueAccess !== null) args.continue = continueAccess;
  if (sourceRunId !== null) args.source_run_id = sourceRunId;
  return {
    action_id: "beescan_access",
    args,
    fields: [{ name: "kind" }, { name: "username" }, { name: "password" }],
  };
}

assert.equal(matchingControl(control("true", "run-1", "2", "old"), control(null, null, "3", "new")), false);
assert.equal(matchingControl(control(null, null, "2", "old"), control("true", "run-1", "3", "new")), false);
assert.equal(matchingControl(control("true", "run-1", "2", "old"), control("true", "run-2", "3", "new")), false);
assert.equal(matchingControl(control("true", "run-1", "2", "old"), control("true", "run-1", "3", "new")), true);
assert.equal(matchingControl(control(null, null, "2", "old"), control(null, null, "3", "new")), true);

function currentControl(original, candidates) {
  const composer = {
    menu: { items: candidates.map(action => ({ action })) },
    chips: [],
  };
  return new Function("composer", controlFunctions + "\nreturn currentControl;")(composer)(original);
}

assert.equal(currentControl(control("true", "run-1", "2", "old"), [control(null, null, "3", "new")]), undefined);
assert.equal(currentControl(control(null, null, "2", "old"), [control("true", "run-1", "3", "new")]), undefined);
assert.equal(currentControl(control("true", "run-1", "2", "old"), [control("true", "run-2", "3", "new")]), undefined);
assert.deepEqual(
  currentControl(control("true", "run-1", "2", "old"), [control("true", "run-1", "3", "new")]).args,
  control("true", "run-1", "3", "new").args,
);

const accessPreflightEnd = source.indexOf("      var container = workspace.querySelector(\"[data-chat-forms]\")", accessCaseId);
const accessPreflight = source.slice(source.indexOf("      if (accessCaseId && controlsCurrent !== true)", accessCaseId), accessPreflightEnd);
assert.match(accessPreflight, /if \(!freshAccess \|\| freshAccess\.disabled\)[\s\S]*?return;/);
assert(accessPreflight.indexOf("if (!freshAccess || freshAccess.disabled)") < accessPreflight.indexOf("contextAction(freshAccess"));

const conflictHandler = source.slice(
  source.indexOf('if (postStarted && action.action_id === "beescan_access" && error && error.code === "case_conflict")'),
  source.indexOf('if (postStarted && action.action_id === "beescan_access")', source.indexOf('if (postStarted && action.action_id === "beescan_access" && error && error.code === "case_conflict")') + 1),
);
assert(conflictHandler.length > 0, "The proven pre-action conflict handler is missing");
assert(source.includes('var stateConflict = error && ["revision_conflict", "case_conflict", "case_updating"].includes(error.code)'));
assert(source.includes('changed.code = "access_action_changed"'));

const actionResultStart = source.indexOf("    function actionResult(action, response, preserveDraft, trigger) {");
const actionResultEnd = source.indexOf("\n    function contextAction", actionResultStart);
const actionResult = source.slice(actionResultStart, actionResultEnd);
assert(actionResult.includes('workspace.querySelector("[data-chat-messages]")'));
assert(actionResult.includes('action.result_message_id'));
assert(actionResult.includes('trigger.isConnected && workspace.contains(trigger)'));
assert(actionResult.includes('messagesRoot.contains(trigger)'));
assert(actionResult.includes('resultCard.appendChild(resultBlock)'));
assert(actionResult.includes('resultBlock.scrollIntoView({ block: "nearest" })'));
assert(actionResult.includes('"Находка: IDOR — CANDIDATE."'));
assert(actionResult.includes('"Ответ для Submit solution:"'));
assert(actionResult.includes('answerOutput.textContent = resultValue'));
assert(actionResult.includes('answerOutput.textContent = ""'));
assert(actionResult.includes("Статус лаборатории: не подтверждена."));
assert(actionResult.includes('resultCard.appendChild(resultBlock)'));
assert(actionResult.includes('resultOutput.textContent = ""'));
assert(!actionResult.includes("document.body.appendChild(resultDialog)"));

assert(source.includes("var actionResponse = null;"));
assert(source.includes("var confirmedSuccess = false;"));
assert(source.includes("actionResult(action, actionResponse, true, trigger);"));
assert(source.includes('"idor_result_outcome_unavailable"'));
const revealSuccessStart = source.indexOf('actionResponse = response;', source.indexOf('var response = await requestBoundedAction("execute"'));
const revealSuccessEnd = source.indexOf('\n        } catch (error) {', revealSuccessStart);
const revealSuccess = source.slice(revealSuccessStart, revealSuccessEnd);
assert(revealSuccess.indexOf('actionResult(action, response, true, trigger)') < revealSuccess.indexOf('await syncCanvasControls(action.args.case_id)'));

const renderMessagesStart = source.indexOf("    function renderMessages(messages, appendOnly, totalCount, prependOlder, allowAdjacentHistory) {");
const renderMessagesEnd = source.indexOf("\n    function renderMessagePagination", renderMessagesStart);
const renderMessages = source.slice(renderMessagesStart, renderMessagesEnd);
assert(renderMessages.includes("isLatestMessagePage() && newVisibleMessageIds.length > 0"));
assert(!renderMessages.includes("count > previousCount"));
assert(source.includes("unreadMessageIds.has(node.dataset.messageId)"));

const terminalGraphStart = source.indexOf("    async function syncTerminalGraph(caseId, revision, pageContext, requestRevision) {");
const terminalGraphEnd = source.indexOf("\n    function syncGraphForProjection", terminalGraphStart);
assert(terminalGraphStart >= 0 && terminalGraphEnd > terminalGraphStart);
const terminalGraph = source.slice(terminalGraphStart, terminalGraphEnd);
assert.match(terminalGraph, /var delays = \[100, 250, 500, 1000, 1500\]/);
assert.match(terminalGraph, /String\(data\.revision\) !== String\(revision\)/);
assert.match(terminalGraph, /beeuiGraphFingerprint !== JSON\.stringify\(graph\)/);
assert.match(terminalGraph, /terminal_graph_dom_mismatch/);
const controlsStart = source.indexOf("    async function readCanvasControls(caseId) {");
const controlsEnd = source.indexOf("\n    async function syncCanvasControls", controlsStart);
const controls = source.slice(controlsStart, controlsEnd);
assert(controls.includes("syncGraphForProjection(caseId, envelope.data.revision, pageContext, projectedMessages);"));
assert(!controls.includes("await syncTerminalGraph("));
assert(source.includes("graphSyncPending = request;"));
assert(source.includes("requestRevision !== graphSyncRevision"));

process.stdout.write("Test Access operation matching passed\n");
