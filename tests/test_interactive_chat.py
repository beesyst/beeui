import json
from copy import deepcopy
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from jinja2 import Environment, FileSystemLoader, select_autoescape

from beeui_module.adapters.envelopes import ok_result
from beeui_module.artifacts.redaction import redact_value
from beeui_module.auth.models import UserRole
from beeui_module.auth.service import AuthService
from beeui_module.blocks.chat_workspace import (
    normalize_messages,
    render_chat_workspace,
    resolve_chat_links,
)
from beeui_module.web.uploads import register_upload_routes


def payload():
    action = {
        "action_id": "save_context",
        "label": "Save",
        "disabled": False,
        "args": {"revision": "1"},
        "fields": [
            {
                "name": "credential",
                "type": "secret",
                "value": "NEVER-REFLECT",
                "label": "Credential",
            }
        ],
        "navigate": {"href": "/cases", "param": "id", "result_key": "id"},
    }
    return {
        "id": "chat",
        "new_href": "/cases",
        "composer": {
            "variant": "compact",
            "action_id": "ask",
            "disabled": False,
            "fields": [{"name": "question", "type": "textarea"}],
            "menu": {
                "label": "Context",
                "items": [
                    {
                        "id": "context",
                        "kind": "form",
                        "label": "Context",
                        "action": action,
                    }
                ],
            },
            "chips": [
                {
                    "id": "context",
                    "label": "<script>",
                    "edit": action,
                    "remove": {"action_id": "remove_context", "disabled": False},
                }
            ],
        },
    }


def test_composer_sync_href_requires_internal_url():
    source = payload()
    source["composer"]["sync_href"] = "/api/status?case=1"
    composer = render_chat_workspace(source, "col-12")["composer"]
    assert composer["sync_href"] == "/api/status?case=1"
    for unsafe in ("https://foreign.invalid/", "//foreign.invalid/", "/../secret"):
        source["composer"]["sync_href"] = unsafe
        with pytest.raises(ValueError):
            render_chat_workspace(source, "col-12")


def test_message_references_keep_numeric_leading_signed_ids_and_revision():
    source_id = "0" + "a" * 31
    run_id = "1" + "b" * 31
    normalized = normalize_messages(
        [
            {
                "id": "message-one",
                "sender": "host",
                "text": "Target is required.",
                "source": source_id,
                "run_id": run_id,
                "sequence_revision": 4,
                "type": "refused",
            }
        ]
    )

    assert normalized[0]["source"] == source_id
    assert normalized[0]["run_id"] == run_id
    assert normalized[0]["sequence_revision"] == 4
    assert normalized[0]["type"] == "refused"


def test_execution_cards_render_identity_progress_and_safe_inspector():
    source = payload()
    message = {
        "id": "run-1",
        "sender": "host",
        "kind": "execution",
        "name": "<img src=x>",
        "status": "RUNNING",
        "timestamp": "2026-11-19T00:00:00+00:00",
        "execution": {
            "tone": "blue",
            "outcome": "Inconclusive",
            "duration_ms": 0,
            "progress": {"completed": 2, "total": 4},
            "metrics": [{"label": "Count", "value": "<script>"}],
            "inspector_href": "/api/execution?id=run-1",
        },
    }
    unknown = deepcopy(message)
    unknown["id"] = "run-2"
    unknown["execution"]["progress"] = {
        "completed": None,
        "total": None,
        "indeterminate": True,
    }
    terminal_error = deepcopy(message)
    terminal_error["id"] = "run-3"
    terminal_error["status"] = "TIMEOUT"
    terminal_error["terminal"] = True
    terminal_error["execution"]["tone"] = "red"
    terminal_error["execution"]["progress"] = {
        "completed": None,
        "total": None,
        "tone": "red",
        "indeterminate": False,
    }
    result = {
        "id": "result-1",
        "sender": "host",
        "kind": "result",
        "name": "Summary",
        "status": "Partial",
        "result": {
            "href": "/results?id=run-1",
            "tone": "yellow",
            "progress": {"completed": 1, "total": 1},
        },
    }
    source["messages"] = [
        {"id": "question", "sender": "operator", "text": "Hi"},
        message,
        unknown,
        terminal_error,
        result,
    ]
    block = render_chat_workspace(source, "col-12")
    assert "kind" not in block["messages"][0]
    assert normalize_messages(block["messages"]) == block["messages"]
    resolve_chat_links(block, "/mount/prefix")
    env = Environment(
        loader=FileSystemLoader("src/beeui_module/web/templates"),
        autoescape=select_autoescape(),
    )
    html = env.get_template("components/layout/chat_workspace.html").render(
        block=block, locale="ru"
    )
    assert html.index('data-message-id="question"') < html.index(
        'data-message-id="run-1"'
    )
    assert html.index('data-message-id="run-1"') < html.index('data-message-id="run-2"')
    assert html.count("data-chat-inspector data-loading=") == 1
    assert "data-inspector-retry hidden" in html
    assert 'data-chat-inspect="/mount/prefix/api/execution?id=run-1"' in html
    assert 'class="progress progress-sm w-100 mt-1" data-execution-progress' in html
    assert 'aria-valuemin="0" aria-valuemax="4" aria-valuenow="2"' in html
    assert (
        'class="progress-bar bg-blue progress-bar-indeterminate" role="progressbar"'
        in html
    )
    terminal_error_html = html.split('data-message-id="run-3"', 1)[1].split(
        "</button>", 1
    )[0]
    assert 'class="progress-bar bg-red"' in terminal_error_html
    assert "progress-bar-indeterminate" not in terminal_error_html
    assert "aria-valuenow" not in terminal_error_html
    assert "width: 100%" not in terminal_error_html
    assert 'class="modal-dialog modal-xl' in html
    assert 'data-message-id="result-1" data-message-type="result"' in html
    assert 'href="/mount/prefix/results?id=run-1"' in html
    assert 'aria-valuemin="0" aria-valuemax="1" aria-valuenow="1"' in html
    assert 'type="button" data-message-id="run-1" data-message-type="execution"' in html
    assert (
        'data-message-source="" data-run-id="" data-message-source-request-id="" data-message-terminal="false" aria-haspopup="dialog"'
        in html
    )
    assert 'data-bs-title="RUNNING · Inconclusive"' in html
    assert 'aria-label="&lt;img src=x&gt; · RUNNING · Inconclusive"' in html
    assert "data-execution-status" not in html
    assert "data-execution-outcome" not in html
    assert "data-execution-duration hidden" in html
    result["result"]["href"] = "//foreign"
    with pytest.raises(ValueError, match="Invalid workspace link"):
        normalize_messages([result])
    assert "<img src=x>" not in html and "<script>" not in html


@pytest.mark.parametrize(
    "execution",
    [
        {"tone": []},
        {"tone": "javascript"},
        {"inspector_href": "/%2e%2e/other"},
        {"inspector_href": "//foreign"},
        {"inspector_href": "https://foreign"},
        {"duration_ms": True},
        {"duration_ms": 10**12 + 1},
        {"progress": {"completed": 1, "total": 0}},
        {"progress": {"completed": 2, "total": 1}},
        {"progress": {"total": 1}},
        {"progress": {"completed": None, "total": None, "indeterminate": "yes"}},
        {"progress": {"completed": 1, "total": 2, "indeterminate": True}},
        {"progress": []},
        {"metrics": [{"label": "x", "value": "y" * 81}]},
        {"metrics": [{"label": "x", "value": "y"}] * 9},
        {"outcome": "x" * 161},
    ],
)
def test_execution_card_rejects_malformed_projection(execution):
    message = {
        "id": "run",
        "sender": "host",
        "kind": "execution",
        "name": "Check",
        "status": "Running",
        "execution": execution,
    }
    with pytest.raises(ValueError):
        normalize_messages([message])


