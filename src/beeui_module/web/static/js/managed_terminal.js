(function () {
  "use strict";
  var focusAfterRefresh = false;
  var refreshGeneration = 0;
  function init(terminal) {
    if (terminal.dataset.terminalInitialized) return;
    terminal.dataset.terminalInitialized = "true";
    var context = JSON.parse(terminal.dataset.terminalContext);
    var actions = JSON.parse(terminal.dataset.terminalActions);
    var selected = terminal.dataset.terminalSelected;
    var prefix = document.body.dataset.beeuiRoutePrefix || "";
    var error = terminal.querySelector("[data-terminal-error]");
    var modal = terminal.querySelector("[data-chat-inspector]");
    var display = terminal.querySelector("[data-terminal-display]");
    var form = terminal.querySelector("[data-terminal-form]");
    var trigger, output, resizeOutput, dataSubscription, resizeObserver;
    var inspector = modal && typeof window.beeuiCreateExecutionInspector === "function" &&
      window.beeuiCreateExecutionInspector(modal, function () { if (trigger) trigger.focus(); });
    var commands = Array.from(terminal.querySelectorAll("[data-terminal-history]"), function (entry) { return entry.dataset.terminalHistory; });
    var links = Array.from(terminal.querySelectorAll("[data-terminal-session-link]"));
    var selectionUrl = new URL(window.location.href);
    Array.from(selectionUrl.searchParams).forEach(function (pair) {
      if (links.some(function (link) { return link.dataset.terminalId === pair[1]; })) selectionUrl.searchParams.delete(pair[0]);
    });
    var selectionKey = "beeui-terminal:" + selectionUrl.pathname + "?" + selectionUrl.searchParams.toString();
    var position = commands.length, input = "", busy = false, actionBusy = false;
    function safe(value) { return String(value).replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/g, "\ufffd"); }
    function terminalUrl(value) {
      var url = new URL(value, window.location.href);
      if (terminal.closest("[data-canvas-workspace]")) url.searchParams.set("panel", "terminal");
      return url.href;
    }
    async function refresh(session) {
      var generation = ++refreshGeneration;
      var displayUrl = new URL(terminalUrl(window.location.href), window.location.href);
      displayUrl.searchParams.delete("terminal_session");
      if (session) displayUrl.searchParams.set("terminal_session", session);
      var url = new URL(displayUrl);
      url.searchParams.set("tab", "terminal");
      url.searchParams.delete("panel");
      var response = await fetch(url.href, { credentials: "same-origin", cache: "no-store", redirect: "error" });
      if (!response.ok) throw new Error("Terminal refresh unavailable");
      var source = new DOMParser().parseFromString(await response.text(), "text/html");
      var next = source.querySelector("[data-managed-terminal]");
      if (!next) throw new Error("Terminal refresh unavailable");
      var nextContext = JSON.parse(next.dataset.terminalContext || "null");
      var previousRevision = Number(context.revision);
      var nextRevision = Number(nextContext && nextContext.revision);

      if (!nextContext ||
          nextContext.case_id !== context.case_id ||
          !Number.isSafeInteger(nextRevision) ||
          !Number.isSafeInteger(previousRevision) ||
          nextRevision < previousRevision) {
        throw new Error("Stale Terminal refresh");
      }
      var workspace = terminal.closest("[data-canvas-workspace]");
      if (generation !== refreshGeneration || !terminal.isConnected ||
          workspace && workspace.dataset.workspaceCaseId !== context.case_id) {
        throw new Error("Stale Terminal refresh");
      }
      if (terminal.beeuiTerminalCleanup) terminal.beeuiTerminalCleanup();
      terminal.replaceWith(next);
      history.replaceState(history.state, "", displayUrl.href);
      if (window.beeuiInitManagedTerminal) window.beeuiInitManagedTerminal(next.parentElement);
      return next;
    }
    function redraw() { if (output) output.write("\r\x1b[2K/case $ " + safe(input)); }
    function requestFocusAfterRefresh() {
      focusAfterRefresh = Boolean(terminal.isConnected && terminal.contains(document.activeElement));
    }
    function restoreFocusAfterRefresh() {
      var panel = terminal.closest('[data-workspace-panel="terminal"]');
      var active = document.activeElement;
      var modalOpen = document.querySelector('.modal.show, .modal.showing, [role="dialog"][aria-modal="true"]:not([hidden])');
      if (focusAfterRefresh && panel && !panel.hidden && !modalOpen &&
          (active === document.body || active === document.documentElement)) output.focus();
      focusAfterRefresh = false;
    }
    function fail(reason) {
      var message = String(reason.message || "Action refused").slice(0, 300);
      error.textContent = message;
      error.hidden = false;
      if (output) { output.writeln(safe(message)); redraw(); }
    }
    async function synchronizeContext() {
      var workspace = terminal.closest("[data-canvas-workspace]");
      if (!terminal.isConnected || workspace && workspace.dataset.workspaceCaseId !== context.case_id) {
        throw new Error("Terminal Case changed. Reopen Terminal for the current Case.");
      }
      var url = new URL(prefix + "/api/beescan/status", window.location.href);
      url.searchParams.set("run_id", context.case_id);
      url.searchParams.set("lang", document.documentElement.lang === "ru" ? "ru" : "en");
      url.searchParams.set("canvas", "controls");
      var response = await fetch(url.href, { credentials: "same-origin", cache: "no-store", redirect: "error" });
      var envelope = await response.json();
      var args = envelope && envelope.ok === true && envelope.data && envelope.data.presentation &&
        envelope.data.presentation.canvas_composer && envelope.data.presentation.canvas_composer.args;
      if (!response.ok || !args || args.case_id !== context.case_id ||
          typeof args.revision !== "string" || !/^\d{1,6}$/.test(args.revision) ||
          typeof args.nonce !== "string" || !args.nonce) {
        throw new Error("Could not refresh Terminal Case authorization. Reopen Terminal and try again.");
      }
      context = { case_id: args.case_id, revision: args.revision, nonce: args.nonce };
      terminal.dataset.terminalContext = JSON.stringify(context);
      return context;
    }
    async function invoke(action, extra) {
      if (actionBusy) throw new Error("Terminal action in progress");
      actionBusy = true;
      error.hidden = true;
      var freshContext = await synchronizeContext();
      var csrf = await fetch(prefix + "/auth/csrf", { credentials: "same-origin" });
      if (!csrf.ok) throw new Error("Authorization unavailable");
      var token = await csrf.json();
      var response = await fetch(prefix + "/api/actions/execute", {
        method: "POST", credentials: "same-origin", redirect: "error",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": (token.data || {}).csrf_token || "" },
        body: JSON.stringify({ action_id: action, payload: Object.assign({}, freshContext, extra) })
      });
      var result = await response.json();
      if (!response.ok || result.ok === false || result.status === "error") throw new Error((result.error || {}).message || "Action refused");
      return result.data || {};
    }
    async function refreshGraph(current) {
      var currentContext = JSON.parse(current.dataset.terminalContext || "null");
      var workspace = current.closest("[data-canvas-workspace]");
      var graph = workspace && workspace.querySelector("[data-graph-workspace]");
      if (!graph || !currentContext) return;
      var url = new URL(prefix + "/api/beescan/status", window.location.href);
      url.searchParams.set("run_id", currentContext.case_id);
      url.searchParams.set("lang", document.documentElement.lang === "ru" ? "ru" : "en");
      url.searchParams.set("canvas", "graph");
      var response = await fetch(url.href, { credentials: "same-origin", cache: "no-store", redirect: "error" });
      var envelope = await response.json();
      var projection = envelope && envelope.ok === true && envelope.data && envelope.data.presentation && envelope.data.presentation.canvas_graph;
      if (current.isConnected && workspace.dataset.workspaceCaseId === currentContext.case_id && typeof graph.beeuiUpdateGraph === "function" && projection) graph.beeuiUpdateGraph(projection);
    }
    async function submit(command) {
      if (busy || !selected || !command.trim()) return;
      busy = true;
      if (output) {
        requestFocusAfterRefresh();
        output.writeln("");
        output.options.disableStdin = true;
      }
      try {
        await invoke(actions.execute, { tab_id: selected, command: command });
        var current = await refresh(selected);
      } catch (reason) {
        busy = false;
        if (output) {
          output.options.disableStdin = false;
          restoreFocusAfterRefresh();
        }
        fail(reason);
      } finally { actionBusy = false; }
    }
    terminal.querySelectorAll("[data-terminal-inspect]").forEach(function (button) {
      button.addEventListener("click", function () {
        if (!inspector) return;
        trigger = button;
        inspector.open(button.dataset.inspectionId, "Terminal", button.dataset.terminalInspect, button);
      });
    });
    links.forEach(function (link) {
      link.addEventListener("click", function (event) {
        if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        requestFocusAfterRefresh();
        try { sessionStorage.setItem(selectionKey, link.dataset.terminalId); } catch (_) {}
        refresh(link.dataset.terminalId).catch(function (reason) { focusAfterRefresh = false; fail(reason); });
      });
    });
    async function create(button) {
      var caseId = context.case_id;
      requestFocusAfterRefresh();
      button.disabled = true;
      try {
        var result = await invoke(actions.create, {});
        try { sessionStorage.removeItem(closedKey); } catch (_) {}
        try { sessionStorage.setItem(selectionKey, result.tab_id); } catch (_) {}
        var visible = document.querySelector("[data-managed-terminal]");
        var visibleContext = visible && JSON.parse(visible.dataset.terminalContext || "null");
        if (terminal.isConnected && visible === terminal && visibleContext && visibleContext.case_id === caseId) {
          await refresh(result.tab_id);
        }
      } catch (reason) {
        focusAfterRefresh = false;
        button.disabled = false;
        if (terminal.isConnected) fail(reason);
      }
      finally { actionBusy = false; }
    }
    var createButton = terminal.querySelector("[data-terminal-create]");
    createButton.addEventListener("click", function () { create(createButton); });
    var panel = terminal.closest('[data-workspace-panel="terminal"]');
    var closedKey = selectionKey + ":closed";
    function ensureInitialSession() {
      if (selected || links.length || panel && panel.hidden || createButton.disabled) return;
      try {
        if (sessionStorage.getItem(closedKey) !== "closed") create(createButton);
      } catch (_) { create(createButton); }
    }
    ensureInitialSession();
    terminal.beeuiEnsureTerminal = ensureInitialSession;
    terminal.querySelectorAll("[data-terminal-close]").forEach(function (close) {
      close.addEventListener("click", async function () {
        close.disabled = true;
        try {
          var closing = close.dataset.terminalClose;
          await invoke(actions.close, { tab_id: closing });
          var next = "";
          if (closing === selected) {
            var index = links.findIndex(function (link) { return link.dataset.terminalId === closing; });
            var neighbor = links[index + 1] || links[index - 1];
            if (neighbor) {
              next = neighbor.dataset.terminalId;
              try { sessionStorage.setItem(selectionKey, neighbor.dataset.terminalId); } catch (_) {}
            } else {
              try { sessionStorage.removeItem(selectionKey); } catch (_) {}
              try { sessionStorage.setItem(closedKey, "closed"); } catch (_) {}
            }
          }
          await refresh(next);
        } catch (reason) { close.disabled = false; fail(reason); }
        finally { actionBusy = false; }
      });
    });
    if (form) form.addEventListener("submit", function (event) { event.preventDefault(); submit(form.elements.command.value); });
    if (display && typeof window.Terminal === "function") {
      display.hidden = false;
      output = new window.Terminal({ disableStdin: !form, convertEol: true, scrollback: 1000, rows: 12, cursorBlink: false, cursorInactiveStyle: "none" });
      output.open(display);
      var historyList = terminal.querySelector("[data-terminal-history-list]");
      if (historyList) historyList.hidden = true;
      resizeOutput = function () {
        if (display.hidden || !display.clientWidth) return;
        var style = getComputedStyle(display);
        var canvas = document.createElement("canvas");
        var context = canvas.getContext("2d");
        var fontSize = Number(output.options.fontSize) || 15;
        context.font = fontSize + "px " + (output.options.fontFamily || style.fontFamily);
        var glyphWidth = context.measureText("W").width;
        var available = display.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
        if (glyphWidth > 0 && available > 0) output.resize(Math.max(10, Math.floor(available / glyphWidth)), 12);
      };
      if (typeof ResizeObserver === "function") {
        resizeObserver = new ResizeObserver(resizeOutput);
        resizeObserver.observe(display);
      }
      window.addEventListener("resize", resizeOutput);
      var render = function () {
        if (!terminal.isConnected || !display.isConnected) return;
        resizeOutput();
        terminal.querySelectorAll("[data-terminal-history]").forEach(function (entry) {
          output.writeln(safe("/case $ " + entry.dataset.terminalHistory));
          entry.querySelectorAll("pre").forEach(function (pre) {
            output.write(safe(pre.textContent));
            if (!pre.textContent.endsWith("\n")) output.writeln("");
            pre.hidden = true;
          });
        });
        if (form) {
          form.classList.add("visually-hidden");
          output.write("/case $ ");
          dataSubscription = output.onData(function (data) {
            if (busy) return;
            if (data === "\r" || data === "\n") { submit(input); return; }
            if (data === "\x7f" || data === "\b") { input = Array.from(input).slice(0, -1).join(""); redraw(); return; }
            if (data === "\x1b[A") { if (position > 0) input = commands[--position]; redraw(); return; }
            if (data === "\x1b[B") { if (position < commands.length) input = commands[++position] || ""; redraw(); return; }
            if (data.indexOf("\x1b") !== -1) return;
            input = (input + data.replace(/[\x00-\x1f\x7f-\x9f]/g, "")).slice(0, 1024);
            redraw();
          });
          restoreFocusAfterRefresh();
        }
        terminal.dataset.terminalReady = "true";
      };
      var fonts = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
      fonts.catch(function () {}).then(function () { window.requestAnimationFrame(render); });
    }
    terminal.beeuiTerminalCleanup = function () {
      if (inspector) inspector.cancel();
      if (resizeOutput) window.removeEventListener("resize", resizeOutput);
      if (resizeObserver) resizeObserver.disconnect();
      if (dataSubscription) dataSubscription.dispose();
      if (output) output.dispose();
      delete terminal.beeuiEnsureTerminal;
    };
  }
  window.beeuiInitManagedTerminal = function (scope) { scope.querySelectorAll("[data-managed-terminal]").forEach(init); };
  window.beeuiEnsureManagedTerminal = function (panel) {
    var terminal = panel && panel.querySelector("[data-managed-terminal]");
    if (terminal && terminal.beeuiEnsureTerminal) terminal.beeuiEnsureTerminal();
  };
  window.beeuiDestroyManagedTerminal = function (scope) {
    scope.querySelectorAll("[data-managed-terminal]").forEach(function (terminal) {
      if (terminal.beeuiTerminalCleanup) terminal.beeuiTerminalCleanup();
    });
  };
})();
