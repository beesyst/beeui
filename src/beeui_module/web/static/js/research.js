(function () {
  "use strict";

  function savedGraphPositions(section) {
    var key = "beeui-graph:" + document.body.dataset.beeuiRoutePrefix + ":" + section.dataset.graphWorkspace;
    var saved = new Map();
    try {
      var raw = localStorage.getItem(key);
      var positions = raw && raw.length <= 40000 && JSON.parse(raw);
      if (Array.isArray(positions) && positions.length <= 150) saved = new Map(positions);
    } catch (_) {}
    return saved;
  }

  function savedGraphViewport(section) {
    var key = "beeui-graph-viewport:v2:" + document.body.dataset.beeuiRoutePrefix + ":" + section.dataset.graphWorkspace;
    try {
      var raw = localStorage.getItem(key);
      var viewport = raw && raw.length <= 2048 && JSON.parse(raw);
      if (viewport && Number.isFinite(viewport.zoom) && viewport.zoom >= 0.1 && viewport.zoom <= 3 &&
          viewport.pan && Number.isFinite(viewport.pan.x) && Number.isFinite(viewport.pan.y) &&
          Math.abs(viewport.pan.x) <= 100000 && Math.abs(viewport.pan.y) <= 100000) return viewport;
    } catch (_) {}
    return null;
  }

  function setupCanvas(section, graph, rows) {
    var search = section.querySelector("[data-graph-search]");
    var kind = section.querySelector("[data-graph-kind]");
    var empty = section.querySelector("[data-graph-empty]");
    var saved = savedGraphPositions(section);
    graph.nodes().forEach(function (node) {
      var row = rows.get(node.id());
      var point = saved.get(row.dataset.nodePositionKey);
      if (Array.isArray(point) && point.length === 2 &&
          point.every(function (value) { return Number.isFinite(value) && Math.abs(value) <= 100000; })) {
        node.position({ x: point[0], y: point[1] });
      }
      var button = row.querySelector("[data-graph-select]");
      button.hidden = false;
      button.addEventListener("click", function () {
        graph.$("node:selected").unselect();
        node.select();
        graph.center(node);
      });
    });
    function persistPositions() {
      try {
        var positions = graph.nodes().map(function (node) {
          var point = node.position();
          return [rows.get(node.id()).dataset.nodePositionKey, [Math.round(point.x), Math.round(point.y)]];
        });
        saved = new Map(positions);
        localStorage.setItem("beeui-graph:" + document.body.dataset.beeuiRoutePrefix + ":" + section.dataset.graphWorkspace, JSON.stringify(positions));
      } catch (_) {}
    }
    graph.on("dragfree", "node", persistPositions);
    section.beeuiPersistGraphPositions = persistPositions;
    persistPositions();
    function filterNodes() {
      var query = search.value.trim().toLocaleLowerCase();
      graph.batch(function () {
        graph.nodes().forEach(function (node) {
          var row = rows.get(node.id());
          var visible = (!kind.value || node.data("kind") === kind.value) &&
            row.textContent.toLocaleLowerCase().includes(query);
          row.hidden = !visible;
          if (!visible) node.unselect();
          node.style("display", visible ? "element" : "none");
        });
        graph.edges().forEach(function (edge) {
          var visible = !rows.get(edge.source().id()).hidden && !rows.get(edge.target().id()).hidden;
          edge.style("display", visible ? "element" : "none");
        });
      });
      var visibleCount = graph.nodes(":visible").length;
      empty.textContent = graph.nodes().length
        ? empty.dataset.filterEmpty
        : empty.textContent;
      empty.hidden = visibleCount !== 0;
    }
    search.addEventListener("input", filterNodes);
    kind.addEventListener("change", filterNodes);
    section.querySelector("[data-graph-list]").open = false;
    return filterNodes;
  }

  function setupLogs(section) {
    var modal = section.querySelector("[data-chat-inspector]");
    var trigger;
    var inspection = modal && typeof window.beeuiCreateExecutionInspector === "function" &&
      window.beeuiCreateExecutionInspector(modal, function () { if (trigger) trigger.focus(); });
    section.querySelectorAll("[data-log-inspect]").forEach(function (button) {
      if (!inspection) return;
      button.hidden = false;
      button.addEventListener("click", function () {
        trigger = button;
        var title = button.closest("[data-log-entry]").querySelector(".text-break").textContent;
        inspection.open(button.dataset.inspectionId, title, button.dataset.logInspect, button);
      });
    });
    if (inspection) section.beeuiResearchCleanup = function () { inspection.cancel(); };
    if (!navigator.clipboard) return;
    section.querySelectorAll("[data-log-copy]").forEach(function (button) {
      var entry = button.closest("[data-log-entry]");
      var result = entry.querySelector("[role=status]");
      button.hidden = false;
      button.addEventListener("click", async function () {
        var message = entry.querySelector("[data-log-message]").textContent;
        try {
          await navigator.clipboard.writeText(message);
          result.textContent = button.dataset.copied;
        } catch (_) {
          result.textContent = button.dataset.copyFailed;
        }
      });
    });
  }

  function setupGraph(section, canvas) {
    var rows = new Map();
    var triggers = new Map();
    var modal = section.querySelector("[data-chat-inspector]");
    var trigger;
    var inspection = modal && typeof window.beeuiCreateExecutionInspector === "function" &&
      window.beeuiCreateExecutionInspector(modal, function () {
        if (trigger) trigger.focus();
      });

    function inspect(button) {
      trigger = button;
      var row = button.closest("[data-graph-node]");
      var title = row.querySelector("[data-node-label]").textContent;
      var context = button.dataset.inspectionContext || "";
      if (row.dataset.nodeEntityType === "finding") {
        context = (document.documentElement.lang === "ru" ? "Находка · статус " : "Finding · status ") +
          (row.dataset.nodeStatus || "unavailable") + (context ? ". " + context : "");
      }
      inspection.open(button.dataset.inspectionId, title, button.dataset.nodeInspect, button, context);
    }

    section.querySelectorAll("[data-graph-node]").forEach(function (row) {
      var id = row.dataset.graphNode;
      rows.set(id, row);
      var button = row.querySelector("[data-node-inspect]");
      if (button && inspection) {
        triggers.set(id, button);
        button.hidden = false;
        button.addEventListener("click", function () { inspect(button); });
      }
    });
    if (typeof window.cytoscape !== "function") {
      var unavailable = section.querySelector("[data-graph-runtime-status]");
      if (unavailable) {
        unavailable.hidden = false;
        unavailable.dataset.graphFailure = "cytoscape_unavailable";
        unavailable.textContent = document.documentElement.lang === "ru" ? "Граф недоступен: cytoscape_unavailable" : "Graph unavailable: cytoscape_unavailable";
      }
      return;
    }

    var controls = section.querySelector("[data-graph-controls]");
    var filters = section.querySelector("[data-graph-filters]");
    var graph, themeObserver, chatObserver, resizeObserver, applyFilters;
    var userViewport = false;
    var applyingViewport = false;
    var viewportInitialized = false;
    var workspace = section.closest("[data-canvas-workspace]");
    var chat = workspace && workspace.querySelector("[data-canvas-chat]");
    try {
      var data = JSON.parse(section.querySelector("[data-graph-data]").textContent);
      var nodes = data.nodes.map(function (id) {
        var row = rows.get(id);
        return { data: { id: id, label: row.querySelector("[data-node-label]").textContent, kind: row.dataset.nodeKind, entityType: row.dataset.nodeEntityType || "", status: row.dataset.nodeStatus || "" } };
      });
      var edges = data.edges.map(function (edge) { return { data: edge }; });
      canvas.hidden = false;
      graph = window.cytoscape({
        container: canvas, elements: nodes.concat(edges), minZoom: 0.1, maxZoom: 3,
        userZoomingEnabled: true, userPanningEnabled: true,
        boxSelectionEnabled: false, autoungrabify: !section.dataset.graphWorkspace, selectionType: "single",
        layout: { name: "preset", fit: false }
      });
      var secondaryToggle = section.querySelector("[data-graph-secondary-toggle]");
      function setSecondaryEdgesVisible() {
        var visible = secondaryToggle && secondaryToggle.checked;
        graph.edges().forEach(function (edge) {
          if (!edge.data("secondary")) return;
          if (visible) edge.show(); else edge.hide();
        });
      }
      if (secondaryToggle) secondaryToggle.addEventListener("change", setSecondaryEdgesVisible);
      setSecondaryEdgesVisible();

      function applyTheme() {
        var colors = getComputedStyle(canvas);
        graph.style()
          .selector("node").style({
            "label": "data(label)", "shape": "roundrectangle", "width": 110, "height": 60,
            "font-size": 11, "text-valign": "center", "text-halign": "center",
            "text-wrap": "ellipsis", "text-max-width": 100,
            "color": colors.getPropertyValue("--tblr-body-color").trim(),
            "background-color": colors.getPropertyValue("--tblr-bg-surface").trim(),
            "border-color": colors.getPropertyValue("--tblr-secondary").trim(), "border-width": 1.5
          })
          .selector("node[kind = 'execution']").style({ "border-color": "#4285d9", "border-width": 2.5 })
          .selector("node[kind = 'entity']").style({ "border-color": "#2fb344", "border-width": 2.5 })
          .selector("node[entityType = 'finding']").style({ "shape": "diamond", "width": 86, "height": 86 })
          .selector("node[status = 'candidate']").style({ "background-color": "#f59f00", "border-style": "dashed" })
          .selector("node[status = 'verified']").style({ "background-color": "#d63939", "border-color": "#a61e1e", "border-width": 3 })
          .selector("node[status = 'rejected']").style({ "background-color": "#9aa6b2", "border-color": "#667382" })
          .selector("edge[secondary]").style({ "line-style": "dashed", "line-color": "#7d8ba1", "target-arrow-color": "#7d8ba1", "width": 1.5 })
          .selector("node:selected").style({ "border-color": "#4285d9", "border-width": 4 })
          .selector("edge").style({
            "curve-style": "bezier", "target-arrow-shape": "triangle",
            "label": "data(label)", "font-size": 9, "text-rotation": "autorotate",
            "text-background-opacity": 0.85, "text-background-color": "#ffffff",
            "line-color": "#7d8ba1", "target-arrow-color": "#7d8ba1", "width": 1.5
          }).update();
      }

      applyTheme();
      if (rows.size) {
        graph.layout({ name: "breadthfirst", directed: true, fit: false, padding: 24, spacingFactor: 1.4 }).run();
      }
      if (section.dataset.graphWorkspace) applyFilters = setupCanvas(section, graph, rows);
      themeObserver = new MutationObserver(applyTheme);
      themeObserver.observe(document.documentElement, {
        attributes: true, attributeFilter: ["data-bs-theme"]
      });
      graph.on("select unselect", "node", function (event) {
        var row = rows.get(event.target.id());
        var selected = event.type === "select";
        row.classList.toggle("active", selected);
        var select = row.querySelector("[data-graph-select]");
        if (select) select.setAttribute("aria-pressed", String(selected));
      });
      graph.on("tap", "node", function (event) {
        var button = triggers.get(event.target.id());
        if (button) {
          var list = section.querySelector("[data-graph-list]");
          if (list) list.open = true;
          inspect(button);
        }
      });
      function fitUsableViewport(collection) {
        if (!collection || !collection.length || !graph.width() || !graph.height()) return false;
        var canvasRect = canvas.getBoundingClientRect();
        var padding = 24;
        var canvasWidth = graph.width(), canvasHeight = graph.height();
        var areas = [{ left: padding, top: padding, right: canvasWidth - padding, bottom: canvasHeight - padding }];
        if (chat && !chat.hidden && chat.getAttribute("aria-hidden") !== "true") {
          var chatRect = chat.getBoundingClientRect();
          var overlaps = chatRect.right > canvasRect.left && chatRect.left < canvasRect.right &&
            chatRect.bottom > canvasRect.top && chatRect.top < canvasRect.bottom;
          if (overlaps) {
            var chatLeft = chatRect.left - canvasRect.left;
            var chatRight = chatRect.right - canvasRect.left;
            var chatTop = chatRect.top - canvasRect.top;
            var chatBottom = chatRect.bottom - canvasRect.top;
            areas = [
              { left: padding, top: padding, right: Math.min(canvasWidth - padding, chatLeft - padding), bottom: canvasHeight - padding, side: true },
              { left: Math.max(padding, chatRight + padding), top: padding, right: canvasWidth - padding, bottom: canvasHeight - padding, side: true },
              { left: padding, top: padding, right: canvasWidth - padding, bottom: Math.min(canvasHeight - padding, chatTop - padding) },
              { left: padding, top: Math.max(padding, chatBottom + padding), right: canvasWidth - padding, bottom: canvasHeight - padding }
            ].filter(function (area) { return area.right > area.left && area.bottom > area.top; });
            if (!areas.length) {
              areas = [{ left: padding, top: padding, right: canvasWidth - padding, bottom: canvasHeight - padding }];
            }
          }
        }
        var modelBounds = collection.boundingBox({ includeLabels: false });
        var area = areas[0];
        var zoom = 0;
        areas.forEach(function (candidate) {
          var candidateZoom = Math.min(
            1,
            (candidate.right - candidate.left) / Math.max(1, modelBounds.w + padding * 2),
            (candidate.bottom - candidate.top) / Math.max(1, modelBounds.h + padding * 2)
          );
          if (candidateZoom > zoom + 0.000001) {
            area = candidate;
            zoom = candidateZoom;
          }
        });
        applyingViewport = true;
        graph.zoom({
          level: Math.max(0.1, zoom),
          renderedPosition: { x: graph.width() / 2, y: graph.height() / 2 }
        });
        var renderedBounds = collection.renderedBoundingBox({ includeLabels: false });
        graph.panBy({
          x: area.left + (area.right - area.left) / 2 - (renderedBounds.x1 + renderedBounds.x2) / 2,
          y: area.top + (area.bottom - area.top) / 2 - (renderedBounds.y1 + renderedBounds.y2) / 2
        });
        applyingViewport = false;
        return true;
      }
      function markUserViewport() {
        if (!applyingViewport) userViewport = true;
      }
      function setInitialViewport(collection) {
        if (!collection || !collection.length || !graph.width() || !graph.height()) return false;
        applyingViewport = true;
        graph.zoom({
          level: 1,
          renderedPosition: { x: graph.width() / 2, y: graph.height() / 2 }
        });
        graph.center(collection);
        applyingViewport = false;
        return true;
      }
      function persistViewport() {
        if (!section.dataset.graphWorkspace) return;
        try {
          localStorage.setItem(
            "beeui-graph-viewport:v2:" + document.body.dataset.beeuiRoutePrefix + ":" + section.dataset.graphWorkspace,
            JSON.stringify({ zoom: graph.zoom(), pan: graph.pan() })
          );
        } catch (_) {}
      }
      canvas.addEventListener("pointerdown", markUserViewport, { passive: true });
      canvas.addEventListener("wheel", markUserViewport, { passive: true });
      triggers.forEach(function (button, id) {
        button.addEventListener("click", function () { graph.getElementById(id).select(); });
      });
      controls.hidden = false;
      section.beeuiFocusNode = function (id) {
        var node = graph.getElementById(id);
        if (!node || !node.length) return false;
        graph.$("node:selected").unselect();
        node.select();
        markUserViewport();
        graph.center(node);
        return true;
      };
      if (filters && section.dataset.canvasView !== "true") filters.hidden = false;
      controls.querySelectorAll("[data-graph-zoom]").forEach(function (button) {
        button.addEventListener("click", function () {
          markUserViewport();
          graph.zoom({ level: graph.zoom() * Number(button.dataset.graphZoom),
            renderedPosition: { x: graph.width() / 2, y: graph.height() / 2 } });
        });
      });
      function resetViewport() {
        markUserViewport();
        setInitialViewport(graph.nodes());
        persistViewport();
      }
      function fitViewport() {
        markUserViewport();
        if (fitUsableViewport(graph.nodes())) persistViewport();
      }
      controls.querySelector("[data-graph-fit]").addEventListener("click", function () {
        fitViewport();
      });
      var reset = controls.querySelector("[data-graph-reset]");
      var output = controls.querySelector("[data-graph-zoom-output]");
      if (reset && output) {
        function updateGrid() {
          var zoom = graph.zoom();
          var pan = graph.pan();
          var label = Math.round(zoom * 100) + "%";
          canvas.style.setProperty("--beeui-graph-grid-step", (20 * zoom) + "px");
          canvas.style.setProperty("--beeui-graph-grid-dot", Math.max(0.5, zoom) + "px");
          canvas.style.setProperty("--beeui-graph-grid-x", pan.x + "px");
          canvas.style.setProperty("--beeui-graph-grid-y", pan.y + "px");
          if (output.textContent !== label) output.textContent = label;
        }
        reset.addEventListener("click", resetViewport);
        graph.on("viewport", updateGrid);
        updateGrid();
      }
      resizeObserver = typeof ResizeObserver === "function" && new ResizeObserver(function () {
        graph.resize();
      });
      if (resizeObserver) resizeObserver.observe(canvas);
      if (resizeObserver && chat) resizeObserver.observe(chat);
      if (chat) {
        chatObserver = new MutationObserver(function () {
          graph.resize();
        });
        chatObserver.observe(chat, { attributes: true, attributeFilter: ["data-mode", "hidden", "aria-hidden"] });
      }
      var savedViewport = section.dataset.graphWorkspace && savedGraphViewport(section);
      if (savedViewport) {
        graph.viewport(savedViewport);
        userViewport = true;
        viewportInitialized = true;
      } else if (rows.size) {
        setInitialViewport(graph.nodes());
        viewportInitialized = true;
      }
      graph.on("viewport", function () {
        if (!userViewport || applyingViewport || !section.dataset.graphWorkspace) return;
        persistViewport();
      });
      var graphFingerprint = "";
      function syncNavigation(projection) {
        var workspace = section.closest("[data-canvas-workspace]");
        var navigation = workspace && workspace.querySelector("[data-workspace-graph-navigation]");
        if (!navigation) return;
        var nodeList = navigation.querySelector("[data-workspace-graph-nodes]");
        var relationships = navigation.querySelector("details ul");
        if (!nodeList || !relationships) return;
        var fragment = document.createDocumentFragment();
        projection.nodes.forEach(function (item) {
          var button = document.createElement("button");
          button.type = "button"; button.className = "list-group-item list-group-item-action text-start";
          button.dataset.workspaceNodeSelect = item.id;
          button.textContent = item.kind + " · " + item.label;
          fragment.append(button);
        });
        nodeList.replaceChildren(fragment);
        var edges = document.createDocumentFragment();
        projection.edges.forEach(function (edge) {
          var row = document.createElement("li"); row.textContent = edge.source + " → " + edge.target + " · " + edge.label; edges.append(row);
        });
        relationships.replaceChildren(edges);
        var search = navigation.querySelector("[data-workspace-graph-search]");
        if (search) search.dispatchEvent(new Event("input"));
      }
      section.beeuiUpdateGraph = function (projection) {
        if (!projection || projection.canvas_key !== section.dataset.graphWorkspace ||
            !Array.isArray(projection.nodes) || projection.nodes.length > 150 ||
            !Array.isArray(projection.edges) || projection.edges.length > 300) throw new Error("Invalid graph projection");
        var fingerprint = JSON.stringify(projection);
        if (fingerprint === graphFingerprint) return;
        var previousNodeIds = new Set(graph.nodes().map(function (node) { return node.id(); }));
        var previousPositions = new Map(graph.nodes().map(function (node) { return [node.id(), node.position()]; }));
        var ids = new Set(), edges = new Set();
        var identity = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,159}$/;
        projection.nodes.forEach(function (node) {
          if (!node || typeof node.id !== "string" || !identity.test(node.id) || ids.has(node.id) ||
              !["group", "execution", "action", "observation", "finding", "evidence", "entity"].includes(node.kind) ||
              (node.kind === "entity" && (!['domain', 'host', 'service', 'resource', 'account', 'profile', 'finding'].includes(node.entity_type) || !Number.isInteger(node.evidence_count) || node.evidence_count < 1 || node.evidence_count > 128)) ||
              (node.kind !== "entity" && (node.entity_type != null || node.evidence_count != null)) ||
              typeof node.label !== "string" || node.label.length > 160 ||
              (node.status != null && (typeof node.status !== "string" || node.status.length > 80)) ||
              (node.provenance_note != null && (typeof node.provenance_note !== "string" || node.provenance_note.length > 180)) ||
              (node.outcome != null && (typeof node.outcome !== "string" || node.outcome.length > 80)) ||
              typeof node.position_key !== "string" || !/^[0-9a-f]{64}$/.test(node.position_key)) throw new Error("Invalid graph node");
          if (node.inspector_href) {
            var href = new URL(node.inspector_href, location.href);
            if (href.origin !== location.origin || typeof node.inspector_id !== "string" || !identity.test(node.inspector_id)) throw new Error("Invalid graph inspector");
          }
          ids.add(node.id);
        });
        projection.edges.forEach(function (edge) {
          if (!edge || typeof edge.id !== "string" || !identity.test(edge.id) || ids.has(edge.id) || edges.has(edge.id) ||
              !ids.has(edge.source) || !ids.has(edge.target) ||
              (edge.secondary != null && typeof edge.secondary !== "boolean") ||
              (edge.relation != null && !["service", "links_to", "authentication", "resource", "comment", "metadata", "form", "robots", "sitemap", "supports"].includes(edge.relation))) throw new Error("Invalid graph edge");
          edges.add(edge.id);
        });
        var list = section.querySelector("[data-graph-list] .list-group");
        if (!list) throw new Error("Graph list unavailable");
        var saved = savedGraphPositions(section);
        graph.batch(function () {
          graph.edges().forEach(function (edge) { if (!edges.has(edge.id())) edge.remove(); });
          graph.nodes().forEach(function (node) {
            if (!ids.has(node.id())) { node.remove(); rows.get(node.id()).remove(); rows.delete(node.id()); triggers.delete(node.id()); }
          });
          projection.nodes.forEach(function (item) {
            var row = rows.get(item.id), node = graph.getElementById(item.id);
            if (!row) {
              row = document.createElement("div"); row.className = "list-group-item";
              row.dataset.graphNode = item.id; row.dataset.nodePositionKey = item.position_key;
              var label = document.createElement("span"), button = document.createElement("button");
              label.dataset.nodeLabel = ""; label.className = "text-break";
              button.type = "button"; button.className = "btn btn-sm ms-2"; button.dataset.graphSelect = "";
              button.textContent = document.documentElement.lang === "ru" ? "Выбрать" : "Select";
              button.setAttribute("aria-pressed", "false");
              button.addEventListener("click", function () { graph.$("node:selected").unselect(); graph.getElementById(item.id).select(); graph.center(graph.getElementById(item.id)); });
              row.append(label, button); list.append(row); rows.set(item.id, row);
              node = graph.add({ group: "nodes", data: { id: item.id } });
            }
            row.dataset.nodeKind = item.kind;
            row.dataset.nodeEntityType = item.entity_type || "";
            row.dataset.nodeStatus = item.status || "";
            row.querySelector("[data-node-label]").textContent = item.label;
            var entityBadge = row.querySelector("[data-node-entity]");
            var evidenceBadge = row.querySelector("[data-node-evidence-count]");
            if (item.kind === "entity") {
              if (!entityBadge) { entityBadge = document.createElement("span"); entityBadge.className = "badge bg-secondary-lt text-wrap ms-2"; entityBadge.dataset.nodeEntity = ""; row.append(entityBadge); }
              if (!evidenceBadge) { evidenceBadge = document.createElement("span"); evidenceBadge.className = "badge bg-secondary-lt text-wrap ms-2"; evidenceBadge.dataset.nodeEvidenceCount = ""; row.append(evidenceBadge); }
              entityBadge.textContent = (document.documentElement.lang === "ru" ? "Сущность" : "Entity") + " · " + item.entity_type;
              evidenceBadge.textContent = (document.documentElement.lang === "ru" ? "Источники" : "Sources") + " · " + item.evidence_count + (item.evidence_count_truncated ? "+" : "");
            } else {
              if (entityBadge) entityBadge.remove();
              if (evidenceBadge) evidenceBadge.remove();
            }
            ["status", "outcome"].forEach(function (field) {
              var badge = row.querySelector("[data-node-" + field + "]");
              if (item[field]) {
                if (!badge) { badge = document.createElement("span"); badge.className = "badge bg-secondary-lt text-wrap ms-2"; badge.setAttribute("data-node-" + field, ""); row.append(badge); }
                var ru = document.documentElement.lang === "ru";
                badge.textContent = (field === "status" ? (ru ? "Статус" : "Status") : (ru ? "Результат проверки" : "Verification outcome")) + " · " + item[field];
              } else if (badge) badge.remove();
            });
            var provenanceNote = row.querySelector("[data-node-provenance]");
            if (item.provenance_note) {
              if (!provenanceNote) {
                provenanceNote = document.createElement("span");
                provenanceNote.className = "small text-secondary d-block mt-1";
                provenanceNote.dataset.nodeProvenance = "";
                row.append(provenanceNote);
              }
              provenanceNote.textContent = item.provenance_note;
            } else if (provenanceNote) provenanceNote.remove();
            var kindFilter = section.querySelector("[data-graph-kind]");
            if (kindFilter && !Array.from(kindFilter.options).some(function (option) { return option.value === item.kind; })) {
              var option = document.createElement("option"); option.value = item.kind;
              var names = document.documentElement.lang === "ru" ?
                { group: "Группа", execution: "Исполнение", action: "Действие", observation: "Наблюдение", finding: "Находка", evidence: "Доказательство", entity: "Сущность" } :
                { group: "Group", execution: "Execution", action: "Action", observation: "Observation", finding: "Finding", evidence: "Evidence", entity: "Entity" };
              option.textContent = names[item.kind]; kindFilter.append(option);
            }
            node.data({ label: item.label, kind: item.kind, entityType: item.entity_type || "", status: item.status || "" });
            var inspectButton = row.querySelector("[data-node-inspect]");
            if (item.inspector_href && inspection) {
              if (!inspectButton) {
                inspectButton = document.createElement("button"); inspectButton.type = "button";
                inspectButton.className = "btn btn-sm ms-2"; inspectButton.setAttribute("aria-haspopup", "dialog");
                inspectButton.textContent = document.documentElement.lang === "ru" ? "Инспектор" : "Inspector";
                inspectButton.addEventListener("click", function () { graph.getElementById(item.id).select(); inspect(this); });
                row.append(inspectButton);
              }
              inspectButton.dataset.nodeInspect = item.inspector_href; inspectButton.dataset.inspectionId = item.inspector_id;
              triggers.set(item.id, inspectButton);
            } else if (inspectButton) { inspectButton.remove(); triggers.delete(item.id); }
            if (inspectButton) inspectButton.dataset.inspectionContext = item.provenance_note || "";
          });
          projection.edges.forEach(function (edge) {
            var existing = graph.getElementById(edge.id);
            if (existing.length && (existing.data("source") !== edge.source || existing.data("target") !== edge.target)) { existing.remove(); existing = graph.collection(); }
            if (!existing.length) graph.add({ group: "edges", data: edge });
            else existing.data(edge);
          });
        });
        var hasNewNodes = projection.nodes.some(function (node) { return !previousNodeIds.has(node.id); });
        if (hasNewNodes) {
          graph.layout({ name: "breadthfirst", directed: true, fit: false, padding: 24, spacingFactor: 1.4 }).run();
          previousPositions.forEach(function (point, id) {
            var node = graph.getElementById(id);
            if (node.length) node.position(point);
          });
          saved.forEach(function (point, positionKey) {
            if (Array.isArray(point) && point.length === 2 && point.every(function (value) { return Number.isFinite(value) && Math.abs(value) <= 100000; })) {
              rows.forEach(function (row, id) {
                if (row.dataset.nodePositionKey === positionKey) graph.getElementById(id).position({ x: point[0], y: point[1] });
              });
            }
          });
          if (section.beeuiPersistGraphPositions) section.beeuiPersistGraphPositions();
        }
        if (applyFilters) applyFilters();
        setSecondaryEdgesVisible();
        syncNavigation(projection);
        graphFingerprint = fingerprint;
        section.beeuiGraphFingerprint = fingerprint;
        if (!viewportInitialized && graph.nodes().length) {
          setInitialViewport(graph.nodes());
          viewportInitialized = true;
        }
      };
      if (section.beeuiPendingGraph) {
        section.beeuiUpdateGraph(section.beeuiPendingGraph);
        delete section.beeuiPendingGraph;
      }
      var previousCleanup = section.beeuiResearchCleanup;
      section.beeuiResearchCleanup = function () {
        delete section.beeuiPendingGraph;
        delete section.beeuiUpdateGraph;
        delete section.beeuiGraphFingerprint;
        delete section.beeuiFocusNode;
        delete section.beeuiPersistGraphPositions;
        if (previousCleanup) previousCleanup();
        themeObserver.disconnect();
        if (resizeObserver) resizeObserver.disconnect();
        if (chatObserver) chatObserver.disconnect();
        canvas.removeEventListener("pointerdown", markUserViewport);
        canvas.removeEventListener("wheel", markUserViewport);
        if (inspection) inspection.cancel();
        graph.destroy();
      };
    } catch (error) {
      if (themeObserver) themeObserver.disconnect();
      if (graph) graph.destroy();
      canvas.hidden = true;
      controls.hidden = true;
      if (filters) filters.hidden = true;
      var status = section.querySelector("[data-graph-runtime-status]");
      if (status) {
        var reason = error && error.message === "Graph list unavailable" ? "missing_dom_container" :
          error && error.message === "Invalid graph projection" ? "invalid_projection" :
          "render_unavailable";
        status.hidden = false;
        status.dataset.graphFailure = reason;
        status.textContent = document.documentElement.lang === "ru" ? "Граф недоступен: " + reason : "Graph unavailable: " + reason;
      }
    }
  }

  window.beeuiInitResearch = function (scope) {
    scope.querySelectorAll("[data-beeui-research]").forEach(function (section) {
      if (section.dataset.researchInitialized) return;
      section.dataset.researchInitialized = "true";
      setupLogs(section);
      var canvas = section.querySelector("[data-graph-canvas]");
      if (canvas) setupGraph(section, canvas);
    });
  };
  window.beeuiDestroyResearch = function (scope) {
    scope.querySelectorAll("[data-beeui-research]").forEach(function (section) {
      if (section.beeuiResearchCleanup) section.beeuiResearchCleanup();
    });
  };
})();