@pytest.mark.parametrize(
    "timestamp",
    ["unknown", "2026-02-31", "2026-11-19T24:00:00Z", "2026-11-19x09:00"],
)
def test_execution_card_rejects_invalid_timestamps(timestamp):
    with pytest.raises(ValueError):
        normalize_messages(
            [
                {
                    "id": "run",
                    "sender": "host",
                    "kind": "execution",
                    "name": "Check",
                    "status": "Running",
                    "timestamp": timestamp,
                    "execution": {},
                }
            ]
        )


def test_interactive_secret_nonreflection_and_prefix():
    source = payload()
    block = render_chat_workspace(source, "col-12")
    assert "NEVER-REFLECT" not in json.dumps(block)
    assert "NEVER-REFLECT" not in json.dumps(redact_value(source))
    resolve_chat_links(block, "/mount/prefix")
    assert (
        block["composer"]["menu"]["items"][0]["action"]["navigate"]["href"]
        == "/mount/prefix/cases"
    )
    env = Environment(
        loader=FileSystemLoader("src/beeui_module/web/templates"),
        autoescape=select_autoescape(),
    )
    html = env.get_template("components/layout/chat_workspace.html").render(block=block)
    assert "NEVER-REFLECT" not in html and "<script>" not in html
    assert html.index("<textarea") < html.index("ti-plus") < html.index("ti-arrow-up")
    assert "data-chat-action" in html


def test_sensitive_composer_is_explicit_and_type_checked():
    source = payload()
    assert render_chat_workspace(source, "col-12")["composer"]["sensitive"] is False
    source["composer"]["sensitive"] = True
    assert render_chat_workspace(source, "col-12")["composer"]["sensitive"] is True
    source["composer"]["sensitive"] = "true"
    with pytest.raises(ValueError, match="Invalid composer sensitivity"):
        render_chat_workspace(source, "col-12")


def test_pending_message_reflects_normal_text_immediately():
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )

    assert (
        "pendingBody.textContent = composer.redact_pending && mayCarrySecret(sentMessage)"
        in javascript
    )
    assert '? (labels.pending || "Pending")' in javascript
    assert ": sentMessage;" in javascript
    assert 'setCanvasWaiting("sending");' in javascript
    assert "chat-bubble-send-status" not in javascript
    assert "sendStatus" not in javascript


def test_pending_message_hides_possible_secrets():
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )

    assert "function mayCarrySecret(value)" in javascript
    assert "login|session" not in javascript
    assert "Bearer\\s+" in javascript
    assert "api[_ -]?key" in javascript


def test_terminal_canvas_controls_restore_chat_submit_after_sync_failure():
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )

    assert "finally {\n              endControlsSync();" in javascript
    assert "syncingControls = controlsSyncCount > 0;" in javascript
    assert (
        "if (!disposed && workspace.isConnected) setSubmitDisabled(false);"
        in javascript
    )
    assert "readError.status === 409" in javascript
    assert 'response.status === 409 ? "revision_conflict" : null' not in javascript
    assert "if (controlError && controlError.code) {" in javascript
    assert (
        'stateConflict = ["revision_conflict", "case_conflict", "case_updating"].includes(error.code);'
        in javascript
    )


def test_canvas_read_recovery_is_bounded_and_independent_of_run_polling():
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )
    retry = javascript.split(
        "function offerReadRetry(error, retryRead, retryMessage, recoveredAttempts)", 1
    )[1].split("function setCanvasWaiting", 1)[0]
    read = javascript.split("async function readCanvasControls(caseId)", 1)[1].split(
        "async function syncCanvasControls", 1
    )[0]
    sync = javascript.split("async function syncCanvasControls(caseId)", 1)[1].split(
        "function setPolling", 1
    )[0]
    poll = javascript.split("async function poll(", 1)[1].split(
        'workspace.querySelectorAll("[data-chat-select-option]")', 1
    )[0]

    assert "if (retryRead) await retryRead();" in retry
    assert (
        "else if (canvasChat && composer.args.case_id) await syncCanvasControls"
        in retry
    )
    assert "!refresh" not in retry
    assert "var delays = [100, 250, 500, 1000, 1500];" in read
    controls_href = javascript.split("function canvasControlsHref(caseId)", 1)[1].split(
        "function capturePageContext", 1
    )[0]
    assert 'else synchronized.searchParams.delete("message_page");' in controls_href
    assert 'else url.searchParams.delete("message_page");' in controls_href
    assert (
        'fetch(projectionUrl, { credentials: "same-origin", cache: "no-store", redirect: "error" })'
        in read
    )
    assert 'stale.code = "stale_canvas_controls";' in read
    assert "readError.status === 409" in read
    assert 'readError.code === "case_updating"' in read
    assert "refresh.interval_ms === nextRefresh.interval_ms" in javascript
    assert (
        "attempts < refresh.max_attempts && !controller.signal.aborted) return;"
        in javascript
    )
    assert 'setCanvasWaiting("starting")' in javascript
    assert '"Starting research…"' not in javascript
    assert '"Processing…"' in javascript
    assert "renderMessages(" in read and "renderMessagePagination(" in read
    assert (
        "visiblePage !== null && Number.isInteger(envelope.data.presentation.message_count)"
        in read
    )
    assert "unreadMessages.hidden = false" in read
    assert 'notice.dataset.canvasSyncError = "true"' in poll
    assert "return await readCanvasControls(caseId);" in sync
    assert "endControlsSync();" in sync


def test_canvas_waiting_indicator_stays_hidden_after_matching_run_card():
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )
    waiting = javascript.split("function setCanvasWaiting(state)", 1)[1].split(
        "var historyToggle", 1
    )[0]
    assert "waitingActionLifecycleSeen = false;" in javascript
    assert (
        "waitingActionLifecycleSeen = waitingActionLifecycleSeen || Array.prototype.some.call(actionCards"
        in waiting
    )
    assert '"run:" + waitingActionRunId' in waiting
    assert '"message:" + waitingActionMessageId' in waiting
    assert (
        'card.getAttribute("data-message-source-request-id") === waitingActionMessageId'
        in waiting
    )
    assert 'card.getAttribute("data-message-source") === waitingActionRunId' in waiting
    assert "card.isConnected && card.getClientRects().length > 0" in waiting
    assert "visible = visible && !waitingActionLifecycleSeen;" in waiting
    assert 'querySelectorAll(":scope > [data-message-id]")' in waiting
    assert (
        "waitingActionCaseId === composer.args.case_id || !data.complete" in javascript
    )
    assert '} else if (state === "processing" || state === "starting") {' in waiting
    assert (
        "waitingActionLifecycleSeen = waitingActionLifecycleSeen || Array.prototype.some.call("
        in waiting
    )
    assert '"message:" + sourceMessageId' in waiting
    assert (
        'card.getAttribute("data-message-source-request-id") === sourceMessageId'
        in waiting
    )
    assert '"Выполняется…"' in waiting
    assert '"Отправка…"' not in javascript
    assert "chat-bubble-send-status" not in javascript


def test_execution_inspector_accepts_25_control_rows_with_existing_bounds():
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )
    inspector = javascript.split("function inspectorTableRows(table)", 1)[1].split(
        "function renderInspector(data)", 1
    )[0]

    assert "table.rows.length > 32" in inspector
    assert "table.columns.length > 6" in inspector
    assert "boundedText(cell, 128)" in inspector


