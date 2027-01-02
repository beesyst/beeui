(function () {
  "use strict";

  function savedGraphPositions(section) {
    var key = "beeui-graph-user-positions:v1:" + document.body.dataset.beeuiRoutePrefix + ":" + section.dataset.graphWorkspace;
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

  function setupCanvas(section, graph, rows, beforeFilter, afterFilter) {
    var scope = section.closest("[data-canvas-workspace]") || section;
    var search = scope.querySelector("[data-graph-search]");
    var categoryFilters = Array.from(scope.querySelectorAll("[data-graph-category]"));
    var severityFilters = Array.from(scope.querySelectorAll("[data-graph-severity]"));
    var empty = section.querySelector("[data-graph-empty]");
    var saved = savedGraphPositions(section);
    graph.nodes().forEach(function (node) {
      var row = rows.get(node.id());
      var point = saved.get(row.dataset.nodePositionKey);
      if (Array.isArray(point) && point.length === 2 &&
          point.every(function (value) { return Number.isFinite(value) && Math.abs(value) <= 100000; })) {
        node.position({ x: point[0], y: point[1] });
        node.data("userPosition", true);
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
        var positions = graph.nodes().filter(function (node) { return !node.data("presentation") && node.data("userPosition") === true; }).map(function (node) {
          var point = node.position();
          return [rows.get(node.id()).dataset.nodePositionKey, [Math.round(point.x), Math.round(point.y)]];
        });
        saved = new Map(positions);
        localStorage.setItem("beeui-graph:" + document.body.dataset.beeuiRoutePrefix + ":" + section.dataset.graphWorkspace, JSON.stringify(positions));
      } catch (_) {}
    }
    graph.on("dragfree", "node", function (event) {
      event.target.data("userPosition", true);
      persistPositions();
    });
    section.beeuiPersistGraphPositions = persistPositions;
    persistPositions();
    function filterNodes() {
      var query = search.value.trim().toLocaleLowerCase();
      var selectedCategories = categoryFilters.filter(function (input) { return input.checked; })
        .map(function (input) { return input.dataset.graphCategory; });
      var selectedSeverities = severityFilters.filter(function (input) { return input.checked; })
        .map(function (input) { return input.dataset.graphSeverity; });
      function categoryFor(type) {
        if (type === "domain" || type === "host") return "domains";
        if (type === "account" || type === "profile") return "profiles";
        if (type === "service" || type === "resource") return "web_resources";
        return "";
      }
      if (beforeFilter) beforeFilter();
      graph.batch(function () {
        graph.nodes().forEach(function (node) {
          if (node.data("presentation")) return;
          var row = rows.get(node.id());
          var category = categoryFor(node.data("entityType"));
          var typeMatches = !category || selectedCategories.includes(category);
          var severityMatches = node.data("entityType") !== "finding" ||
            !node.data("severity") || selectedSeverities.includes(node.data("severity"));
          var visible = typeMatches && severityMatches &&
            row.textContent.toLocaleLowerCase().includes(query);
          row.hidden = !visible;
          if (!visible) node.unselect();
          node.style("display", visible ? "element" : "none");
        });
        graph.edges().forEach(function (edge) {
          if (edge.data("presentation")) return;
          var visible = !rows.get(edge.source().id()).hidden && !rows.get(edge.target().id()).hidden;
          edge.style("display", visible ? "element" : "none");
        });
      });
      scope.querySelectorAll("[data-workspace-node-select]").forEach(function (button) {
        var entity = button.dataset.nodeEntityType || "";
        var severity = button.dataset.nodeSeverity || "";
        var category = categoryFor(entity);
        var typeMatches = !category || selectedCategories.includes(category);
        var severityMatches = entity !== "finding" || !severity || selectedSeverities.includes(severity);
        button.hidden = !typeMatches || !severityMatches ||
          !button.textContent.toLocaleLowerCase().includes(query);
      });
      var visibleCount = graph.nodes(":visible").length;
      empty.textContent = graph.nodes().length
        ? empty.dataset.filterEmpty
        : empty.textContent;
      empty.hidden = visibleCount !== 0;
      if (afterFilter) afterFilter();
    }
    search.addEventListener("input", filterNodes);
    categoryFilters.forEach(function (input) { input.addEventListener("change", filterNodes); });
    severityFilters.forEach(function (input) { input.addEventListener("change", filterNodes); });
    section.beeuiGraphFilterCleanup = function () {
      search.removeEventListener("input", filterNodes);
      categoryFilters.forEach(function (input) { input.removeEventListener("change", filterNodes); });
      severityFilters.forEach(function (input) { input.removeEventListener("change", filterNodes); });
    };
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
      var href = button.dataset.nodeInspect || "";
      var inlineData = href ? null : nodeDetails(row.dataset.graphNode);
      inspection.open(button.dataset.inspectionId, title, href, button, context, inlineData);
    }

    function nodeDetails(id) {
      var node = currentProjection && currentProjection.nodes.find(function (item) { return item.id === id; });
      if (!node) return { id: id, sections: {} };
      var ru = document.documentElement.lang.toLowerCase().indexOf("ru") === 0;
      var unavailable = ru ? "Недоступно" : "Unavailable";
      var typeLabel = ru ? "Тип" : "Type";
      var fields = [
        { label: ru ? "Идентификатор" : "Identifier", value: node.id },
        { label: typeLabel, value: node.kind + (node.entity_type ? " · " + node.entity_type : "") },
        { label: ru ? "Статус" : "Status", value: node.status || unavailable },
        { label: ru ? "Результат проверки" : "Verification outcome", value: node.outcome || unavailable },
        { label: ru ? "Критичность" : "Severity", value: node.severity || unavailable },
        { label: ru ? "Состояние ресурса" : "Resource state", value: node.resource_state || unavailable },
        { label: ru ? "Источники" : "Evidence sources", value: Number.isInteger(node.evidence_count) ? String(node.evidence_count) : unavailable },
        { label: ru ? "Происхождение" : "Provenance", value: node.provenance_note || unavailable }
      ];
      var connections = currentProjection.edges.filter(function (edge) {
        return (edge.source === id || edge.target === id) && Number.isInteger(edge.evidence_count) && edge.evidence_count > 0;
      }).map(function (edge) {
        var otherId = edge.source === id ? edge.target : edge.source;
        var other = currentProjection.nodes.find(function (item) { return item.id === otherId; });
        return {
          label: edge.label || (ru ? "Связь" : "Relationship"),
          value: (other ? other.label : unavailable) + " · " + edge.evidence_count + (ru ? " подтверждённых источника" : " confirmed sources")
        };
      });
      if (!connections.length) connections.push({ label: ru ? "Подтверждённые связи" : "Confirmed relationships", value: unavailable });
      return { id: id, sections: { overview: fields, connections: connections } };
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
    var filters = (section.closest("[data-canvas-workspace]") || section).querySelector("[data-graph-filters]");
    var graph, themeObserver, chatObserver, resizeObserver, applyFilters;
    var expandedGroups = new Set();
    var currentProjection = null;
    var presentationHidden = new Set();
    var presentationHiddenEdges = new Set();
    var presentationElementIds = new Set();
    var userViewport = false;
    var applyingViewport = false;
    var viewportInitialized = false;
    var workspace = section.closest("[data-canvas-workspace]");
    var chat = workspace && workspace.querySelector("[data-canvas-chat]");
    try {
      var data = JSON.parse(section.querySelector("[data-graph-data]").textContent);
      currentProjection = data;
      var nodes = data.nodes.map(function (item) {
        var id = typeof item === "string" ? item : item.id;
        var row = rows.get(id);
        return { data: {
          id: id,
          label: row.querySelector("[data-node-label]").textContent,
          kind: row.dataset.nodeKind,
          entityType: row.dataset.nodeEntityType || "",
          severity: row.dataset.nodeSeverity || "",
          status: row.dataset.nodeStatus || "",
          resourceState: row.dataset.nodeResourceState || "",
          presentationGroupKey: row.dataset.nodePresentationGroup || "",
          presentationLabel: row.dataset.nodePresentationLabel || ""
        } };
      });
      var edges = data.edges.map(function (edge) { return { data: edge }; });
      canvas.hidden = false;
      graph = window.cytoscape({
        container: canvas, elements: nodes.concat(edges), minZoom: 0.1, maxZoom: 3,
        userZoomingEnabled: true, userPanningEnabled: true,
        boxSelectionEnabled: false, autoungrabify: !section.dataset.graphWorkspace, selectionType: "single",
        layout: { name: "preset", fit: false }
      });
      graph.edges().forEach(function (edge) {
        if (edge.data("secondary") && !presentationHiddenEdges.has(edge.id())) edge.show();
      });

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
          .selector("node[kind = 'execution'][status = 'error']").style({ "border-color": "#d63939", "border-width": 3 })
          .selector("node[kind = 'execution'][status = 'refused']").style({ "border-color": "#d63939", "border-width": 3 })
          .selector("node[kind = 'execution'][status = 'cancelled']").style({ "border-color": "#d63939", "border-width": 3 })
          .selector("node[kind = 'execution'][status = 'timeout']").style({ "border-color": "#d63939", "border-width": 3 })
          .selector("node[kind = 'execution'][status = 'partial']").style({ "border-color": "#f59f00", "border-width": 3 })
          .selector("node[kind = 'execution'][status = 'inconclusive']").style({ "border-color": "#f59f00", "border-width": 3 })
          .selector("node[kind = 'entity']").style({ "border-color": "#2fb344", "border-width": 2.5 })
          .selector("node[entityType = 'finding']").style({ "shape": "diamond", "width": 86, "height": 86 })
          .selector("node[status = 'candidate']").style({ "background-color": "#f59f00", "border-style": "dashed" })
          .selector("node[status = 'verified']").style({ "background-color": "#d63939", "border-color": "#a61e1e", "border-width": 3 })
          .selector("node[status = 'rejected']").style({ "background-color": "#9aa6b2", "border-color": "#667382" })
          .selector("node[resourceState = 'discovered-only']").style({ "border-style": "dashed" })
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
      function clearPresentation() {
        presentationElementIds.forEach(function (id) {
          var element = graph.getElementById(id);
          if (element.length) element.remove();
        });
        presentationElementIds.clear();
        presentationHidden.forEach(function (id) {
          var node = graph.getElementById(id), row = rows.get(id);
          if (node.length) node.show();
          if (row) row.hidden = false;
        });
        presentationHidden.clear();
        presentationHiddenEdges.forEach(function (id) {
          var edge = graph.getElementById(id);
          if (edge.length) edge.show();
        });
        presentationHiddenEdges.clear();
        section.querySelectorAll("[data-graph-presentation-group]").forEach(function (row) { row.remove(); });
      }
      function applyPresentation(projection) {
        if (!section.dataset.graphWorkspace || !projection) return;
        clearPresentation();
        var search = (workspace || section).querySelector("[data-graph-search]");
        if (search && search.value.trim()) return;
        var groups = new Map();
        projection.nodes.forEach(function (item) {
          var row = rows.get(item.id);
          if (!row || row.hidden || item.kind !== "entity" || item.entity_type !== "resource" ||
              item.resource_state !== "discovered-only" || !item.presentation_group_key) return;
          if (!groups.has(item.presentation_group_key)) groups.set(item.presentation_group_key, []);
          groups.get(item.presentation_group_key).push(item);
        });
        var memberToGroup = new Map();
        var collapsed = [];
        groups.forEach(function (members, key) {
          if (members.length < 2 || expandedGroups.has(key)) return;
          var groupId = "presentation-group:" + key;
          var label = (document.documentElement.lang === "ru" ? "Ресурсы " : "Resources ") +
            members[0].presentation_group_label + " (" + members.length + ")";
          collapsed.push({ id: groupId, key: key, label: label, members: members });
          members.forEach(function (item) { memberToGroup.set(item.id, groupId); });
        });
        collapsed.forEach(function (group) {
          var points = group.members.map(function (item) { return graph.getElementById(item.id).position(); });
          var position = points.reduce(function (sum, point) {
            return { x: sum.x + point.x / points.length, y: sum.y + point.y / points.length };
          }, { x: 0, y: 0 });
          graph.add({ group: "nodes", data: {
            id: group.id, label: group.label, kind: "entity", entityType: "resource",
            resourceState: "discovered-only", presentationGroup: true,
            presentationGroupKey: group.key, presentation: true
          }, position: position });
          presentationElementIds.add(group.id);
          group.members.forEach(function (item) {
            graph.getElementById(item.id).hide();
            rows.get(item.id).hidden = true;
            presentationHidden.add(item.id);
          });
        });
        groups.forEach(function (members, key) {
          if (members.length < 2) return;
          var groupLabelText = (document.documentElement.lang === "ru" ? "Ресурсы " : "Resources ") +
            members[0].presentation_group_label + " (" + members.length + ")";
          if (expandedGroups.has(key)) {
            var memberPoints = members.map(function (item) { return graph.getElementById(item.id).position(); });
            var groupPosition = memberPoints.reduce(function (sum, point) {
              return { x: sum.x + point.x / memberPoints.length, y: sum.y + point.y / memberPoints.length };
            }, { x: 0, y: 0 });
            groupPosition.x += 120;
            var groupId = "presentation-group:" + key;
            graph.add({ group: "nodes", data: {
              id: groupId, label: groupLabelText, kind: "entity", entityType: "resource",
              resourceState: "discovered-only", presentationGroup: true,
              presentationGroupKey: key, presentation: true
            }, position: groupPosition });
            presentationElementIds.add(groupId);
          }
          var groupRow = document.createElement("div");
          groupRow.className = "list-group-item d-flex align-items-center gap-2";
          groupRow.dataset.graphPresentationGroup = key;
          var groupLabel = document.createElement("span");
          groupLabel.className = "text-break flex-grow-1";
          groupLabel.textContent = groupLabelText;
          var toggle = document.createElement("button");
          toggle.type = "button"; toggle.className = "btn btn-sm";
          var isExpanded = expandedGroups.has(key);
          toggle.textContent = document.documentElement.lang === "ru" ?
            (isExpanded ? "Свернуть" : "Раскрыть") : (isExpanded ? "Collapse" : "Expand");
          toggle.setAttribute("aria-label", (document.documentElement.lang === "ru" ?
            (isExpanded ? "Свернуть группу " : "Раскрыть группу ") :
            (isExpanded ? "Collapse group " : "Expand group ")) + groupLabelText);
          toggle.addEventListener("click", function () {
            if (expandedGroups.has(key)) expandedGroups.delete(key);
            else expandedGroups.add(key);
            applyPresentation(currentProjection);
          });
          groupRow.append(groupLabel, toggle);
          rows.get(members[0].id).before(groupRow);
        });
        var aggregate = new Map();
        projection.edges.forEach(function (edge) {
          var source = memberToGroup.get(edge.source) || edge.source;
          var target = memberToGroup.get(edge.target) || edge.target;
          var affected = source !== edge.source || target !== edge.target;
          if (!affected) return;
          var original = graph.getElementById(edge.id);
          if (original.length) {
            original.hide();
            presentationHiddenEdges.add(edge.id);
          }
          if (source === target) return;
          var key = [source, target, edge.relation || "", edge.label, edge.secondary === true].join("\u0000");
          if (!aggregate.has(key)) aggregate.set(key, { source: source, target: target, relation: edge.relation || "", label: edge.label, secondary: edge.secondary === true, count: 0 });
          aggregate.get(key).count += 1;
        });
        Array.from(aggregate.values()).forEach(function (edge, index) {
          var suffix = String(index).padStart(3, "0");
          graph.add({ group: "edges", data: {
            id: "presentation-edge:" + suffix, source: edge.source, target: edge.target,
            relation: edge.relation, label: edge.label + " · " + edge.count,
            secondary: edge.secondary, presentation: true
          } });
          presentationElementIds.add("presentation-edge:" + suffix);
        });
      }
      if (section.dataset.graphWorkspace) {
        applyFilters = setupCanvas(section, graph, rows, clearPresentation, function () { applyPresentation(currentProjection); });
        graph.on("tap", "node", function (event) {
          var item = event.target;
          if (!item.data("presentation")) return;
          var key = item.data("presentationGroupKey");
          if (expandedGroups.has(key)) expandedGroups.delete(key);
          else expandedGroups.add(key);
          applyPresentation(currentProjection);
        });
        applyPresentation(currentProjection);
      }
      themeObserver = new MutationObserver(applyTheme);
      themeObserver.observe(document.documentElement, {
        attributes: true, attributeFilter: ["data-bs-theme"]
      });
      graph.on("select unselect", "node", function (event) {
        var row = rows.get(event.target.id());
        if (!row) return;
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
      if (filters) filters.hidden = false;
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
      function topologyKey(projection) {
        return JSON.stringify({
          nodes: projection.nodes.map(function (item) { return item.id; }).sort(),
          edges: projection.edges.map(function (item) {
            return [item.id, item.source, item.target];
          }).sort(function (left, right) {
            return left[0].localeCompare(right[0]);
          })
        });
      }
      var graphTopologyFingerprint = topologyKey(currentProjection);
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
          button.dataset.nodeKind = item.kind;
          button.dataset.nodeEntityType = item.entity_type || "";
          button.dataset.nodeSeverity = item.severity || "";
          button.textContent = (item.entity_type || item.kind) + " · " + item.label;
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
        var runtimeStatus = section.querySelector("[data-graph-runtime-status]");
        if (fingerprint === graphFingerprint) {
          if (runtimeStatus) {
            runtimeStatus.hidden = true;
            delete runtimeStatus.dataset.graphFailure;
            runtimeStatus.textContent = "";
          }
          return;
        }
        clearPresentation();
        var nextTopologyFingerprint = topologyKey(projection);
        var topologyChanged = nextTopologyFingerprint !== graphTopologyFingerprint;
        var ids = new Set(), edges = new Set();
        var graphScope = section.closest("[data-canvas-workspace]") || section;
        var identity = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,159}$/;
        projection.nodes.forEach(function (node) {
          if (!node || typeof node.id !== "string" || !identity.test(node.id) || ids.has(node.id) ||
              !["group", "execution", "action", "observation", "finding", "evidence", "entity"].includes(node.kind) ||
              (node.kind === "entity" && (!['domain', 'host', 'service', 'resource', 'account', 'profile', 'finding'].includes(node.entity_type) || !Number.isInteger(node.evidence_count) || node.evidence_count < 1 || node.evidence_count > 128)) ||
              (node.entity_type === "finding" && node.severity != null && !["high", "medium", "low"].includes(node.severity)) ||
              (node.entity_type !== "finding" && node.severity != null) ||
              (node.kind !== "entity" && (node.entity_type != null || node.evidence_count != null)) ||
              typeof node.label !== "string" || node.label.length > 160 ||
              (node.status != null && (typeof node.status !== "string" || node.status.length > 80)) ||
              (node.provenance_note != null && (typeof node.provenance_note !== "string" || node.provenance_note.length > 180)) ||
              (node.outcome != null && (typeof node.outcome !== "string" || node.outcome.length > 80)) ||
              typeof node.position_key !== "string" || !/^[0-9a-f]{64}$/.test(node.position_key)) throw new Error("Invalid graph node");
          if (node.resource_state != null &&
              (node.kind !== "entity" || node.entity_type !== "resource" ||
               !["discovered-only", "HTTP-observed", "owner-confirmed"].includes(node.resource_state))) throw new Error("Invalid graph resource state");
          if (node.presentation_group_key != null &&
              (node.kind !== "entity" || node.entity_type !== "resource" ||
               typeof node.presentation_group_key !== "string" || !/^[0-9a-f]{64}$/.test(node.presentation_group_key) ||
               typeof node.presentation_group_label !== "string" || node.presentation_group_label.length > 120)) throw new Error("Invalid graph presentation group");
          if (node.presentation_group_label != null && node.presentation_group_key == null) throw new Error("Invalid graph presentation group");
          if (node.inspector_href) {
            var href = new URL(node.inspector_href, location.href);
            if (href.origin !== location.origin || typeof node.inspector_id !== "string" || !identity.test(node.inspector_id)) throw new Error("Invalid graph inspector");
          }
          ids.add(node.id);
        });
        var categoryCounts = {
          domains: projection.nodes.filter(function (item) { return item.kind === "entity" && ["domain", "host"].includes(item.entity_type); }).length,
          profiles: projection.nodes.filter(function (item) { return item.kind === "entity" && ["account", "profile"].includes(item.entity_type); }).length,
          web_resources: projection.nodes.filter(function (item) { return item.kind === "entity" && ["service", "resource"].includes(item.entity_type); }).length
        };
        graphScope.querySelectorAll("[data-graph-category]").forEach(function (input) {
          var count = categoryCounts[input.dataset.graphCategory] || 0;
          var wasDisabled = input.disabled;
          var countNode = graphScope.querySelector('[data-graph-category-count="' + input.dataset.graphCategory + '"]');
          if (countNode) countNode.textContent = String(count);
          input.disabled = count === 0;
          if (input.disabled) input.checked = false;
          else if (wasDisabled) input.checked = true;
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
            row.dataset.nodeSeverity = item.severity || "";
            row.dataset.nodeStatus = item.status || "";
            row.dataset.nodeResourceState = item.resource_state || "";
            row.dataset.nodePresentationGroup = item.presentation_group_key || "";
            row.dataset.nodePresentationLabel = item.presentation_group_label || "";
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
            var resourceStateBadge = row.querySelector("[data-node-resource-state-badge]");
            if (item.resource_state) {
              if (!resourceStateBadge) {
                resourceStateBadge = document.createElement("span");
                resourceStateBadge.className = "badge bg-secondary-lt text-wrap ms-2";
                resourceStateBadge.dataset.nodeResourceStateBadge = "";
                row.append(resourceStateBadge);
              }
              var stateLabels = document.documentElement.lang === "ru" ?
                { "discovered-only": "Найдена", "HTTP-observed": "HTTP наблюдался", "owner-confirmed": "Владелец подтверждён" } :
                { "discovered-only": "Discovered-only", "HTTP-observed": "HTTP-observed", "owner-confirmed": "Owner-confirmed" };
              resourceStateBadge.textContent = stateLabels[item.resource_state];
            } else if (resourceStateBadge) resourceStateBadge.remove();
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
            node.data({
              label: item.label, kind: item.kind, entityType: item.entity_type || "",
              severity: item.severity || "",
              status: item.status || "", resourceState: item.resource_state || "",
              presentationGroupKey: item.presentation_group_key || "",
              presentationLabel: item.presentation_group_label || ""
            });
            var inspectButton = row.querySelector("[data-node-inspect]");
            if (inspection) {
              if (!inspectButton) {
                inspectButton = document.createElement("button"); inspectButton.type = "button";
                inspectButton.className = "btn btn-sm ms-2"; inspectButton.setAttribute("aria-haspopup", "dialog");
                inspectButton.textContent = document.documentElement.lang === "ru" ? "Инспектор" : "Inspector";
                inspectButton.addEventListener("click", function () { graph.getElementById(item.id).select(); inspect(this); });
                row.append(inspectButton);
              }
              if (item.inspector_href) inspectButton.dataset.nodeInspect = item.inspector_href;
              else delete inspectButton.dataset.nodeInspect;
              inspectButton.dataset.inspectionId = item.inspector_id || item.id;
              inspectButton.hidden = false;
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
        if (topologyChanged) {
          graph.layout({ name: "breadthfirst", directed: true, fit: false, padding: 24, spacingFactor: 1.4 }).run();
          saved.forEach(function (point, positionKey) {
            if (Array.isArray(point) && point.length === 2 && point.every(function (value) { return Number.isFinite(value) && Math.abs(value) <= 100000; })) {
              rows.forEach(function (row, id) {
                if (row.dataset.nodePositionKey === positionKey) {
                  var node = graph.getElementById(id);
                  node.position({ x: point[0], y: point[1] });
                  node.data("userPosition", true);
                }
              });
            }
          });
          if (section.beeuiPersistGraphPositions) section.beeuiPersistGraphPositions();
          graphTopologyFingerprint = nextTopologyFingerprint;
        }
        currentProjection = projection;
        if (applyFilters) applyFilters();
        if (!applyFilters) applyPresentation(currentProjection);
        syncNavigation(projection);
        graphFingerprint = fingerprint;
        section.beeuiGraphFingerprint = fingerprint;
        if (runtimeStatus) {
          runtimeStatus.hidden = true;
          delete runtimeStatus.dataset.graphFailure;
          runtimeStatus.textContent = "";
        }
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
        if (section.beeuiGraphFilterCleanup) section.beeuiGraphFilterCleanup();
        delete section.beeuiGraphFilterCleanup;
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