def test_progressive_navigation_does_not_repeat_case_reads_automatically():
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )
    bounded = javascript.split("async function boundedJson(", 1)[1].split(
        "function messageUrl", 1
    )[0]
    navigation = javascript.split("function replacePageTabs(", 1)[1].split(
        "window.beeuiNavigatePageTabs", 1
    )[0]

    assert "response, allowUnsuccessful" in bounded
    assert "!response.ok && allowUnsuccessful !== true" in bounded
    assert "function fetchPageTabs()" in navigation
    assert navigation.count("window.fetch(url.href, options)") == 1
    assert "response.status === 409 && attempt < 5" not in navigation
    assert "boundedJson(response, true)" in navigation
    assert (
        "conflictError.code = conflict && conflict.error && conflict.error.code;"
        in navigation
    )
    assert "[250, 500, 1000, 2000, 3000][attempt]" not in navigation
    assert 'error.code === "case_updating"' in navigation
    assert "error.status === 403" in navigation
    assert '"Access to the selected Case was denied."' in navigation
    assert "data-page-tabs-read-error" in navigation
    assert "window.location.assign(url.href);" in navigation
    assert 'setAttribute("data-page-tabs-read-error", "")' in navigation
    assert 'textContent = ru ? "Повторить чтение" : "Retry reading";' in navigation
    assert 'surface.insertAdjacentElement("afterend", notice);' in navigation


def test_execution_progress_uses_tabler_determinate_and_indeterminate_bars():
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )
    template = Path(
        "src/beeui_module/web/templates/components/layout/chat_workspace.html"
    ).read_text(encoding="utf-8")

    assert 'class="progress progress-sm w-100 mt-1"' in template
    assert "progress-bar-indeterminate" in template
    assert 'classList.add("progress-bar-indeterminate")' in javascript
    assert (
        "var activeZeroProgress = progress && Number.isInteger(progress.completed)"
        in javascript
    )
    assert "progress.completed === 0 && Number.isInteger(progress.total)" in javascript
    assert "message.terminal === false" in javascript
    assert '["Queued", "Running"].includes(message.status)' not in javascript
    assert "progress.total != null && !activeZeroProgress" in javascript
    assert "progress.indeterminate === true || activeZeroProgress" in javascript
    assert (
        "progress.indeterminate === true || activeZeroProgress) && !result && message.terminal !== true"
        in javascript
    )
    assert "card.progress.indeterminate and not message.terminal" in template
    assert (
        "progress.indeterminate === true && (result || message.terminal === true || progress.total != null)"
        in javascript
    )
    assert (
        'progressValue.classList.add("bg-" + (progress.tone || "blue"))' in javascript
    )
    assert 'class="progress-bar bg-{{ card.progress.tone' in template


def test_terminal_execution_cannot_request_indeterminate_progress():
    message = {
        "id": "terminal-run",
        "sender": "host",
        "kind": "execution",
        "name": "Discovery",
        "status": "Completed",
        "terminal": True,
        "execution": {
            "progress": {
                "completed": None,
                "total": None,
                "indeterminate": True,
            }
        },
    }

    with pytest.raises(ValueError, match="Invalid execution terminal progress"):
        normalize_messages([message])


def test_result_order_waits_for_terminal_execution_for_every_run():
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )
    messages = javascript.split("function renderMessages(", 1)[1].split(
        "var seen = new Set()", 1
    )[0]
    controls = javascript.split("async function readCanvasControls(caseId)", 1)[
        1
    ].split("async function syncCanvasControls", 1)[0]

    assert 'message.kind === "execution" && message.terminal === true' in messages
    assert 'message.kind === "execution" && message.terminal !== true' in messages
    assert "activeExecutionRunIds.has(runId)" in messages
    assert "if (!terminalExecutionRunIds.has(runId))" in messages
    assert "appendOnly === false || !liveActionRunIds.has(runId)" not in messages
    assert "activeExecutionRunIds.has(runId)" in messages
    assert "awaitingSqlApprovalRunId && projectedMessages.some" in controls
    assert 'message.kind === "result" && message.terminal === true' in controls
    assert '"investigation", "refused", "publication_error"' in controls
    assert "var expectedRunVisible" not in controls


def test_capture_diagnostic_selects_active_sqli_verification_profile():
    from beeui_module.blocks.chat_workspace import normalize_messages

    card = normalize_messages(
        [
            {
                "id": "capture",
                "sender": "host",
                "kind": "execution",
                "name": "HTTP Capture",
                "status": "Running",
                "terminal": False,
                "source": "web-parent-run",
                "run_id": "web-parent-run",
                "source_message_id": "saved-sqli-source",
                "execution": {
                    "kind": "verification",
                    "profile": "sqli-union-columns-get-v1",
                    "run_id": "web-child-run",
                    "progress": {
                        "completed": 12,
                        "total": 25,
                        "tone": "blue",
                    },
                },
            }
        ]
    )[0]
    assert card["execution"]["kind"] == "verification"
    assert card["execution"]["profile"] == "sqli-union-columns-get-v1"
    assert card["execution"]["run_id"] == "web-child-run"
    assert card["source"] == "web-parent-run"
    assert card["run_id"] == "web-parent-run"
    assert card["source_message_id"] == "saved-sqli-source"
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )
    assert 'message.execution.kind === "verification"' in javascript
    assert '"sqli-union-columns-get-v1"' in javascript


def test_message_normalizer_preserves_hex_source_message_binding():
    from beeui_module.blocks.chat_workspace import normalize_messages

    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )
    source_id = "1" + "a" * 31
    messages = normalize_messages(
        [
            {
                "id": "refusal-message",
                "sender": "host",
                "type": "refused",
                "source": source_id,
                "run_id": source_id,
                "name": "BeeAgent",
                "text": "Add the URL to identify the target for this task.",
            }
        ]
    )
    assert messages[0]["source"] == source_id
    assert messages[0]["run_id"] == source_id
    assert "message.terminal === false" in javascript


def test_result_progress_is_required_and_has_publication_semantics():
    from beeui_module.blocks.chat_workspace import normalize_messages

    message = {
        "id": "result",
        "sender": "host",
        "kind": "result",
        "name": "Stage result",
        "status": "Candidate",
        "result": {"href": "/results"},
    }
    with pytest.raises(ValueError, match="Result cards require a details link"):
        normalize_messages([message])
    message["result"]["progress"] = {
        "completed": 1,
        "total": 1,
        "tone": "blue",
    }
    card = normalize_messages([message])[0]["result"]
    assert card["progress"] == {
        "completed": 1,
        "total": 1,
        "tone": "blue",
        "indeterminate": False,
    }
    contract = Path("docs/COMPONENTS.md").read_text(encoding="utf-8")
    assert "completion of publishing the result" in contract
    assert "does not indicate verification of a finding" in contract


def test_graph_node_details_use_shared_inspector_and_confirmed_edges():
    javascript = Path("src/beeui_module/web/static/js/research.js").read_text(
        encoding="utf-8"
    )
    inspector = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )
    template = Path(
        "src/beeui_module/web/templates/components/research_section.html"
    ).read_text(encoding="utf-8")
    assert "function nodeDetails(id)" in javascript
    assert "edge.evidence_count > 0" in javascript
    assert (
        "inspection.open(button.dataset.inspectionId, title, href, button, context, inlineData)"
        in javascript
    )
    assert "if (inlineData) renderInspector(inlineData)" in inspector
    assert 'data-inspection-id="{{ node.inspector_id or node.id }}"' in template


def test_terminal_graph_refresh_does_not_block_chat_controls():
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )
    controls = javascript.split("async function readCanvasControls(", 1)[1].split(
        "async function syncCanvasControls(", 1
    )[0]
    graph = javascript.split("async function syncTerminalGraph(", 1)[1].split(
        "function syncGraphForProjection(", 1
    )[0]
    graph_sync = javascript.split("function syncGraphForProjection(", 1)[1].split(
        "function capturePageContext(", 1
    )[0]
    assert (
        "syncGraphForProjection(caseId, envelope.data.revision, pageContext, projectedMessages);"
        in controls
    )
    assert "nextFingerprint === graphEventFingerprint" in graph_sync
    assert "graphEventInFlightFingerprint" in graph_sync
    assert "graphSyncPending = request;" in graph_sync
    assert "startGraphSync(request);" in graph_sync
    assert "if (graphSyncPromise)" in graph_sync
    assert "requestRevision !== graphSyncRevision" in javascript
    assert "requestRevision === graphSyncRevision && applied" in graph_sync
    assert "await syncTerminalGraph(" not in controls
    assert 'notice.dataset.canvasSyncError = "true"' not in graph
    assert "data-graph-runtime-status" in graph


def test_graph_lifecycle_uses_pending_projection_and_ignores_superseded_revision():
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )
    graph = javascript.split("async function syncTerminalGraph(", 1)[1].split(
        "function syncGraphForProjection(", 1
    )[0]
    pending = javascript.split("if (graphSection && data.canvas_graph)", 1)[1].split(
        "renderContext(data.context)", 1
    )[0]

    assert "graphSection.beeuiPendingGraph = graph" in graph
    assert "if (String(data.revision) !== String(revision)) {" in graph
    assert "graphEventDeferredFingerprint = requestFingerprint;" in graph
    assert 'error && error.name === "AbortError") return false;' in graph
    assert 'error.status === 409 && error.code === "case_updating"' in graph
    assert "terminal_graph_renderer_unavailable" not in graph
    assert "terminal_graph_revision_changed" not in graph
    assert "graphStatus.dataset.graphFailure" in graph
    assert "delete graphStatus.dataset.graphFailure" in pending


def test_new_case_middle_click_posts_once_and_keeps_current_page():
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )
    new_case = javascript.split("function createCase(openInNewTab)", 1)[1].split(
        "var closeRowOverlay", 1
    )[0]

    assert 'addEventListener("auxclick"' in new_case
    assert "if (event.button !== 1) return;" in new_case
    assert 'window.open("about:blank", "_blank")' in new_case
    assert "newTab.opener = null" in new_case
    assert 'requestBoundedAction("execute"' in new_case
    assert "if (newTab) newTab.location.replace(url.href);" in new_case
    assert "newTab.close();" in new_case
    assert "window.location.assign(url.href);" in new_case


def test_network_read_preserves_bounded_json_failure_reason():
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )
    bounded = javascript.split("async function boundedJson(", 1)[1].split(
        "function messageUrl", 1
    )[0]
    network = javascript.split("async function refreshNetwork(", 1)[1].split(
        "function startNetworkRefresh(", 1
    )[0]
    assert 'oversized.code = "response_body_too_large"' in bounded
    assert "oversized.receivedBytes = size" in bounded
    assert 'invalidJson.code = "invalid_json_response"' in bounded
    assert 'parseError.code = "invalid_network_response"' not in network
    assert "status.dataset.networkReadBytes" in network
    assert (
        "status.dataset.networkReadDiagnostic = error.diagnosticCode || error.code"
        in network
    )
    assert "Saved HTTP observations are currently unavailable." in network
    retry = javascript.split("function offerReadRetry(", 1)[1].split(
        "function setCanvasWaiting(", 1
    )[0]
    assert "notice.dataset.canvasSyncDiagnostic = diagnosticCode" in retry
    assert "hideTechnicalCode" in retry


def test_history_page_keeps_unread_notice_until_latest_page_is_opened():
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )
    messages = javascript.split("function renderMessages(", 1)[1].split(
        "function renderMessagePagination(", 1
    )[0]
    controls = javascript.split("async function readCanvasControls(", 1)[1].split(
        "async function syncCanvasControls(", 1
    )[0]
    assert "isLatestMessagePage() && isLatestMessageRead(viewport)" in messages
    assert (
        "newMessages.hidden = (isLatestMessagePage() && isLatestMessageRead(viewport))"
        in messages
    )
    assert (
        "visiblePage !== null && Number.isInteger(envelope.data.presentation.message_count)"
        in controls
    )
    assert "unreadMessages.hidden = false" in controls
    assert "acceptedOnHistoryPage.hidden = false" in javascript
    assert "unreadAfterHistorySend.hidden = false" in javascript
    history_click = javascript.split(
        "workspace.beeuiHandleHistoryPageClick = async function", 1
    )[1].split("function renderContext", 1)[0]
    assert "if (page === null)" in history_click
    assert "latestNotice.hidden = true" in history_click
    assert 'submittedUrl.searchParams.has("message_page")' in javascript
    assert "submittedAtHistoryBottom" not in javascript


def test_sqli_approval_expiration_is_not_reported_as_revision_conflict():
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )
    approval = javascript.split(
        'if (kind === "action" && action.action_id === "beescan_sqli_approval"',
        1,
    )[1].split("var container = workspace.querySelector", 1)[0]
    assert "candidate.disabled === true" in approval
    assert '/expired|истек/i.test(candidate.label || "")' in approval
    assert (
        "Срок разрешения SQLi истёк. Продолжите исследование в текущем Case для нового разрешения."
        in approval
    )
    assert (
        "The SQLi approval expired. Continue the investigation in this Case to request a new approval."
        in approval
    )


def test_execution_cards_reconcile_with_signed_run_identity():
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )
    card = javascript.split("function executionCard(message)", 1)[1].split(
        'workspace.addEventListener("click", function (event)', 1
    )[0]
    merge = javascript.split("function mergeMessageNodes(", 1)[1].split(
        'workspace.addEventListener("click", function (event)', 1
    )[0]
    chat = javascript.split("Promise.resolve().then(function () {", 1)[1].split(
        "workspace.beeuiChatCleanup", 1
    )[0]
    assert 'typeof message.source_message_id === "string"' in card
    assert (
        'card.dataset.messageSourceRequestId = typeof message.source_message_id === "string"'
        in card
    )
    assert "authoritativeExecutionRuns" in merge
    assert "terminalExecutionSources" in merge
    assert "incomingById.has(node.dataset.messageId)" in merge
    assert 'node.querySelector("[data-one-time-result]")' in merge
    assert "replacement.appendChild(oneTimeResult)" in merge
    assert (
        "merged = prepend ? additions.concat(merged) : merged.concat(additions);"
        in merge
    )
    assert ".sort(function (left, right)" not in merge
    assert "pending-discovery-" not in chat


def test_one_time_result_is_rendered_before_controls_reconciliation():
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )
    success = javascript.split("actionResponse = response;", 1)[1].split(
        "} catch (error) {", 1
    )[0]

    assert (
        "if (action.result_field) actionResult(action, response, true, trigger);"
        in success
    )
    assert success.index(
        "actionResult(action, response, true, trigger)"
    ) < success.index("await syncCanvasControls(action.args.case_id)")
    assert (
        "if (!action.result_field) actionResult(action, response, true, trigger);"
        in success
    )
    assert 'resultCopy.addEventListener("click", async function ()' in javascript
    assert 'resultClose.addEventListener("click", function ()' in javascript
    assert "The one-time reveal was used." in javascript
    assert "The one-time reveal expired." in javascript
    assert "The API key was not obtained." in javascript
    assert "The API key is unavailable under the current authorization" in javascript
    assert "latestRevealLabel || revealStateMessage" in javascript


def test_terminal_run_keeps_polling_until_conversation_result_is_published():
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )
    poll = javascript.split("async function poll(generation)", 1)[1].split(
        'workspace.addEventListener("visibilitychange"', 1
    )[0]
    assert 'message.kind === "execution" && message.terminal === true' in poll
    assert '"investigation", "refused", "publication_error"' in poll
    assert "if (data.complete && awaitingTerminalConversation)" in poll
    waiting_branch = poll.split(
        "if (data.complete && awaitingTerminalConversation)", 1
    )[1].split("terminalConversationWaits = 0;", 1)[0]
    complete_branch = poll.split("if (data.complete) {", 1)[1].split(
        "terminal = true;", 1
    )[0]
    assert (
        'controlError.status === 409 && controlError.code === "case_updating"'
        in complete_branch
    )
    assert "schedulePoll(generation);" in waiting_branch
    assert "terminal = true;" not in complete_branch
    assert "schedulePoll(generation);" in poll


def test_live_progress_poll_retries_case_updates_until_the_shared_budget():
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )
    poll = javascript.split("async function poll(generation)", 1)[1].split(
        'workspace.querySelectorAll("[data-chat-select-option]")', 1
    )[0]
    updating = poll.split(
        'if (canvasChat && composer.args.case_id &&\n            error.status === 409 && error.code === "case_updating") {',
        1,
    )[1].split("        failures += 1;\n        var transientPollRead", 1)[0]
    successful_poll = poll.split("renderCanvasComposer(data.canvas_composer);", 1)[
        1
    ].split("        data.values.forEach", 1)[0]

    assert "renderCanvasComposer(data.canvas_composer);" in poll
    assert "await syncCanvasControls" not in successful_poll
    assert "schedulePoll(generation);" in updating
    assert "failures < 5" not in updating
    assert "await syncCanvasControls" not in updating
    waiting = javascript.split("function setCanvasWaiting(state)", 1)[1].split(
        "function preserveCanvasWaitingOnReadFailure", 1
    )[0]
    assert "waitingActionLifecycleKey !== actionKey" in waiting
    assert (
        "waitingActionLifecycleSeen = waitingActionLifecycleSeen || Array.prototype.some.call(actionCards"
        in waiting
    )
    assert (
        'card.getAttribute("data-message-source-request-id") === waitingActionMessageId'
        in waiting
    )
    assert "visible = visible && !waitingActionLifecycleSeen;" in waiting


def test_case_title_rename_is_single_click_and_controls_refresh_does_not_lock_it():
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )
    rename = javascript.split(
        'workspace.addEventListener("click", function (event) {', 1
    )[1].split('var deletion = event.target.closest("[data-workspace-delete]")', 1)[0]
    refresh = javascript.split("workspace.beeuiRefreshCaseHeader = async function", 1)[
        1
    ].split("function stopNetworkRefresh()", 1)[0]
    assert 'event.target.closest("[data-workspace-title-rename]")' in javascript
    assert 'workspace.addEventListener("dblclick"' not in javascript
    assert (
        "caseTitle.disabled !== (projectedHeader.rename.disabled === true)"
        in javascript
    )
    assert (
        "caseTitle.disabled !== (data.canvas_header.rename.disabled === true)"
        in javascript
    )
    assert 'keyEvent.key === "Escape"' in rename
    assert 'form.addEventListener("submit"' in rename
    assert "title.disabled = header.rename.disabled === true;" in refresh
    assert "offerReadRetry(" in refresh


def test_empty_canvas_workspace_requires_explicit_case_creation():
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )
    template = Path(
        "src/beeui_module/web/templates/components/layout/canvas_workspace.html"
    ).read_text(encoding="utf-8")

    bootstrap = javascript.split("if (bootstrap) {", 1)[1].split(
        "var chat = workspace.querySelector", 1
    )[0]
    assert "createCase();" not in bootstrap
    assert 'createButton.addEventListener("click"' in javascript
    assert "Создать Case" in template
    assert "data-workspace-new-case=" in template
    assert 'data-workspace-bootstrap-status role="status" hidden' in template
    launcher = template.split('{% else %}\n  <div class="beeui-workspace-canvas">', 1)[
        0
    ]
    assert launcher.index("data-workspace-new-case=") < launcher.index("История Cases")
    assert "data-workspace-case-search" in launcher
    assert "data-workspace-case-list" in launcher
    assert "data-workspace-case-menu" not in launcher
    assert "data-workspace-cases-toggle" not in launcher
    assert "var launcherMenu" not in bootstrap
    launcher_markup = launcher.split('<section class="beeui-workspace-launcher"', 1)[1]
    assert launcher_markup.count("</div>") == launcher_markup.count("<div")
    assert "openRowOverlay(toggle, workspace)" in bootstrap
    assert "beeui-workspace-row-overlay" in javascript


def test_network_refresh_exposes_retry_state():
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )
    template = Path(
        "src/beeui_module/web/templates/components/layout/canvas_workspace.html"
    ).read_text(encoding="utf-8")
    assert 'data-workspace-network-status role="status"' in template
    assert "data-workspace-network-retry" in template
    assert "Could not load HTTP observations (HTTP " in javascript
    assert "status.dataset.networkReadError" in javascript
    assert "status.dataset.networkReadUrl" in javascript
    assert "status.dataset.networkReadContentType" in javascript
    assert "status.dataset.networkReadException" in javascript
    assert "invalidJson.status = response.status;" in javascript
    assert "invalidJson.contentType = contentType;" in javascript
    assert (
        "var transientRead = !readError.status || readError.status >= 500" in javascript
    )
    assert 'addEventListener("click", startNetworkRefresh)' in javascript
    assert "var requestTimeout = window.setTimeout" in javascript
    assert 'readError.code = "network_read_timeout"' in javascript
    assert "signal: attemptController.signal" in javascript
    assert (
        "networkReadFailures = 0;\n            error = null;\n            break;"
        in javascript
    )


def test_post_success_and_unknown_outcome_use_read_only_case_reconciliation():
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )
    chat = javascript.split("Promise.resolve().then(function () {", 1)[1].split(
        "workspace.beeuiChatCleanup", 1
    )[0]

    assert "await syncCanvasControls(currentCaseId);" in chat
    assert "var reconciled = await syncCanvasControls(currentCaseId);" in chat
    assert (
        'requestBoundedAction("execute", { action_id: actionId, payload: payload }'
        in chat
    )
    assert (
        "offerReadRetry(readError, function () { return syncCanvasControls(currentCaseId); });"
        in chat
    )
    assert (
        "The message was saved. Case state was refreshed; the action was not sent again."
        in chat
    )


def test_accepted_sqli_allow_recovers_with_read_only_polling():
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )
    assert "approvalAcknowledged && retryableApprovalRead" in javascript
    assert "setPolling({" in javascript
    assert "max_attempts: 300" in javascript


def test_sqli_approval_stays_locked_until_saved_server_decision_is_read():
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )
    approval = javascript.split(
        'if (kind === "action" && action.action_id === "beescan_sqli_approval"',
        1,
    )[1].split('var container = workspace.querySelector("[data-chat-forms]")', 1)[0]
    render = javascript.split("function renderMessages(", 1)[1].split(
        "function renderContext(", 1
    )[0]

    assert "sqliApprovalActionRunId = action.args.run_id;" in approval
    assert "if (!approvalPostStarted || approvalRefused)" in approval
    assert "button.disabled = action.disabled || sqliApprovalInFlight" in render
    assert "sqliApprovalRunVisible" not in render
    assert 'message.type === "sqli_approval"' not in javascript
    assert "awaitingSqlApprovalRunId && projectedMessages.some" in javascript
    assert 'message.execution.kind === "verification"' in javascript


def test_sqli_approval_poll_survives_old_complete_projection_until_capture():
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )
    read = javascript.split("async function readCanvasControls(caseId)", 1)[1].split(
        "async function syncCanvasControls", 1
    )[0]
    poll = javascript.split("async function poll(generation)", 1)[1].split(
        'workspace.querySelectorAll("[data-chat-select-option]")', 1
    )[0]

    assert (
        "if ((awaitingSqlApprovalRunId || sqliApprovalInFlight) && !nextRefresh)"
        in read
    )
    assert "if (data.complete && (sqliApprovalInFlight ||" in poll
    assert "acceptedSqlApprovalCaseId === composer.args.case_id" in poll
    assert "!acceptedSqlApprovalRunVisible" in poll
    assert "schedulePoll(generation);" in poll


def test_accepted_sqli_allow_starts_the_single_status_poll_without_waiting_for_controls():
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )
    approval_post = javascript.split(
        'var response = await requestBoundedAction(\n              "execute",\n              { action_id: freshApproval.action_id',
        1,
    )[1].split("if (response.ok !== true)", 1)[0]
    poll = javascript.split("async function poll(generation)", 1)[1].split(
        'workspace.querySelectorAll("[data-chat-select-option]")', 1
    )[0]

    assert "function () {" in approval_post
    assert "approvalPostStarted = true;" in approval_post
    assert "setPolling({" in approval_post
    assert "await syncCanvasControls(approvalCaseId)" not in approval_post
    approval_ack = javascript.split("approvalAcknowledged = true;", 1)[1].split(
        "} catch (error) {", 1
    )[0]
    assert "setPolling(null);" not in approval_ack
    assert 'setCanvasWaiting("processing");' in approval_ack
    assert (
        "setPolling({\n              href: canvasControlsHref(approvalCaseId)"
        in approval_ack
    )
    action_request = javascript.split("async function requestBoundedAction(", 1)[
        1
    ].split("function boundedActionMessage", 1)[0]
    assert action_request.index(
        "var pendingResponse = fetch(path"
    ) < action_request.index("if (onPost) onPost();")
    assert "waitingActionCaseId = approvalCaseId;" in javascript
    assert 'setCanvasWaiting("sending");' in javascript
    assert "sqliApprovalInFlight" in poll
    assert "acceptedSqlApprovalCaseId === composer.args.case_id" in poll
    assert "!acceptedSqlApprovalRunVisible" in poll
    read_controls = javascript.split("async function readCanvasControls(caseId)", 1)[
        1
    ].split("async function syncCanvasControls", 1)[0]
    assert (
        "(awaitingSqlApprovalRunId || sqliApprovalInFlight) && !nextRefresh"
        in read_controls
    )
    assert (
        "waitingActionCaseId === caseId || !envelope.data.presentation.complete"
        in read_controls
    )
    assert "preserveCanvasWaitingOnReadFailure" in javascript
    waiting_failure = javascript.split(
        "function preserveCanvasWaitingOnReadFailure(", 1
    )[1].split("var historyToggle", 1)[0]
    assert 'setCanvasWaiting(actionPending ? "processing" : "")' in waiting_failure
    assert "waiting.dataset.status" not in waiting_failure
    assert "Retrying read only" not in waiting_failure


def test_live_terminal_summary_reveal_is_deferred_once_per_case_and_run():
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )

    assert "var deferredSummaryTimers = new Map();" in javascript
    assert "deferredResultTimers" not in javascript
    assert "}, 180));" not in javascript
    assert "if (deferredResultRunIds.has(deferredSummary.source))" in javascript
    assert "releasedSummaryKeys.has(nextSummaryKey)" in javascript
    assert "deferredSummaryMessageIds.add(deferredSummary.id);" in javascript
    assert (
        "if (appendOnly !== false && !existingIds.has(deferredSummary.id))"
        in javascript
    )
    assert "if (!deferredSummaryTimers.has(nextSummaryKey))" in javascript
    assert "delay: 5100" in javascript
    assert "if (deferredResultRunIds.has(deferredSummary.source))" in javascript
    assert "deferredSummaryMessages.forEach" in javascript
    assert "deferredSummaryRequests.push" in javascript
    assert "}, request.delay));" in javascript
    assert "liveActionRunIds" not in javascript
    assert "deferredSummaryTimers.clear();" in javascript
    assert "clearTimeout(deferredTimer);" in javascript
    assert "var latestCanvasProjection = null;" in javascript
    assert (
        "renderMessages(projection.messages, true, projection.messageCount);"
        in javascript
    )
    assert "syncCanvasControls(deferredResultCaseId)" not in javascript
    assert "syncCanvasControls(deferredCaseId)" not in javascript
    assert "scheduleSummaryReveal(deferredSummaryRequests);" in javascript
    assert javascript.index(
        "root.replaceChildren.apply(root, mergedNodes)"
    ) < javascript.rindex("scheduleSummaryReveal(deferredSummaryRequests);")


def test_live_graph_sync_fingerprint_ignores_counter_only_changes():
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )
    sync = javascript.split("function syncGraphForProjection(", 1)[1].split(
        "function capturePageContext", 1
    )[0]
    poll = javascript.split("async function poll(generation)", 1)[1].split(
        'workspace.addEventListener("visibilitychange"', 1
    )[0]

    assert "message.status" in sync
    assert "progress.completed" not in sync
    assert "progress.total" not in sync
    assert "JSON.stringify([String(revision), graphEvents])" in sync
    assert "syncGraphForProjection(" in poll
    assert "graphSyncPending = request;" in sync
    assert "startGraphSync(request);" in sync
    assert "syncTerminalGraph(" in sync
    assert "requestRevision !== graphSyncRevision" in javascript
    assert "if (graphSyncPromise)" in sync


def test_accepted_sqli_allow_keeps_the_existing_controls_polling():
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )
    accepted = javascript.split("approvalAcknowledged = true;", 1)[1].split(
        "} catch (error)", 1
    )[0]

    assert "setPolling(null)" not in accepted
    assert 'setCanvasWaiting("processing")' in accepted
    assert "setPolling({" in accepted


def test_canvas_results_keeps_navigation_and_inspector_references_separate():
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )
    renderer = javascript.split("function renderCanvasResults(", 1)[1].split(
        "async function refreshCanvasPanel", 1
    )[0]

    assert "messageUrl(item.href)" in renderer
    assert "messageUrl(item.inspector_href)" in renderer
    assert 'inspectorHref.pathname.startsWith(inspectorPrefix + "/api/")' in renderer
    assert 'inspectorParams.get("case_id") !== activeCaseId()' in renderer
    assert "chat.beeuiOpenExecutionInspector" in renderer
    assert 'inspectorParams.get("case_id") !== activeCaseId()' in renderer
    assert '"Invalid Results Inspector reference"' in renderer
    assert '"projection: " + error.code' in javascript
    assert '"API request: canvas_panel_request_failed"' in javascript
    assert '"render: " + (error.code || "panel_render_failed")' in javascript


def test_canvas_submit_posts_without_preflight_and_recovers_stale_response():
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )
    chat = javascript.split("Promise.resolve().then(function () {", 1)[1].split(
        "workspace.beeuiChatCleanup", 1
    )[0]
    submit = chat.split("}).then(async function (response)", 1)[0]
    stale = chat.split('if (error && error.code === "stale_canvas_controls")', 1)[
        1
    ].split('setCanvasWaiting("");', 1)[0]

    assert (
        'requestBoundedAction("execute", { action_id: actionId, payload: payload }'
        in submit
    )
    assert "syncCanvasControls" not in submit
    assert "controlsSyncCount = Math.max(0, controlsSyncCount - 1);" in javascript
    assert "if (!disposed && workspace.isConnected) setSubmitDisabled(false);" in stale
    assert "submit.disabled = sendingActive" in javascript
    assert "disabled || composer.disabled || syncingControls;" in javascript
    assert (
        "The Case is being updated. The submission outcome is unconfirmed. Retry reading only; the action will not be sent again."
        in javascript
    )
    assert (
        "if (!postAttempted && messageInput && sentMessage && !composer.sensitive)"
        in stale
    )
    assert "messageInput.value = sentMessage;" in chat


def test_canvas_submit_blocks_report_safe_reason_and_preserve_draft():
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )
    chat = javascript.split("function submitOnEnter(event)", 1)[1].split(
        "workspace.beeuiChatCleanup", 1
    )[0]

    for reason in (
        "submit_disabled",
        "composer_disabled",
        "controls_syncing",
        "stale_canvas_controls",
        "controls_read_failure",
    ):
        assert f'"{reason}"' in chat
    assert "notice.dataset.submitBlockReason = reason;" in javascript
    assert 'console.info("BeeUI chat submission blocked", reason);' in javascript
    assert "Your draft is preserved" in chat
    assert chat.index(
        "if (composer.disabled || syncingControls || submit.disabled)"
    ) < chat.index("input.form.requestSubmit();")
    assert 'requestBoundedAction("execute"' in chat


def test_canvas_case_action_reenables_submit_after_control_sync():
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )
    action_result = javascript.split("function actionResult(", 1)[1].split(
        "function contextAction(", 1
    )[0]
    changed_case = action_result.split("if (changedCase) {", 1)[1].split(
        "beginControlsSync(); setSubmitDisabled(true);", 1
    )[0]
    success = action_result.split("beginControlsSync(); setSubmitDisabled(true);", 1)[
        1
    ].split("}).catch(function (error)", 1)[0]
    failure = action_result.split("}).catch(function (error)", 1)[1]

    assert 'refreshWorkspace(url, "push");' in changed_case
    assert "return;" in changed_case
    assert "syncCanvasControls(caseId)" not in changed_case
    assert (
        "endControlsSync();\n          if (!disposed && workspace.isConnected) setSubmitDisabled(false);"
        in success
    )
    assert (
        "endControlsSync();\n          if (!disposed && workspace.isConnected) setSubmitDisabled(false);"
        in failure
    )
    assert "submit.disabled = sendingActive" in javascript
    assert "disabled || composer.disabled || syncingControls;" in javascript


def test_canvas_case_sync_uses_the_outer_workspace_and_matching_controls_url():
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )

    assert 'workspace.closest("[data-canvas-workspace]")' in javascript
    assert "canvasWorkspace.dataset.workspaceCaseId = next.args.case_id;" in javascript
    assert (
        'canvasWorkspace.dispatchEvent(new CustomEvent("beeuiworkspacecasechange"));'
        in javascript
    )
    assert 'synchronized.searchParams.get("run_id") === caseId' in javascript
    assert 'synchronized.searchParams.get("canvas") === "controls"' in javascript
    assert (
        'workspace.addEventListener("beeuiworkspacecasechange", caseChanged);'
        in javascript
    )


def test_result_modal_keeps_large_authorized_detail_bounded_and_extracts_content():
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )

    assert "var maximum = 1048576;" in javascript
    assert (
        'parsed.querySelector(".beeui-detail-sections") || parsed.querySelector(".page-body")'
        in javascript
    )
    assert (
        'credentials: "same-origin", cache: "no-store", redirect: "error"' in javascript
    )


@pytest.mark.parametrize(
    "change",
    [
        {"kind": "javascript"},
        {"id": "../escape"},
        {"id": "__proto__"},
        {"action": {"action_id": "../escape"}},
        {
            "action": {
                "action_id": "upload",
                "navigate": {"href": "//foreign", "param": "id", "result_key": "id"},
            }
        },
    ],
)
def test_untrusted_menu_refusal(change):
    source = payload()
    source["composer"]["menu"]["items"][0].update(change)
    with pytest.raises(ValueError):
        render_chat_workspace(source, "col-12")


def test_bounded_menu_property_inputs():
    for count in range(7, 40):
        source = payload()
        source["composer"]["menu"]["items"] *= count
        with pytest.raises(ValueError):
            render_chat_workspace(source, "col-12")
    for bad in (None, False, 1, [], "text", {"action_id": "a", "args": {"x": []}}):
        source = payload()
        source["composer"]["menu"]["items"][0]["action"] = deepcopy(bad)
        with pytest.raises(ValueError):
            render_chat_workspace(source, "col-12")


def test_registered_upload_auth_csrf_limits_and_embedded_mount():
    calls = []

    def callback(arguments, files, actor):
        calls.append((arguments, files, actor))
        return ok_result({"id": "saved"})

    child = FastAPI()
    service = AuthService(
        {
            "enabled": True,
            "session_secret": "test-only-secret",
            "operator_token": "op",
            "admin_token": "admin",
            "cookie_secure": False,
            "cookie_samesite": "lax",
        }
    )
    child.state.beeui_auth_service = service
    register_upload_routes(
        child, "/prefix", SimpleNamespace(upload_actions={"attach": callback})
    )
    app = FastAPI()
    app.mount("/embed", child)
    client = TestClient(app)
    path = "/embed/prefix/api/actions/upload"
    body = {"action_id": "attach", "payload": '{"revision":"1"}'}
    files = {"files": ("note.txt", b"bounded", "text/plain")}
    assert client.post(path, data=body, files=files).status_code == 401
    viewer, cookie = service.create_principal_session("viewer", UserRole.viewer)
    assert viewer is not None
    assert cookie is not None
    client.cookies.set(service.cookie_name(), cookie)
    assert (
        client.post(
            path, data=body, files=files, headers={"X-CSRF-Token": viewer.csrf_token}
        ).status_code
        == 403
    )
    session, cookie = service.create_principal_session("operator", UserRole.operator)
    assert session is not None
    assert cookie is not None
    client.cookies.set(service.cookie_name(), cookie)
    assert client.post(path, data=body, files=files).status_code == 403
    assert (
        client.post(
            path, data=body, files=files, headers={"X-CSRF-Token": "wrong"}
        ).status_code
        == 403
    )
    assert calls == []
    headers = {"X-CSRF-Token": session.csrf_token}
    assert (
        client.post(
            path, data={**body, "action_id": "foreign"}, files=files, headers=headers
        ).status_code
        == 400
    )
    assert (
        client.post(
            path, data=body, files={"files": ("large", b"x" * 2097153)}, headers=headers
        ).status_code
        == 400
    )
    response = client.post(path, data=body, files=files, headers=headers)
    assert response.status_code == 200
    assert response.json()["data"]["id"] == "saved"
    assert len(calls) == 1 and calls[0][2]["user_id"] == "operator"


def test_context_field_inheritance_is_explicit_and_excludes_secrets():
    source = payload()
    fields = source["composer"]["menu"]["items"][0]["action"]["fields"]
    fields[0]["inherit"] = True
    with pytest.raises(ValueError):
        render_chat_workspace(source, "col-12")
    fields[0].update(type="text", inherit="true")
    with pytest.raises(ValueError):
        render_chat_workspace(source, "col-12")
    fields[0]["inherit"] = True
    block = render_chat_workspace(source, "col-12")
    assert (
        block["composer"]["menu"]["items"][0]["action"]["fields"][0]["inherit"] is True
    )


def test_history_actions_are_bounded_siblings_and_prefix_safe():
    source = payload()
    source["history"] = [
        {
            "id": "owned",
            "title": "<case>",
            "href": "/cases?id=owned",
            "actions": [
                {
                    "action_id": "rename",
                    "label": "Rename",
                    "disabled": False,
                    "fields": [{"name": "title", "type": "text"}],
                    "redirect": "/cases?id=owned",
                },
                {
                    "action_id": "archive",
                    "disabled": False,
                    "confirmation": "Preserve evidence",
                    "redirect": "/cases",
                },
            ],
        }
    ]
    block = render_chat_workspace(source, "col-12")
    resolve_chat_links(block, "/embed")
    assert block["history"][0]["actions"][0]["redirect"] == "/embed/cases?id=owned"
    env = Environment(
        loader=FileSystemLoader("src/beeui_module/web/templates"),
        autoescape=select_autoescape(),
    )
    html = env.get_template("components/layout/chat_workspace.html").render(block=block)
    row = html.split('data-history-id="owned"', 1)[1].split("</nav>", 1)[0]
    assert row.index("</a>") < row.index("<button")
    assert "<case>" not in row and 'data-bs-toggle="dropdown"' in row
    for bad in ("//foreign", "https://foreign", "/../escape"):
        source["history"][0]["actions"][0]["redirect"] = bad
        with pytest.raises(ValueError):
            render_chat_workspace(source, "col-12")
    source["history"][0]["actions"] *= 2
    with pytest.raises(ValueError):
        render_chat_workspace(source, "col-12")


def test_optional_conversation_presentation_context_links_and_dropdown():
    source = payload()
    source["message_style"] = "conversation"
    source["errors"] = {"invalid_target": "Safe localized explanation"}
    source["context"] = {
        "title": "Summary",
        "sections": [
            {
                "id": "case",
                "title": "Case",
                "inline": True,
                "items": [
                    {
                        "id": "child",
                        "label": "Results",
                        "value": "CANDIDATE",
                        "href": "/cases?id=child",
                        "tone": "yellow",
                    }
                ],
            }
        ],
    }
    source["messages"] = [
        {
            "id": "message",
            "sender": "operator",
            "name": "Hidden author",
            "status": "question",
            "text": "Safe text",
            "timestamp": "2026-11-16T12:00:00+00:00",
        }
    ]
    source["composer"]["fields"].append(
        {
            "name": "mode",
            "type": "select",
            "widget": "dropdown",
            "value": "quick",
            "options": [
                {"value": "quick", "label": "Quick"},
                {"value": "deep", "label": "Deep"},
            ],
        }
    )
    block = render_chat_workspace(source, "col-12")
    resolve_chat_links(block, "/embed")
    assert (
        block["context"]["sections"][0]["items"][0]["href"] == "/embed/cases?id=child"
    )
    env = Environment(
        loader=FileSystemLoader("src/beeui_module/web/templates"),
        autoescape=select_autoescape(),
    )
    html = env.get_template("components/layout/chat_workspace.html").render(block=block)
    assert "data-context-inline" in html
    assert 'class="status-dot bg-yellow"' in html
    assert (
        "data-chat-local-time" in html
        and 'datetime="2026-11-16T12:00:00+00:00"' in html
    )
    assert 'class="chat-bubble-author"' not in html
    assert 'role="menuitemradio"' in html and 'data-chat-select="mode"' in html
    assert '<select id="chat-mode"' not in html
    assert 'href="/embed/cases?id=child"' in html
    assert block["composer"]["action_id"] == "ask"
    assert "data-chat-secondary-submit" not in html
    assert "data-chat-focus-primary" not in html
    context_items = source["context"]["sections"][0]["items"]
    context_items.append(
        {
            "id": "focus",
            "label": "Next",
            "value": "Go to primary",
            "focus_primary": True,
        }
    )
    source["composer"]["primary"] = {
        "action_id": "prepare",
        "label": "Primary",
        "disabled": False,
    }
    template = env.get_template("components/layout/chat_workspace.html")
    with_primary = template.render(block=render_chat_workspace(source, "col-12"))
    assert "data-chat-primary" in with_primary
    assert "data-chat-focus-primary" in with_primary
    source["composer"]["primary"]["disabled"] = True
    assert "data-chat-focus-primary" not in template.render(
        block=render_chat_workspace(source, "col-12")
    )
    for invalid in (
        {"focus_primary": "true"},
        {"href": "/cases"},
        {"detail": "Details"},
    ):
        context_items[-1].update(invalid)
        with pytest.raises(ValueError, match="Invalid context composer focus"):
            render_chat_workspace(source, "col-12")
        context_items[-1].pop(next(iter(invalid)))
        context_items[-1]["focus_primary"] = True
    context_items.pop()
    for bad in ("https://foreign", "//foreign", "/../unsafe"):
        source["context"]["sections"][0]["items"][0]["href"] = bad
        with pytest.raises(ValueError):
            render_chat_workspace(source, "col-12")


@pytest.mark.parametrize(
    "key,value",
    [
        ("message_style", "javascript"),
        ("errors", {"invalid": "x" * 513}),
        ("errors", {"../escape": "unsafe"}),
        ("errors", {f"safe_error_{index}": "safe" for index in range(18)}),
    ],
)
def test_rejects_unbounded_optional_presentation(key, value):
    source = payload()
    source[key] = value
    with pytest.raises(ValueError):
        render_chat_workspace(source, "col-12")


def test_workspace_errors_accept_the_complete_bounded_beescan_catalog():
    source = payload()
    source["errors"] = {f"safe_error_{index}": "safe" for index in range(17)}

    assert len(render_chat_workspace(source, "col-12")["errors"]) == 17


def test_message_actions_details_and_navigation_render_safely():
    source = payload()
    source["message_pagination"] = {
        "label": "Message history",
        "load_label": "Load earlier messages",
        "status": "Page 3 of 4",
        "links": [{"label": "Earlier", "href": "/cases?message_page=1"}],
    }
    source["messages"] = [
        {
            "id": "milestone",
            "sender": "host",
            "text": "Observed result",
            "details": "<script>private()</script>",
            "details_label": "Details",
            "links": [{"label": "Source", "href": "/cases?message_page=0"}],
            "actions": [
                {
                    "action_id": "investigate",
                    "label": label,
                    "disabled": disabled,
                    "args": {"source": "observed"},
                    "fields": [],
                    "navigate": {"href": "/cases", "param": "id", "result_key": "id"},
                }
                for label, disabled in (
                    ("First", False),
                    ("Second", False),
                    ("Third", True),
                )
            ],
        }
    ]
    block = render_chat_workspace(source, "col-12")
    resolve_chat_links(block, "/embed")
    message = block["messages"][0]
    assert len(message["actions"]) == 3
    assert message["links"][0]["href"] == "/embed/cases?message_page=0"
    assert message["actions"][0]["navigate"]["href"] == "/embed/cases"
    env = Environment(
        loader=FileSystemLoader("src/beeui_module/web/templates"),
        autoescape=select_autoescape(),
    )
    html = env.get_template("components/layout/chat_workspace.html").render(block=block)
    assert html.count("data-chat-message-action") == 3
    assert "<script>private()</script>" not in html
    assert "&lt;script&gt;private()&lt;/script&gt;" in html
    assert 'href="/embed/cases?message_page=0"' in html
    assert "data-chat-history-pagination" in html
    assert "data-chat-history-load hidden" in html
    assert "Page 3 of 4" not in html
    assert "Earlier" not in html
    source["messages"][0]["actions"].append(source["messages"][0]["actions"][0])
    with pytest.raises(ValueError):
        render_chat_workspace(source, "col-12")


def test_history_navigation_supports_explicit_pages_and_scroll_loading():
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )
    template = Path(
        "src/beeui_module/web/templates/components/layout/chat_workspace.html"
    ).read_text(encoding="utf-8")

    assert 'button.setAttribute("data-chat-history-load", "");' in javascript
    assert (
        'nav.hidden = !earlier || workspace.dataset.chatHistoryLoadFailed !== "true";'
        in javascript
    )
    assert "loadHistory(true)" in javascript
    assert "loadHistory(false)" in javascript
    assert 'older === true || older === "restore"' in javascript
    assert "data-chat-pagination=" in template
    restore_call = javascript.index('loadAdjacentHistory("restore")')
    poll_start = javascript.index("async function poll(generation)")
    assert restore_call < poll_start
    assert "initialMessageCount <= 16" in javascript
    assert "data.message_count <= 16" not in javascript
    assert 'workspace.dataset.chatHistoryAutoRestored !== "true"' not in javascript
    assert 'allowAdjacentHistory !== "page"' in javascript
    assert (
        'currentUrl.searchParams.get("message_page") !== requestedMessagePage'
        in javascript
    )
    assert "pageTabRevision !== pageTabState.version" in javascript
    assert "if (!isCurrentPageContext(pageContext))" in javascript
    assert "schedulePoll(generation);" in javascript
    assert "return prepend ? merged.slice(0, 100) : merged.slice(-100);" in javascript


def test_terminal_controls_stop_canvas_waiting_animation():
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )

    assert 'else setCanvasWaiting("");' in javascript


@pytest.mark.parametrize(
    "href", ["//foreign", "https://foreign", "/../escape", "javascript:alert(1)"]
)
def test_message_navigation_refuses_unsafe_links(href):
    source = payload()
    source["messages"] = [
        {
            "id": "message",
            "sender": "host",
            "text": "History",
            "links": [{"label": "History", "href": href}],
        }
    ]
    with pytest.raises(ValueError):
        render_chat_workspace(source, "col-12")
