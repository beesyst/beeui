(function () {
  "use strict";
  const root = document.documentElement;

  (function initSidebar() {
    if (!root) return;
    root.setAttribute("data-beeui", "ready");

    const sidebar = document.getElementById("beeui-sidebar-menu");
    if (!sidebar) return;

    const syncSidebarState = function () {
      const isOpen = sidebar.classList.contains("show");
      root.setAttribute("data-beeui-sidebar", isOpen ? "open" : "closed");
    };

    syncSidebarState();
    sidebar.addEventListener("transitionend", syncSidebarState);
    sidebar.addEventListener("click", syncSidebarState);

    const shell = sidebar.closest(".beeui-sidebar");
    const fold = shell.querySelector("[data-sidebar-fold]");
    const brand = shell.querySelector(".navbar-brand a");
    const preference = "beeui-sidebar:" + document.body.dataset.beeuiRoutePrefix;
    const isFolded = () => shell.classList.contains("beeui-sidebar-collapsed");
    const isPreview = () => shell.classList.contains("beeui-sidebar-preview");
    const preview = (active) => shell.classList.toggle("beeui-sidebar-preview", active && isFolded());
    function setFolded(folded) {
      preview(false);
      shell.classList.toggle("beeui-sidebar-collapsed", folded);
      fold.setAttribute("aria-expanded", String(!folded));
      fold.setAttribute("aria-label", folded ? fold.dataset.labelExpand : fold.dataset.labelFold);
    }
    const tooltips = [];
    function hideTooltips() {
      tooltips.forEach((tooltip) => tooltip.hide());
    }
    try {
      const saved = localStorage.getItem(preference);
      if (saved === "folded" || saved === "expanded") setFolded(saved === "folded");
    } catch (_) {}
    fold.addEventListener("click", function () {
      setFolded(!isFolded());
      hideTooltips();
      try {
        localStorage.setItem(preference, isFolded() ? "folded" : "expanded");
      } catch (_) {}
    });
    brand.addEventListener("pointerenter", function (event) {
      if (event.pointerType !== "mouse") return;
      hideTooltips();
      preview(true);
    });
    shell.addEventListener("pointerleave", () => preview(false));
    shell.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        preview(false);
        hideTooltips();
      }
    });
    if (window.tabler && window.tabler.Tooltip) {
      shell.querySelectorAll("[data-sidebar-tooltip]").forEach(function (link) {
        const tooltip = new window.tabler.Tooltip(link, {
          title: link.dataset.sidebarTooltip, placement: "right", trigger: "manual",
          container: document.body, html: false
        });
        tooltips.push(tooltip);
        function show() {
          if (isFolded() && !isPreview() && fold.getClientRects().length) tooltip.show();
        }
        link.addEventListener("pointerenter", show);
        link.addEventListener("focus", show);
        link.addEventListener("pointerleave", () => tooltip.hide());
        link.addEventListener("blur", () => tooltip.hide());
      });
    }
  })();

  function getSystemTheme() {
    return typeof window.matchMedia === "function" && window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  }

  function getStoredTheme() {
    try {
      var mode = localStorage.getItem("beeui-theme");
      if (mode === "system" || mode === "light" || mode === "dark") return mode;
      if (mode) localStorage.removeItem("beeui-theme");
    } catch (_) {
    }
    return null;
  }

  function setStoredTheme(mode) {
    try {
      if (mode === "system" || mode === "light" || mode === "dark") {
        localStorage.setItem("beeui-theme", mode);
      }
    } catch (_) { }
  }

  function getConfiguredTheme() {
    var mode = root.getAttribute("data-beeui-theme-config");
    return mode === "light" || mode === "dark" || mode === "system" ? mode : "system";
  }

  function getSelectedTheme() {
    return getStoredTheme() || getConfiguredTheme();
  }

  function getEffectiveTheme() {
    var selected = getSelectedTheme();
    return selected === "system" ? getSystemTheme() : selected;
  }

  function setTheme(mode) {
    var effective = mode === "system" ? getSystemTheme() : mode;
    root.setAttribute("data-bs-theme", effective);
    highlightActiveButton(mode || "system");
  }

  function highlightActiveButton(mode) {
    var container = document.getElementById("beeui-theme-buttons");
    if (!container) return;
    var buttons = container.querySelectorAll("[data-theme-mode]");
    buttons.forEach(function (btn) {
      var btnMode = btn.getAttribute("data-theme-mode");
      if (btn.hasAttribute("data-workspace-theme")) {
        btn.classList.toggle("active", btnMode === mode);
        btn.setAttribute("aria-pressed", String(btnMode === mode));
        return;
      }
      if (btnMode === mode) {
        btn.classList.add("is-active");
      } else {
        btn.classList.remove("is-active");
      }
    });
  }

  function initTheme() {
    setTheme(getSelectedTheme());

    var media = typeof window.matchMedia === "function" ? window.matchMedia("(prefers-color-scheme: dark)") : null;
    if (media && typeof media.addEventListener === "function") media.addEventListener("change", function () {
        if (getSelectedTheme() === "system") {
          setTheme("system");
        }
      });
  }

  var chartInstances = [];

  window.beeuiRegisterChart = function (chart) {
    if (chart && typeof chart.updateOptions === 'function') {
      chartInstances.push(chart);
    }
  };

  function updateChartThemes() {
    var effective = getEffectiveTheme();
    var mode = effective === 'dark' ? 'dark' : 'light';
    chartInstances.forEach(function (chart) {
      try {
        chart.updateOptions({
          theme: { mode: mode },
        });
      } catch (_) {}
    });
  }

  var _origSetTheme = setTheme;
  setTheme = function (mode) {
    _origSetTheme(mode);
    try { updateChartThemes(); } catch (_) { }
  };

  try { initTheme(); } catch (e) { console.error('beeui initTheme error:', e); }

  window.beeuiSetTheme = function (mode) {
    if (mode === "system" || mode === "light" || mode === "dark") {
      setStoredTheme(mode);
      setTheme(mode);
    }
  };

  document.querySelectorAll("[data-workspace-theme]").forEach(function (button) {
    button.addEventListener("click", function () { window.beeuiSetTheme(button.dataset.themeMode); });
  });

  function actionApiPath(name) {
    var body = document.body;
    var prefix = body ? body.getAttribute("data-beeui-route-prefix") || "" : "";
    return prefix + "/api/actions/" + name;
  }

  function csrfPath() {
    var body = document.body;
    var prefix = body ? body.getAttribute("data-beeui-route-prefix") || "" : "";
    return prefix + "/auth/csrf";
  }

  document.querySelectorAll("[data-account-form]").forEach(function (form) {
    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      if (form.dataset.submitting) return;
      form.dataset.submitting = "true";
      try {
        var response = await fetch(csrfPath(), { credentials: "same-origin", redirect: "error" });
        if (!response.ok) throw new Error("Session unavailable");
        var result = await response.json();
        var token = result.data && result.data.csrf_token;
        if (!token) throw new Error("Session unavailable");
        var field = document.createElement("input");
        field.type = "hidden";
        field.name = "csrf_token";
        field.value = token;
        form.appendChild(field);
        HTMLFormElement.prototype.submit.call(form);
      } catch (_) {
        delete form.dataset.submitting;
        var alert = form.querySelector("[role=alert]");
        if (!alert) {
          alert = document.createElement("p");
          alert.setAttribute("role", "alert");
          alert.className = "text-danger mt-2";
          form.appendChild(alert);
        }
        alert.textContent = root.lang === "ru"
          ? "Сессия недоступна. Обновите страницу." : "Session unavailable. Reload the page.";
      }
    });
  });

  async function requestBoundedAction(name, body, locale, onPost) {
    var csrfResponse = await fetch(csrfPath(), { credentials: "same-origin" });
    if (!csrfResponse.ok) throw new Error("CSRF request failed");
    var csrf = await csrfResponse.json();
    var headers = { "Content-Type": "application/json", "X-CSRF-Token": (csrf.data || {}).csrf_token || "" };
    var path = actionApiPath(name);
    if (locale) path += "?lang=" + encodeURIComponent(locale);
    var postStarted = performance.now();
    var pendingResponse = fetch(path, { method: "POST", credentials: "same-origin", headers: headers, body: JSON.stringify(body) });
    if (onPost) onPost();
    var response = await pendingResponse;
    if (performance.measure) performance.measure("beeui.action.post", { start: postStarted, end: performance.now() });
    var data = await response.json().catch(function () { return {}; });
    if (!response.ok) {
      var failure = new Error((data.error || {}).message || "Action request failed");
      failure.code = (data.error || {}).code;
      failure.status = response.status;
      throw failure;
    }
    return data;
  }

  function boundedActionMessage(error, fallback) {
    var message = error && typeof error.message === "string" ? error.message : fallback;
    return message.slice(0, 512);
  }

  function actionLabels() {
    return document.documentElement.lang.toLowerCase().indexOf("ru") === 0 ? {
      save: "Сохранить",
      cancel: "Отмена",
      refresh: "Действие выполнено, но таблицу не удалось обновить.",
      failed: "Не удалось выполнить действие."
    } : {
      save: "Save",
      cancel: "Cancel",
      refresh: "The action completed, but the table could not be refreshed.",
      failed: "The action could not be completed."
    };
  }

  function showTableActionError(source, text) {
    var container = source && source.closest(".beeui-live-table[data-beeui-table-id]");
    var target = container || (source && source.closest("td, form, .modal-content"));
    if (!target) return;
    var existing = target.querySelector("[data-beeui-action-error]");
    if (existing) existing.remove();
    var message = document.createElement("div");
    message.className = "alert alert-danger mt-2 mb-0 py-2";
    message.setAttribute("role", "alert");
    message.setAttribute("data-beeui-action-error", "");
    message.textContent = text.slice(0, 512);
    target.appendChild(message);
  }

  function refreshDirectActionTable(source, onSuccess) {
    var labels = actionLabels();
    var table = source && source.closest(".beeui-live-table[data-beeui-table-id]");
    if (!table) {
      showTableActionError(source, labels.refresh);
      return;
    }
    replaceLiveTable(table, new URL(window.location.href), true, function () {
      showTableActionError(table, labels.refresh);
    }, onSuccess);
  }

  function runRenderedFollowUp(table, action, response) {
    var data = response && response.data;
    var matchValue = data && data[action.follow_up_match_arg];
    if (typeof matchValue !== "string") return;
    var buttons = table.querySelectorAll("[data-beeui-bounded-action]");
    for (var index = 0; index < buttons.length; index += 1) {
      try {
        var targetButton = buttons[index];
        var target = JSON.parse(targetButton.getAttribute("data-action") || "{}");
        if (
          target.action_id !== action.follow_up_action_id
          || target.flow !== "direct_execute"
          || target.inline_edit
          || target.inline_edit_mode
          || (target.fields || []).length
          || target.confirmation
          || !target.args
          || target.args[action.follow_up_match_arg] !== matchValue
        ) continue;
        var restore = setDirectActionPending(targetButton);
        requestBoundedAction("execute", { action_id: target.action_id, payload: target.args }).then(function () {
          refreshDirectActionTable(table);
        }).catch(function (error) {
          restore();
          showTableActionError(targetButton, boundedActionMessage(error, actionLabels().failed));
        });
        return;
      } catch (_error) {
      }
    }
  }

  function showBoundedActionModal(action, source, onSuccess) {
    var isDirect = action.flow === "direct_execute";
    var isRussian = document.documentElement.lang.toLowerCase().indexOf("ru") === 0;
    var labels = isRussian ? {
      action: "Действие",
      close: "Закрыть",
      cancel: "Отмена",
      preview: "Предпросмотр",
      confirmation: "Подтвердить выполнение",
      execute: "Выполнить",
      previewed: "Предпросмотр готов. Подтвердите выполнение.",
      changed: "Данные изменены. Выполните предпросмотр снова.",
      saved: "Данные изменены."
    } : {
      action: "Action",
      close: "Close",
      cancel: "Cancel",
      preview: "Preview",
      confirmation: "Confirm execution",
      execute: "Execute",
      previewed: "Preview is ready. Confirm execution.",
      changed: "Input changed. Preview again before execution.",
      saved: "Data changed."
    };
    var root = document.createElement("div");
    root._beeuiActionSource = source || null;
    root.className = "modal modal-blur fade";
    root.tabIndex = -1;
    root.setAttribute("role", "dialog");
    root.innerHTML = '<div class="modal-dialog modal-dialog-centered" role="document"><div class="modal-content"><div class="modal-header"><h5 class="modal-title"></h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div><form><div class="modal-body"><div class="text-secondary beeui-action-message"></div><label class="form-check beeui-action-confirmation d-none"><input class="form-check-input" type="checkbox"><span class="form-check-label"></span></label></div><div class="modal-footer"><button type="button" class="btn btn-link link-secondary" data-bs-dismiss="modal"></button><button type="submit" class="btn btn-secondary"></button><button type="button" class="btn btn-primary d-none" disabled></button></div></form></div></div>';
    root.querySelector(".modal-title").textContent = action.modal_title || action.label || labels.action;
    root.querySelector(".btn-close").setAttribute("aria-label", labels.close);
    var form = root.querySelector("form");
    var body = root.querySelector(".modal-body");
    var message = root.querySelector(".beeui-action-message");
    var preview = form.querySelector('[type="submit"]');
    var execute = form.querySelector('.modal-footer .btn-primary');
    var confirmation = root.querySelector(".beeui-action-confirmation");
    var confirmationInput = confirmation.querySelector("input");
    var confirmationLabel = confirmation.querySelector("span");
    var description = action.description || "";
    var actionToken = action.action_id + "-" + String(Date.now()) + "-" + String(Math.random()).slice(2);
    var cancelButton = root.querySelector(".modal-footer [data-bs-dismiss=\"modal\"]");
    root.querySelector(".modal-footer [data-bs-dismiss=\"modal\"]").textContent = labels.cancel;
    preview.textContent = isDirect ? action.confirm_label || labels.execute : labels.preview;
    execute.textContent = labels.execute;
    if (isDirect) {
      cancelButton.className = "btn";
      preview.className = "btn btn-primary";
    }
    var fields = action.fields || [];
    if (description && fields.length) {
      var help = document.createElement("div");
      help.className = "form-text text-secondary mb-3";
      help.textContent = description;
      body.insertBefore(help, message);
    }
    fields.forEach(function (field) {
      if (field.type === "radio") {
        var fieldset = document.createElement("fieldset");
        fieldset.className = "mb-3";
        var legend = document.createElement("legend");
        legend.className = "form-label";
        legend.textContent = field.label || field.name;
        if (field.required) legend.classList.add("required");
        fieldset.appendChild(legend);
        (field.options || []).forEach(function (option, index) {
          var choice = document.createElement("div");
          choice.className = "form-check form-check-inline";
          var input = document.createElement("input");
          var inputId = "beeui-action-" + actionToken + "-" + field.name + "-" + String(index);
          input.className = "form-check-input";
          input.type = "radio";
          input.id = inputId;
          input.name = field.name;
          input.value = option.value;
          input.required = field.required;
          input.checked = String(field.value) === String(option.value);
          var label = document.createElement("label");
          label.className = "form-check-label";
          label.htmlFor = inputId;
          label.textContent = option.label;
          choice.appendChild(input);
          choice.appendChild(label);
          fieldset.appendChild(choice);
        });
        fieldset._beeuiVisibleWhen = field.visible_when || null;
        body.insertBefore(fieldset, message);
        return;
      }
      var group = document.createElement("div");
      group.className = "mb-3";
      var label = document.createElement("label");
      label.className = "form-label";
      label.textContent = field.label || field.name;
      var input = field.type === "select" ? document.createElement("select") : document.createElement("input");
      var inputId = "beeui-action-" + actionToken + "-" + field.name;
      input.className = "form-control";
      input.id = inputId;
      input.name = field.name;
      if (field.type === "select") {
        (field.options || []).forEach(function (option) { var choice = document.createElement("option"); choice.value = option.value; choice.textContent = option.label; input.appendChild(choice); });
      } else {
        input.type = field.type;
      }
      if (field.type === "password") input.autocomplete = "new-password";
      if (field.max_length) input.maxLength = field.max_length;
      if (field.min !== null && field.min !== undefined) input.min = field.min;
      if (field.max !== null && field.max !== undefined) input.max = field.max;
      input.required = field.required;
      if (field.type === "checkbox") input.checked = field.value === true;
      else if (field.type !== "password") input.value = field.value || "";
      label.htmlFor = inputId;
      if (field.required) label.classList.add("required");
      group.appendChild(label);
      group.appendChild(input);
      group._beeuiVisibleWhen = field.visible_when || null;
      body.insertBefore(group, message);
    });
    function syncFieldVisibility() {
      Array.prototype.forEach.call(body.querySelectorAll(".mb-3"), function (group) {
        var condition = group._beeuiVisibleWhen;
        if (!condition) return;
        var name = Object.keys(condition)[0];
        var control = form.elements[name];
        group.hidden = !control || String(control.value) !== String(condition[name]);
      });
    }
    fields.forEach(function (field) {
      if (!field.visible_when) return;
      var name = Object.keys(field.visible_when)[0];
      Array.prototype.forEach.call(
        form.querySelectorAll('[name="' + name + '"]'),
        function (control) { control.addEventListener("change", syncFieldVisibility); }
      );
    });
    syncFieldVisibility();
    if (!fields.length) message.textContent = (isDirect && action.confirmation) || description;
    var previewPayload = null;
    function currentPayload() {
      var payload = Object.assign({}, action.args || {});
      fields.forEach(function (field) {
        if (field.type === "checkbox") {
          payload[field.name] = form.elements[field.name].checked;
        } else if (field.type === "radio") {
          var selected = form.querySelector('[name="' + field.name + '"]:checked');
          payload[field.name] = selected ? selected.value : "";
        } else {
          payload[field.name] = form.elements[field.name].value;
        }
      });
      return payload;
    }
    function invalidatePreview() {
      if (previewPayload === null) return;
      previewPayload = null;
      confirmationInput.checked = false;
      confirmation.classList.add("d-none");
      execute.classList.add("d-none");
      execute.disabled = true;
      message.textContent = labels.changed;
    }
    fields.forEach(function (field) {
      Array.prototype.forEach.call(
        form.querySelectorAll('[name="' + field.name + '"]'),
        function (control) {
          control.addEventListener("input", invalidatePreview);
          control.addEventListener("change", invalidatePreview);
        }
      );
    });
    confirmationInput.addEventListener("change", function () {
      execute.disabled = !confirmationInput.checked || previewPayload === null;
    });
    var modal = window.bootstrap && window.bootstrap.Modal ? new window.bootstrap.Modal(root) : null;
    var backdrop = null;
    var closed = false;
    function closeModal() {
      if (closed) return;
      closed = true;
      document.removeEventListener("keydown", closeOnEscape);
      if (modal) {
        modal.hide();
        return;
      }
      root.remove();
      if (backdrop) backdrop.remove();
      document.body.classList.remove("modal-open");
    }
    function closeOnEscape(event) {
      if (event.key === "Escape") closeModal();
    }
    root.addEventListener("hidden.bs.modal", function () {
      root.remove();
      if (onSuccess && source && source.isConnected) source.focus();
    });
    root.querySelectorAll('[data-bs-dismiss="modal"]').forEach(function (dismiss) {
      dismiss.addEventListener("click", closeModal);
    });
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (preview.disabled) return;
      if (!form.reportValidity()) return;
      var payload = currentPayload();
      preview.disabled = true;
      if (isDirect) {
        requestBoundedAction("execute", { action_id: action.action_id, payload: payload }, onSuccess ? document.documentElement.lang : undefined).then(function (response) {
          if (onSuccess) {
            return Promise.resolve(onSuccess(response)).then(closeModal);
          }
          closeModal();
          refreshDirectActionTable(root._beeuiActionSource, function (table) {
            if (action.follow_up_action_id) runRenderedFollowUp(table, action, response);
          });
        }).catch(function (error) {
          message.textContent = boundedActionMessage(error, actionLabels().failed);
        }).finally(function () {
          preview.disabled = false;
        });
        return;
      }
      requestBoundedAction("preview", { action_id: action.action_id, payload: payload }).then(function (data) {
        previewPayload = JSON.stringify(payload);
        confirmationLabel.textContent = action.confirmation || labels.confirmation;
        confirmation.classList.remove("d-none");
        execute.classList.remove("d-none");
        message.textContent = labels.previewed;
      }).catch(function (error) {
        message.textContent = error.message;
      }).finally(function () {
        preview.disabled = false;
      });
    });
    execute.addEventListener("click", function () {
      var payload = currentPayload();
      if (!confirmationInput.checked || previewPayload !== JSON.stringify(payload)) return;
      execute.disabled = true;
      requestBoundedAction("execute", { action_id: action.action_id, payload: payload }).then(function () {
        closeModal();
        refreshDirectActionTable(root._beeuiActionSource);
      }).catch(function (error) {
        message.textContent = error.message;
        execute.disabled = false;
      });
    });
    document.body.appendChild(root);
    if (modal) {
      modal.show();
      return;
    }
    backdrop = document.createElement("div");
    backdrop.className = "modal-backdrop fade show";
    backdrop.addEventListener("click", closeModal);
    document.body.appendChild(backdrop);
    document.body.classList.add("modal-open");
    root.style.display = "block";
    root.setAttribute("aria-modal", "true");
    root.classList.add("show");
    root.focus();
    document.addEventListener("keydown", closeOnEscape);
  }

  function appendActionIcon(button, icon) {
    var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    svg.setAttribute("class", "icon");
    svg.setAttribute("width", "24");
    svg.setAttribute("height", "24");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    var paths = icon === "device-floppy" ? ["M6 3h11l3 3v15H4V3Z", "M8 3v6h8V3", "M8 21v-7h8v7"] : ["m6 6 12 12", "m18 6-12 12"];
    paths.forEach(function (d) {
      var path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", d);
      svg.appendChild(path);
    });
    button.appendChild(svg);
  }

  function iconButton(label, icon) {
    var button = document.createElement("button");
    button.type = "button";
    button.className = "btn btn-action";
    button.setAttribute("aria-label", label);
    button.title = label;
    appendActionIcon(button, icon);
    return button;
  }

  function setDirectActionPending(button) {
    var original = button.innerHTML;
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
    button.classList.add("beeui-action-pending");
    if (button.querySelector("i")) {
      var spinner = document.createElement("span");
      spinner.className = "spinner-border spinner-border-sm text-secondary";
      spinner.setAttribute("aria-hidden", "true");
      button.replaceChildren(spinner);
    }
    return function () {
      button.innerHTML = original;
      button.disabled = false;
      button.removeAttribute("aria-busy");
      button.classList.remove("beeui-action-pending");
    };
  }

  function beginInlineEdit(button, action) {
    var row = button.closest("tr");
    if (!row || row.getAttribute("data-beeui-editing") === "true") return;
    var cells = {};
    (action.fields || []).forEach(function (field) {
      var cell = row.querySelector('[data-beeui-column-key="' + (field.column_key || field.name) + '"]');
      if (!cell) return;
      var input = document.createElement("input");
      input.className = "form-control form-control-sm";
      input.name = field.name;
      input.type = field.type;
      if (field.type === "password") input.autocomplete = "new-password";
      input.maxLength = field.max_length;
      input.required = field.required;
      if (field.type !== "password") input.value = field.value || "";
      cells[field.name] = { cell: cell, html: cell.cloneNode(true), input: input };
      cell.replaceChildren(input);
    });
    if (!Object.keys(cells).length) return;
    row.setAttribute("data-beeui-editing", "true");
    var actionCell = button.closest("td");
    var previous = actionCell.cloneNode(true);
    var controls = document.createElement("div");
    controls.className = "btn-actions flex-nowrap justify-content-end";
    var labels = actionLabels();
    var save = iconButton(labels.save, "device-floppy");
    var cancel = iconButton(labels.cancel, "x");
    controls.appendChild(save);
    controls.appendChild(cancel);
    actionCell.replaceChildren(controls);
    function restoreInlineEditor() {
      Object.keys(cells).forEach(function (key) {
        cells[key].cell.replaceWith(cells[key].html);
      });
      actionCell.replaceWith(previous);
      row.removeAttribute("data-beeui-editing");
      return previous;
    }
    function pendingActionButton() {
      var pending = action.pending_action_id;
      if (!pending) return null;
      var actions = previous.querySelectorAll("[data-beeui-bounded-action]");
      for (var index = 0; index < actions.length; index += 1) {
        try {
          if (JSON.parse(actions[index].getAttribute("data-action")).action_id === pending) {
            return actions[index];
          }
        } catch (_error) {
        }
      }
      return null;
    }
    cancel.addEventListener("click", function () {
      restoreInlineEditor();
    });
    save.addEventListener("click", function () {
      var payload = Object.assign({}, action.args || {});
      var valid = true;
      Object.keys(cells).forEach(function (key) {
        var input = cells[key].input;
        if (!input.reportValidity()) valid = false;
        payload[key] = input.value;
      });
      if (!valid) return;
      save.disabled = true;
      cancel.disabled = true;
      var pending = pendingActionButton();
      if (action.pending_action_id) {
        restoreInlineEditor();
        var restorePending = pending ? setDirectActionPending(pending) : null;
        requestBoundedAction("execute", { action_id: action.action_id, payload: payload }).then(function () {
          refreshDirectActionTable(row);
        }).catch(function (error) {
          if (restorePending) restorePending();
          showTableActionError(pending || previous, boundedActionMessage(error, labels.failed));
        });
        return;
      }
      requestBoundedAction("execute", { action_id: action.action_id, payload: payload }).then(function () {
        refreshDirectActionTable(row);
      }).catch(function (error) {
        var message = document.createElement("div");
        message.className = "form-text text-danger";
        message.textContent = boundedActionMessage(error, labels.failed);
        controls.appendChild(message);
        save.disabled = false;
        cancel.disabled = false;
      });
    });
  }

  function beginRowForm(button, action) {
    var row = button.closest("tr");
    if (!row || row.getAttribute("data-beeui-editing") === "true") return;
    row.setAttribute("data-beeui-editing", "true");
    var formRow = document.createElement("tr");
    formRow.className = "beeui-row-form";
    var cell = document.createElement("td");
    cell.colSpan = row.children.length;
    var form = document.createElement("form");
    form.className = "p-2";
    var fields = action.fields || [];
    fields.forEach(function (field) {
      var group = document.createElement("div"); group.className = "mb-2";
      var label = document.createElement("label"); label.className = "form-label"; label.textContent = field.label || field.name; group.appendChild(label);
      var input = field.type === "select" ? document.createElement("select") : document.createElement("input");
      input.className = "form-control form-control-sm"; input.name = field.name; input.required = field.required;
      if (field.type === "select") (field.options || []).forEach(function (option) { var choice = document.createElement("option"); choice.value = option.value; choice.textContent = option.label; input.appendChild(choice); });
      else input.type = field.type;
      if (field.type === "password") input.autocomplete = "new-password";
      if (field.max_length) input.maxLength = field.max_length;
      if (field.min !== null && field.min !== undefined) input.min = field.min;
      if (field.max !== null && field.max !== undefined) input.max = field.max;
      if (field.type === "checkbox") input.checked = field.value === true; else if (field.type !== "password") input.value = field.value || "";
      group.appendChild(input); form.appendChild(group);
    });
    var controls = document.createElement("div"); controls.className = "btn-list";
    var save = document.createElement("button"); save.type = "submit"; save.className = "btn btn-primary btn-sm"; save.textContent = actionLabels().save;
    var cancel = document.createElement("button"); cancel.type = "button"; cancel.className = "btn btn-secondary btn-sm"; cancel.textContent = actionLabels().cancel;
    var message = document.createElement("div"); message.className = "form-text text-danger";
    controls.appendChild(save); controls.appendChild(cancel); form.appendChild(controls); form.appendChild(message); cell.appendChild(form); formRow.appendChild(cell); row.after(formRow);
    cancel.addEventListener("click", function () { formRow.remove(); row.removeAttribute("data-beeui-editing"); });
    form.addEventListener("submit", function (event) { event.preventDefault(); if (!form.reportValidity()) return; var payload = Object.assign({}, action.args || {}); fields.forEach(function (field) { payload[field.name] = field.type === "checkbox" ? form.elements[field.name].checked : form.elements[field.name].value; }); save.disabled = true; requestBoundedAction("execute", { action_id: action.action_id, payload: payload }).then(function () { refreshDirectActionTable(row); }).catch(function (error) { message.textContent = boundedActionMessage(error, actionLabels().failed); save.disabled = false; }); });
  }

  document.addEventListener("click", function (event) {
    if (!(event.target instanceof Element)) return;
    var button = event.target.closest("[data-beeui-bounded-action]");
    if (!button) return;
    try {
      var action = JSON.parse(button.getAttribute("data-action") || "{}");
      if (action.flow === "direct_execute" && action.inline_edit_mode === "row_form") {
        beginRowForm(button, action);
        return;
      }
      if (action.flow === "direct_execute" && action.inline_edit) {
        beginInlineEdit(button, action);
        return;
      }
      if (action.flow === "direct_execute" && !(action.fields || []).length) {
        if (action.confirmation && !window.confirm(action.confirmation)) return;
        var restore = setDirectActionPending(button);
        requestBoundedAction("execute", { action_id: action.action_id, payload: action.args || {} }).then(function () {
          refreshDirectActionTable(button);
        }).catch(function (error) {
          restore();
          showTableActionError(button, boundedActionMessage(error, actionLabels().failed));
        });
        return;
      }
      showBoundedActionModal(action, button);
    } catch (_) { }
  });

  document.addEventListener("change", function (event) {
    var input = event.target;
    if (!(input instanceof HTMLInputElement) || !input.matches("[data-beeui-toggle]")) return;
    try {
      var action = JSON.parse(input.getAttribute("data-action") || "{}");
      var previous = !input.checked;
      var payload = Object.assign({}, action.args || {});
      payload[action.field] = input.checked;
      input.disabled = true;
      requestBoundedAction("execute", { action_id: action.action_id, payload: payload }).then(function () { refreshDirectActionTable(input); }).catch(function (error) { input.checked = previous; input.disabled = false; showTableActionError(input, boundedActionMessage(error, actionLabels().failed)); });
    } catch (_) { }
  });

  var tableStates = new WeakMap();

  function getTableState(table) {
    var state = tableStates.get(table);
    if (!state) {
      var search = table.querySelector("[data-beeui-table-search]");
      var value = search ? search.value.trim() : "";
      state = {
        controller: null,
        timer: null,
        version: 0,
        renderedSearch: value,
        hadSearch: value.length >= 3,
      };
      tableStates.set(table, state);
    }
    return state;
  }

  function cancelTableRequest(table) {
    var state = getTableState(table);
    state.version += 1;
    if (state.timer) {
      window.clearTimeout(state.timer);
      state.timer = null;
    }
    if (state.controller) {
      state.controller.abort();
      state.controller = null;
    }
  }

  function isSafeTableUrl(url) {
    return url && url.origin === window.location.origin && url.protocol === window.location.protocol;
  }

  function buildTableFormUrl(form, table, resetPage, excludedName) {
    var url = new URL(form.action || window.location.href, window.location.href);
    if (!isSafeTableUrl(url)) return null;
    var data = new FormData(form);
    var names = [];
    data.forEach(function (_, name) {
      if (names.indexOf(name) === -1) names.push(name);
    });
    names.forEach(function (name) {
      url.searchParams.delete(name);
    });
    data.forEach(function (value, name) {
      if (typeof value === "string") url.searchParams.append(name, value);
    });
    if (excludedName) {
      url.searchParams.delete(excludedName);
    }
    if (resetPage) {
      url.searchParams.set(table.getAttribute("data-beeui-page-param") || "page", "1");
    }
    return url;
  }

  function findReplacementTable(documentNode, tableId) {
    var tables = documentNode.querySelectorAll("[data-beeui-table-id]");
    for (var index = 0; index < tables.length; index += 1) {
      if (tables[index].getAttribute("data-beeui-table-id") === tableId) return tables[index];
    }
    return null;
  }

  function replaceLiveTable(table, url, strict, onFailure, onSuccess) {
    if (!window.fetch || !window.DOMParser || !window.history) {
      if (strict) {
        if (typeof onFailure === "function") onFailure();
        return;
      }
      window.location.assign(url.href);
      return;
    }
    cancelTableRequest(table);
    var state = getTableState(table);
    var version = state.version;
    var controller = typeof AbortController === "function" ? new AbortController() : null;
    state.controller = controller;
    var options = { credentials: "same-origin", headers: { Accept: "text/html" } };
    if (controller) options.signal = controller.signal;
    window.fetch(url.href, options).then(function (response) {
      if (!response.ok || !isSafeTableUrl(new URL(response.url, window.location.href))) {
        throw new Error("table_response");
      }
      return response.text().then(function (html) {
        return { html: html, url: new URL(response.url, window.location.href) };
      });
    }).then(function (result) {
      if (state.version !== version) return;
      var documentNode = new DOMParser().parseFromString(result.html, "text/html");
      var replacement = findReplacementTable(documentNode, table.getAttribute("data-beeui-table-id"));
      if (!replacement) throw new Error("table_identity");
      replacement = document.importNode(replacement, true);
      getTableState(replacement).hadSearch = state.hadSearch;
      if (typeof window.beeuiDestroyComponents === "function") {
        window.beeuiDestroyComponents(table);
      }
      table.replaceWith(replacement);
      window.history.replaceState({}, "", result.url.href);
      if (typeof window.beeuiInitComponents === "function") {
        window.beeuiInitComponents(replacement);
      }
      if (typeof onSuccess === "function") onSuccess(replacement);
    }).catch(function (error) {
      if (state.version !== version || (error && error.name === "AbortError")) return;
      if (strict) {
        if (typeof onFailure === "function") onFailure();
        return;
      }
      window.location.assign(url.href);
    });
  }

  document.addEventListener("submit", function (event) {
    var form = event.target;
    if (!(form instanceof HTMLFormElement)) return;
    var table = form.closest(".beeui-live-table[data-beeui-table-id]");
    if (!table || form.method.toLowerCase() !== "get") return;
    var search = form.querySelector("[data-beeui-table-search]");
    var state = getTableState(table);
    var url = buildTableFormUrl(
      form,
      table,
      Boolean(search && search.value.trim() !== state.renderedSearch)
    );
    if (!url) return;
    event.preventDefault();
    replaceLiveTable(table, url);
  });

  document.addEventListener("input", function (event) {
    var input = event.target;
    if (!(input instanceof HTMLInputElement) || !input.hasAttribute("data-beeui-table-search")) return;
    var table = input.closest(".beeui-live-table[data-beeui-table-id]");
    var form = input.form;
    if (!table || !form) return;
    var state = getTableState(table);
    var query = input.value.trim();
    cancelTableRequest(table);
    var resetSearch = false;
    if (query.length >= 3) {
      state.hadSearch = true;
    } else if (state.hadSearch) {
      state.hadSearch = false;
      resetSearch = true;
    } else {
      return;
    }
    var url = buildTableFormUrl(
      form,
      table,
      true,
      resetSearch ? input.name : null
    );
    if (!url) return;
    state.timer = window.setTimeout(function () {
      state.timer = null;
      replaceLiveTable(table, url);
    }, 275);
  });

  document.addEventListener("change", function (event) {
      var select = event.target;
      if (!(select instanceof HTMLSelectElement)) return;
      var table = select.closest(".beeui-live-table[data-beeui-table-id]");

      if (select.hasAttribute("data-beeui-page-size-select")) {
        var option = select.options[select.selectedIndex];
        var pageSizeUrl = option ? new URL(option.value, window.location.href) : null;
        if (!isSafeTableUrl(pageSizeUrl)) return;
        if (table) replaceLiveTable(table, pageSizeUrl);
        else window.location.assign(pageSizeUrl.href);
        return;
      }

      if (select.hasAttribute("data-beeui-table-auto-submit") && select.form) {
        if (typeof select.form.requestSubmit === "function") select.form.requestSubmit();
        else select.form.submit();
      }
    });

  document.addEventListener("click", function (event) {
    if (!(event.target instanceof Element)) return;
    var link = event.target.closest("a[data-beeui-table-control]");
    if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    var table = link.closest(".beeui-live-table[data-beeui-table-id]");
    var url = new URL(link.href, window.location.href);
    if (!table || !isSafeTableUrl(url)) return;
    event.preventDefault();
    replaceLiveTable(table, url);
  });

  var runtimeAssets = {};

  function scopeContains(scope, selector) {
    return scope instanceof Element && scope.matches(selector) || scope.querySelector(selector);
  }

  function staticPrefix() {
    var body = document.body;
    var value = body ? body.getAttribute("data-beeui-static-prefix") : null;
    return value && value.indexOf("/") === 0 ? value.replace(/\/$/, "") : "/static";
  }

  function loadRuntimeAsset(name, path, stylesheet) {
    if (runtimeAssets[name]) return runtimeAssets[name];
    runtimeAssets[name] = new Promise(function (resolve, reject) {
      var selector = stylesheet ? 'link[data-beeui-runtime="' + name + '"]' : 'script[data-beeui-runtime="' + name + '"]';
      var existing = document.querySelector(selector);
      if (existing) {
        if (stylesheet || existing.dataset.beeuiLoaded === "true" || (name === "apexcharts" && window.ApexCharts) || (name === "litepicker" && window.Litepicker)) resolve();
        else existing.addEventListener("load", resolve, { once: true });
        return;
      }
      var node = document.createElement(stylesheet ? "link" : "script");
      node.setAttribute("data-beeui-runtime", name);
      if (stylesheet) {
        node.rel = "stylesheet";
        node.href = path;
      } else {
        node.src = path;
        node.async = true;
      }
      node.addEventListener("load", function () {
        node.dataset.beeuiLoaded = "true";
        resolve();
      }, { once: true });
      node.addEventListener("error", reject, { once: true });
      document.head.appendChild(node);
    });
    return runtimeAssets[name];
  }

  function loadComponentAssets(scope) {
    var loads = [];
    var prefix = staticPrefix();
    if (scopeContains(scope, ".beeui-chart-container[data-chart-config-id]")) {
      loads.push(loadRuntimeAsset("apexcharts", prefix + "/vendor/apexcharts/apexcharts.min.js", false));
    }
    if (scopeContains(scope, ".beeui-datepicker, .beeui-dr-trigger")) {
      window.disableLitepickerStyles = true;
      loads.push(loadRuntimeAsset("litepicker-css", prefix + "/vendor/litepicker/litepicker.min.css", true));
      loads.push(loadRuntimeAsset("litepicker", prefix + "/vendor/litepicker/litepicker.min.js", false));
    }
    if (scopeContains(scope, "[data-managed-terminal]")) {
      loads.push(Promise.all([
        loadRuntimeAsset("xterm-css", prefix + "/vendor/xterm/xterm.css?v=5.5.0", true),
        loadRuntimeAsset("xterm", prefix + "/vendor/xterm/xterm.js?v=5.5.0", false)
      ]).then(function () { return loadRuntimeAsset("managed-terminal", prefix + "/js/managed_terminal.js?v=8", false); }));
    }
    if (scopeContains(scope, "[data-beeui-research]")) {
      var graphAssets = scopeContains(scope, "[data-graph-canvas]")
        ? loadRuntimeAsset("cytoscape", prefix + "/vendor/cytoscape/cytoscape.min.js?v=3.35.0", false)
        : Promise.resolve();
      loads.push(graphAssets
        .then(function () { return loadRuntimeAsset("research", prefix + "/js/research.js?v=9", false); }));
    }
    return Promise.all(loads);
  }

  function dateLocale() {
    return document.documentElement.lang === "ru" ? "ru-RU" : "en-US";
  }

  function dateLanguage() {
    return document.documentElement.lang === "ru" ? "ru" : "en";
  }

  var datePresetLabels = {
    today: { en: "Today", ru: "Сегодня" },
    yesterday: { en: "Yesterday", ru: "Вчера" },
    last_7: { en: "Last 7 days", ru: "7 дней" },
    last_30: { en: "Last 30 days", ru: "30 дней" }
  };

  function formatDate(date) {
    var year = date.getFullYear();
    var month = String(date.getMonth() + 1).padStart(2, "0");
    var day = String(date.getDate()).padStart(2, "0");
    return year + "-" + month + "-" + day;
  }

  function formatDateDisplay(from, to) {
    return from + " — " + to;
  }

  function dateColumns() {
    return window.innerWidth < 768 ? 1 : 2;
  }

  function submitDateForm(form) {
    if (!form) return;
    if (typeof form.requestSubmit === "function") form.requestSubmit();
    else form.submit();
  }

  function createDateRangePicker(pickerFactory, trigger, fromInput, toInput, input, restoreRange) {
    var fromValue = fromInput ? fromInput.value : "";
    var toValue = toInput ? toInput.value : "";
    var fromDate = fromValue ? new Date(fromValue + "T00:00:00") : null;
    var toDate = toValue ? new Date(toValue + "T00:00:00") : null;
    var suppressSubmit = false;
    var picker = new pickerFactory({
      element: input,
      format: "YYYY-MM-DD",
      singleMode: false,
      numberOfMonths: dateColumns(),
      numberOfColumns: dateColumns(),
      lang: dateLocale(),
      autoApply: true,
      startDate: fromDate || undefined,
      endDate: toDate || undefined,
      buttonText: {
        previousMonth: '<svg xmlns="http://www.w3.org/2000/svg" class="icon icon-tabler icon-tabler-chevron-left" width="24" height="24" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" fill="none" stroke-linecap="round" stroke-linejoin="round"><path stroke="none" d="M0 0h24v24H0z" fill="none"/><path d="M15 6l-6 6 6 6"/></svg>',
        nextMonth: '<svg xmlns="http://www.w3.org/2000/svg" class="icon icon-tabler icon-tabler-chevron-right" width="24" height="24" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" fill="none" stroke-linecap="round" stroke-linejoin="round"><path stroke="none" d="M0 0h24v24H0z" fill="none"/><path d="M9 6l6 6-6 6"/></svg>'
      },
      setup: function (instance) {
        instance.on("show", function () {
          var pickerRoot = instance.ui instanceof HTMLElement ? instance.ui : null;
          if (!pickerRoot || pickerRoot.querySelector(".beeui-dr-presets")) return;
          var presetsBar = document.createElement("div");
          presetsBar.className = "beeui-dr-presets d-flex gap-1 flex-wrap";
          [
            { key: "today", days: 0 },
            { key: "yesterday", days: 1 },
            { key: "last_7", days: 6 },
            { key: "last_30", days: 29 }
          ].forEach(function (preset) {
            var button = document.createElement("button");
            button.type = "button";
            button.textContent = datePresetLabels[preset.key][dateLanguage()];
            button.className = "btn btn-sm btn-outline-secondary beeui-dr-preset";
            button.setAttribute("data-preset", preset.key);
            button.addEventListener("click", function (event) {
              event.preventDefault();
              var today = new Date();
              today.setHours(0, 0, 0, 0);
              var from = new Date(today);
              var to = new Date(today);
              if (preset.key === "yesterday") {
                from.setDate(from.getDate() - 1);
                to = new Date(from);
              } else {
                from.setDate(from.getDate() - preset.days);
              }
              var selectedFrom = formatDate(from);
              var selectedTo = formatDate(to);
              if (fromInput) fromInput.value = selectedFrom;
              if (toInput) toInput.value = selectedTo;
              input.value = formatDateDisplay(selectedFrom, selectedTo);
              suppressSubmit = true;
              try { instance.setDateRange(from, to); } catch (_) { }
              suppressSubmit = false;
              submitDateForm(trigger.closest("form"));
            });
            presetsBar.appendChild(button);
          });
          pickerRoot.appendChild(presetsBar);
        });
        instance.on("selected", function (from, to) {
          if (suppressSubmit || !from) return;
          var selectedFrom = from.format ? from.format("YYYY-MM-DD") : formatDate(new Date(from));
          var selectedTo = to
            ? (to.format ? to.format("YYYY-MM-DD") : formatDate(new Date(to)))
            : selectedFrom;
          if (fromInput) fromInput.value = selectedFrom;
          if (toInput) toInput.value = selectedTo;
          input.value = formatDateDisplay(selectedFrom, selectedTo);
          if (to) submitDateForm(trigger.closest("form"));
        });
      }
    });
    if (restoreRange && fromDate) picker.setDateRange(fromDate, toDate || fromDate);
    return picker;
  }

  function initDatepickers(scope) {
    if (typeof window.Litepicker === "undefined") return;
    var pickerFactory = window.Litepicker.Litepicker || window.Litepicker.default || window.Litepicker;
    var target = scope || document;
    target.querySelectorAll(".beeui-dr-trigger").forEach(function (trigger) {
      if (trigger.dataset.beeuiDatepickerInitialized) return;
      var wrapper = trigger.closest(".beeui-table-toolbar-date-group");
      var input = trigger.querySelector(".beeui-dr-input");
      if (!wrapper || !input) return;
      var fromInput = wrapper.querySelector(".beeui-dr-from");
      var toInput = wrapper.querySelector(".beeui-dr-to");
      trigger.dataset.beeuiDatepickerInitialized = "true";
      var picker = createDateRangePicker(pickerFactory, trigger, fromInput, toInput, input, false);
      var resizeTimer = null;
      var resizeHandler = function () {
        if (resizeTimer) clearTimeout(resizeTimer);
        resizeTimer = setTimeout(function () {
          var oldColumns = picker && picker.options && picker.options.numberOfColumns;
          if (dateColumns() !== oldColumns && picker && typeof picker.destroy === "function") {
            picker.destroy();
            picker = createDateRangePicker(pickerFactory, trigger, fromInput, toInput, input, true);
          }
        }, 300);
      };
      window.addEventListener("resize", resizeHandler);
      trigger.beeuiDatepickerCleanup = function () {
        if (resizeTimer) clearTimeout(resizeTimer);
        window.removeEventListener("resize", resizeHandler);
        if (picker && typeof picker.destroy === "function") picker.destroy();
      };
    });
    target.querySelectorAll(".beeui-datepicker").forEach(function (input) {
      if (input.dataset.beeuiDatepickerInitialized) return;
      input.dataset.beeuiDatepickerInitialized = "true";
      var picker = new pickerFactory({
        element: input,
        format: "YYYY-MM-DD",
        singleMode: true,
        autoApply: true,
        resetButton: true,
        lang: dateLocale(),
        setup: function (instance) {
          instance.on("selected", function () { submitDateForm(input.closest("form")); });
          instance.on("clear:selection", function () { submitDateForm(input.closest("form")); });
        }
      });
      input.beeuiDatepickerCleanup = function () {
        if (picker && typeof picker.destroy === "function") picker.destroy();
      };
    });
  }

  function destroyDatepickers(scope) {
    var target = scope || document;
    target.querySelectorAll("[data-beeui-datepicker-initialized]").forEach(function (element) {
      if (typeof element.beeuiDatepickerCleanup === "function") element.beeuiDatepickerCleanup();
    });
  }

  function chartError(element, state) {
    element.textContent = "";
    var empty = document.createElement("div");
    empty.className = "empty";
    var title = document.createElement("div");
    title.className = "empty-title";
    var messageAttribute = state === "error"
      ? "data-chart-error-message"
      : "data-chart-unavailable-message";
    title.textContent = element.getAttribute(messageAttribute) || "";
    empty.appendChild(title);
    element.appendChild(empty);
  }

  function resolveTablerChartColors(config) {
    if (!Array.isArray(config.colors)) return;
    var style = window.getComputedStyle(document.documentElement);
    var tablerChartColorPattern = /^var\(--tblr-(?:primary|secondary|success|warning|danger|info|blue|azure|indigo|purple|pink|red|orange|yellow|lime|green|teal|cyan|chart-[1-5])\)$/;
    config.colors = config.colors.map(function (color) {
      var match = typeof color === "string" && color.match(tablerChartColorPattern);
      if (!match) return color;
      var probe = document.createElement("span");
      probe.style.color = style.getPropertyValue(color.slice(4, -1)).trim();
      document.body.appendChild(probe);
      var resolved = window.getComputedStyle(probe).color;
      probe.remove();
      return resolved || color;
    });
  }

  function escapeChartTooltipHtml(value) {
    return String(value).replace(/[&<>"']/g, function (character) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      }[character];
    });
  }

  function isSafeTooltipColor(color) {
    return typeof color === "string" && /^(?:#[0-9a-f]{6}|rgba?\(\s*(?:25[0-5]|2[0-4]\d|1?\d?\d)\s*,\s*(?:25[0-5]|2[0-4]\d|1?\d?\d)\s*,\s*(?:25[0-5]|2[0-4]\d|1?\d?\d)(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\))$/i.test(color);
  }

  function configureFunnelTooltip(config) {
    var barOptions = config.plotOptions && config.plotOptions.bar;
    if (!config.chart || config.chart.type !== "bar" || !barOptions || barOptions.isFunnel !== true) return;

    var categories = config.xaxis && Array.isArray(config.xaxis.categories) ? config.xaxis.categories : [];
    var data = config.series && config.series[0] && Array.isArray(config.series[0].data) ? config.series[0].data : [];
    var colors = Array.isArray(config.colors) ? config.colors : [];
    config.tooltip = {
      custom: function ({ dataPointIndex }) {
        var label = escapeChartTooltipHtml(categories[dataPointIndex] || "");
        var value = escapeChartTooltipHtml(data[dataPointIndex] || 0);
        var color = colors[dataPointIndex];
        var marker = isSafeTooltipColor(color)
          ? '<span class="beeui-funnel-tooltip-marker" style="background-color: ' + color + '"></span>'
          : "";
        return '<div class="beeui-funnel-tooltip">' + marker + "<span>" + label + ": " + value + "</span></div>";
      },
    };
  }

  function initCharts(scope) {
    if (typeof window.ApexCharts === "undefined") return;
    var target = scope || document;
    target.querySelectorAll(".beeui-chart-container[data-chart-config-id]").forEach(function (element) {
      if (element.dataset.beeuiChartInitialized) return;
      var configNode = document.getElementById(element.getAttribute("data-chart-config-id"));
      if (!configNode || configNode.type !== "application/json") {
        chartError(element, "unavailable");
        return;
      }
      try {
        var config = JSON.parse(configNode.textContent || "{}");
        config.chart = config.chart || {};
        config.chart.el = element;
        resolveTablerChartColors(config);
        configureFunnelTooltip(config);
        config.theme = config.theme || {};
        config.theme.mode = getEffectiveTheme() === "dark" ? "dark" : "light";
        var chart = new window.ApexCharts(element, config);
        element.dataset.beeuiChartInitialized = "true";
        element.beeuiChart = chart;
        var rendered = chart.render();
        if (rendered && typeof rendered.then === "function") {
          rendered.then(function () { window.beeuiRegisterChart(chart); }).catch(function () { chartError(element, "error"); });
        } else {
          window.beeuiRegisterChart(chart);
        }
      } catch (_) {
        chartError(element, "error");
      }
    });
  }

  function destroyCharts(scope) {
    var target = scope || document;
    target.querySelectorAll(".beeui-chart-container[data-beeui-chart-initialized]").forEach(function (element) {
      if (element.beeuiChart && typeof element.beeuiChart.destroy === "function") {
        try { element.beeuiChart.destroy(); } catch (_) { }
      }
      chartInstances = chartInstances.filter(function (chart) { return chart !== element.beeuiChart; });
    });
  }

  function safeUrl(href) {
    if (typeof href !== "string" || !href.startsWith("/") || href.startsWith("//") || /[\\\u0000-\u001f]/.test(decodeURIComponent(href))) throw new Error("Invalid workspace URL");
    var path = decodeURIComponent(href.split(/[?#]/)[0]);
    if (href.length > 2048 || path.indexOf("//") !== -1 || path.split("/").some(function (part) { return part === "." || part === ".."; })) throw new Error("Invalid workspace URL");
    var url = new URL(href, window.location.origin);
    if (url.origin !== window.location.origin) throw new Error("Foreign workspace URL");
    return url;
  }
  async function boundedJson(response, allowUnsuccessful) {
    var contentType = response.headers && response.headers.get("content-type") || "";
    if (!response.body) {
      var emptyBody = new Error("Workspace response body unavailable");
      emptyBody.status = response.status;
      emptyBody.contentType = contentType;
      emptyBody.code = "response_body_unavailable";
      throw emptyBody;
    }
    var reader = response.body.getReader(), parts = [], size = 0;
    try {
      while (true) {
        var chunk = await reader.read();
        if (chunk.done) break;
        size += chunk.value.byteLength;
        if (size > 131072) {
          var oversized = new Error("Workspace response limit");
          oversized.status = response.status;
          oversized.contentType = contentType;
          oversized.code = "response_body_too_large";
          oversized.receivedBytes = size;
          oversized.maxBytes = 131072;
          throw oversized;
        }
        parts.push(chunk.value);
      }
    } finally { await reader.cancel(); }
    var bytes = new Uint8Array(size), offset = 0;
    parts.forEach(function (part) { bytes.set(part, offset); offset += part.byteLength; });
    var value;
    try {
      value = JSON.parse(new TextDecoder().decode(bytes));
    } catch (parseError) {
      var invalidJson = new Error("Workspace response was not valid JSON");
      invalidJson.status = response.status;
      invalidJson.contentType = contentType;
      invalidJson.code = "invalid_json_response";
      invalidJson.responseBytes = size;
      invalidJson.cause = parseError;
      throw invalidJson;
    }
    if (!response.ok && allowUnsuccessful !== true) {
      var failure = new Error("Workspace request refused");
      failure.status = response.status;
      var code = value && (value.code || value.error && value.error.code || value.data && value.data.code);
      if (typeof code === "string" && /^[a-z][a-z0-9_]{0,63}$/.test(code)) failure.code = code;
      failure.contentType = contentType;
      throw failure;
    }
    return value;
  }
  function messageUrl(href) {
    var url = safeUrl(href), prefix = (document.body.getAttribute("data-beeui-route-prefix") || "").replace(/\/$/, "");
    return prefix && url.pathname !== prefix && url.pathname.indexOf(prefix + "/") !== 0 ? safeUrl(prefix + href) : url;
  }
  function boundedText(value, limit) {
    return typeof value === "string" && Array.from(value).length <= limit;
  }
  function executionCount(value, maximum) {
    return Number.isInteger(value) && value >= 0 && value <= maximum;
  }
  function validExecutionTime(value) {
    if (!value) return true;
    var match = /^(\d{4}-\d{2}-\d{2})(?:[T ](?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,6})?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)?)?$/.exec(value);
    if (!match || match[0] !== value || value.startsWith("0000-") || !Number.isFinite(Date.parse(value))) return false;
    return new Date(match[1]).toISOString().slice(0, 10) === match[1];
  }

  function createExecutionInspector(inspector, onClose) {
    var inspectorNotice = inspector.querySelector("[data-inspector-notice]");
    var inspectorRetry = inspector.querySelector("[data-inspector-retry]");
    var inspectorContext = inspector.querySelector("[data-inspector-context]");
    var inspectorSections = Array.from(inspector.querySelectorAll("[data-inspector-section]"));
    var inspectorTable = inspector.querySelector("[data-inspector-table]");
    var inspectorRequest, inspectedId, inspectorHref;
    var inspectorHome = inspector.parentNode;
    function inspectorTableRows(table) {
      if (table == null) return null;
      if (!Array.isArray(table.columns) || table.columns.length < 1 || table.columns.length > 6 ||
          !Array.isArray(table.rows) || !table.rows.length || table.rows.length > 32 ||
          !table.columns.every(function (column) { return column && boundedText(column, 128); }) ||
          !table.rows.every(function (row) {
            return Array.isArray(row) && row.length === table.columns.length &&
              row.every(function (cell) { return boundedText(cell, 128); });
          })) throw new Error("Invalid inspector table");
      function tableRow(cells, heading) {
        var row = document.createElement("tr");
        cells.forEach(function (text) {
          var cell = document.createElement(heading ? "th" : "td");
          if (heading) cell.scope = "col";
          cell.textContent = text;
          row.append(cell);
        });
        return row;
      }
      return {
        header: tableRow(table.columns, true),
        body: table.rows.map(function (row) { return tableRow(row, false); })
      };
    }
    function renderInspector(data) {
      if (!data || data.id !== inspectedId || !data.sections || typeof data.sections !== "object" || Array.isArray(data.sections)) throw new Error("Invalid inspector");
      var tableRows = inspectorTableRows(data.checks_table);
      var count = 0, size = 0;
      var content = inspectorSections.map(function (section) {
        var key = section.dataset.inspectorSection;
        var rows = Object.hasOwn(data.sections, key) ? data.sections[key] : [];
        if (!Array.isArray(rows) || rows.length > 32) throw new Error("Invalid inspector section");
        return rows.map(function (row) {
          if (!row || !boundedText(row.label, 128) || !boundedText(row.value, 1024)) throw new Error("Invalid inspector row");
          count++;
          size += row.label.length + row.value.length;
          var log = key === "logs";
          var item = document.createElement("div");
          item.className = log ? "" : "datagrid-item";
          var label = document.createElement("div");
          label.className = "datagrid-title";
          label.textContent = row.label;
          var level = row.level;
          if (log && ["INFO", "WARNING", "ERROR"].includes(level)) {
            var badge = document.createElement("span");
            badge.className = "badge " + { INFO: "bg-blue-lt", WARNING: "bg-yellow-lt", ERROR: "bg-red-lt" }[level];
            badge.textContent = level;
            label.prepend(badge, " ");
          }
          var value = document.createElement(log ? "pre" : "div");
          value.className = log ? "mb-0 mt-1 beeui-inspector-log" : "datagrid-content text-break";
          var content = log ? document.createElement("code") : document.createElement("span");
          if (row.href != null) {
            content = document.createElement("a");
            content.href = messageUrl(row.href).href;
          }
          content.textContent = row.value;
          if (row.format === "timestamp") {
            if (!validExecutionTime(row.value) || !row.value) throw new Error("Invalid inspector timestamp");
            content.textContent = new Intl.DateTimeFormat(document.documentElement.lang, { dateStyle: "medium", timeStyle: "medium" }).format(new Date(row.value));
          }
          value.append(content);
          if (row.copy === true && ["technical", "connections"].includes(key) && row.href == null && navigator.clipboard) {
            var copy = document.createElement("button");
            copy.type = "button";
            copy.className = "btn btn-sm btn-icon btn-ghost-secondary ms-1";
            copy.setAttribute("aria-label", inspector.dataset.copyLabel + " " + row.label);
            var icon = document.createElement("i");
            icon.className = "ti ti-copy";
            icon.setAttribute("aria-hidden", "true");
            copy.append(icon);
            copy.addEventListener("click", function () {
              navigator.clipboard.writeText(row.value).then(function () {
                icon.className = "ti ti-check text-green";
                copy.setAttribute("aria-label", inspector.dataset.copiedLabel + " " + row.label);
              }).catch(function () {});
            });
            value.append(copy);
          }
          item.append(label, value);
          return item;
        });
      });
      if (count > 100 || size > 32768) throw new Error("Inspector limit");
      inspectorNotice.hidden = true;
      if (tableRows) {
        inspectorTable.querySelector("thead").replaceChildren(tableRows.header);
        inspectorTable.querySelector("tbody").replaceChildren.apply(inspectorTable.querySelector("tbody"), tableRows.body);
        inspectorTable.hidden = false;
      }
      inspectorSections.forEach(function (section, index) {
        var items = content[index];
        section.hidden = false;
        var list = section.querySelector("[data-inspector-rows]");
        list.replaceChildren.apply(list, items);
        section.querySelector("[data-inspector-empty]").hidden = Boolean(items.length);
      });
    }
    async function loadInspector() {
      if (!inspectedId || !inspectorHref) return;
      if (inspectorRequest) inspectorRequest.abort();
      inspectorNotice.textContent = inspector.dataset.loading;
      inspectorNotice.hidden = false;
      inspectorRetry.hidden = true;
      inspectorTable.hidden = true;
      inspectorTable.querySelector("thead").replaceChildren();
      inspectorTable.querySelector("tbody").replaceChildren();
      inspectorSections.forEach(function (section) {
        section.hidden = true;
        section.querySelector("[data-inspector-rows]").replaceChildren();
      });
      var request = new AbortController();
      inspectorRequest = request;
      var deadline = setTimeout(function () { request.abort(); }, 10000);
      try {
        var response = await fetch(safeUrl(inspectorHref), {
          credentials: "same-origin", cache: "no-store", redirect: "error", signal: request.signal
        });
        var envelope = await boundedJson(response);
        if (!response.ok || envelope.ok !== true) {
          var failure = new Error("Inspector request refused");
          failure.status = response.status;
          failure.code = envelope.error && envelope.error.code;
          throw failure;
        }
        if (request === inspectorRequest) renderInspector(envelope.data);
      } catch (error) {
        if (request === inspectorRequest && error.name !== "AbortError") {
          var ru = document.documentElement.lang.toLowerCase().indexOf("ru") === 0;
          inspectorNotice.textContent = error.status === 409 && error.code === "case_updating"
            ? (ru ? "Кейс обновляется. Повторите чтение." : "The Case is updating. Retry reading.")
            : (ru ? "Данные исследования пока не удалось прочитать." : "Investigation data could not be read yet.");
          inspectorRetry.hidden = false;
        }
      } finally {
        clearTimeout(deadline);
      }
    }
    async function open(id, title, href, button, context, inlineData) {
      if (inspectedId || !id) return;
      inspectedId = id;
      inspectorHref = typeof href === "string" && href ? href : null;
      inspector.querySelector("[data-inspector-title]").textContent = title;
      if (inspectorContext) {
        inspectorContext.textContent = typeof context === "string" && context.length <= 180
          ? context
          : "";
        inspectorContext.hidden = inspectorContext.textContent === "";
      }
      document.body.append(inspector);
      (window.tabler || window.bootstrap).Modal.getOrCreateInstance(inspector).show(button);
      if (inlineData) renderInspector(inlineData);
      else await loadInspector();
    }
    inspectorRetry.addEventListener("click", loadInspector);
    function cancel() {
      if (inspectorRequest) inspectorRequest.abort();
      inspectorRequest = null;
      inspectorRetry.hidden = true;
    }
    inspector.addEventListener("hidden.bs.modal", function () {
      cancel();
      var closedId = inspectedId;
      inspectedId = null;
      inspectorHref = null;
      if (inspectorHome.isConnected) inspectorHome.append(inspector);
      else { (window.tabler || window.bootstrap).Modal.getOrCreateInstance(inspector).dispose(); inspector.remove(); }
      onClose(closedId);
    });
    return { open: open, active: function () { return Boolean(inspectedId); }, cancel: cancel };
  }

  window.beeuiCreateExecutionInspector = createExecutionInspector;

  function initChatWorkspace(workspace) {
    if (workspace.beeuiChatCleanup) return;
    var canvasChat = workspace.closest("[data-canvas-chat]");
    var composer = JSON.parse(workspace.getAttribute("data-composer") || "null");
    var refresh = JSON.parse(workspace.getAttribute("data-refresh") || "null");
    var labels = JSON.parse(workspace.getAttribute("data-labels") || "{}");
    var errorLabels = JSON.parse(workspace.getAttribute("data-chat-errors") || "{}");
    var conversational = workspace.getAttribute("data-chat-message-style") === "conversation";
    function localTime(node) {
      if (!conversational && !node.hasAttribute("data-execution-time")) return;
      var date = new Date(node.getAttribute("datetime"));
      if (!Number.isFinite(date.getTime())) return;
      node.textContent = new Intl.DateTimeFormat(document.documentElement.lang || "en", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(date);
    }
    workspace.querySelectorAll("[data-chat-local-time]").forEach(localTime);
    function actionFailure(error) {
      return error && Object.prototype.hasOwnProperty.call(errorLabels, error.code) ? errorLabels[error.code] : labels.failed;
    }
    function mayCarrySecret(value) {
      return /https?:\/\/[^/\s@]+@|\b[A-Za-z0-9._%+-]{1,64}:[A-Za-z0-9._~!$&'()*+,;=%-]{3,}\b|\bBearer\s+[A-Za-z0-9._~+\/-]+=*|\b(?:password|passwd|пароль)\s+is\s+(?!(?:required|needed|available|provided|secure|form)\b)["']?[^\s,;"'<>]{3,}|\b(?:credentials?|password|passwd|пароль|api[_ -]?key|access[_ -]?token|refresh[_ -]?token|client[_ -]?secret|authorization|cookie|session(?:[_ -]?(?:id|token|value))?|secret|token)\s*[:=]\s*["']?[^\s,;"'<>]{3,}|\b(?:set-cookie|cookie)\s*:\s*[^\s,;]+=[^\s,;]+/i.test(value);
    }
    var form = workspace.querySelector("[data-chat-composer]");
    var submit = form.querySelector('button[type="submit"]');
    var notice = workspace.querySelector("[data-chat-notice]");
    var waiting = workspace.querySelector("[data-canvas-chat-waiting]");
    var manualReadRetries = 0;
    function reportSubmitBlock(reason, message) {
      notice.dataset.submitBlockReason = reason;
      notice.setAttribute("role", "alert");
      notice.textContent = message;
      console.info("BeeUI chat submission blocked", reason);
    }
    function submitBlockedMessage(reason) {
      return reason === "composer_disabled"
        ? (document.documentElement.lang.toLowerCase().indexOf("ru") === 0
          ? "Сообщения для этого кейса сейчас недоступны. Черновик сохранён."
          : "Messages are unavailable for this Case. Your draft is preserved.")
        : reason === "controls_syncing"
          ? (document.documentElement.lang.toLowerCase().indexOf("ru") === 0
            ? "Управление кейсом обновляется. Черновик сохранён; повторите отправку после обновления."
            : "Case controls are updating. Your draft is preserved; retry after they finish.")
          : (document.documentElement.lang.toLowerCase().indexOf("ru") === 0
            ? "Отправка сейчас недоступна. Черновик сохранён."
            : "Submission is temporarily unavailable. Your draft is preserved.");
    }
    function setSubmitDisabled(disabled) {
      submit.disabled = sendingActive
        ? stopRequestPending || composer.disabled
        : disabled || composer.disabled || syncingControls;
      if (sendingActive) {
        var stopping = stopRequested || stopRequestPending;
        var russian = document.documentElement.lang.toLowerCase().indexOf("ru") === 0;
        var label = stopping ? (russian ? "Останавливается" : "Stopping")
          : (russian ? "Прервать" : "Stop");
        submit.setAttribute("aria-label", label);
        submit.title = label;
        var icon = submit.querySelector("i");
        if (icon) {
          icon.classList.toggle("ti-arrow-up", !stopping);
          icon.classList.toggle("ti-player-stop", stopping);
        }
      }
    }
    async function requestSendStop() {
      if (!composer.cancel_action_id || !activeSendId || stopRequestPending) return;
      stopRequestPending = true;
      setSubmitDisabled(false);
      try {
        var response = await requestBoundedAction("execute", {
          action_id: composer.cancel_action_id,
          payload: { case_id: composer.args.case_id, source_message_id: activeSendId }
        }, document.documentElement.lang);
        if (!response || response.ok !== true || !response.data ||
            typeof response.data.requested !== "boolean") throw new Error("Stop request was not confirmed");
        if (response.data.requested !== true) {
          stopRequested = false;
          notice.textContent = document.documentElement.lang.toLowerCase().indexOf("ru") === 0
            ? "Run уже завершился. Читаю сохранённый результат."
            : "The Run already finished. Reading its saved result.";
        } else {
          notice.textContent = document.documentElement.lang.toLowerCase().indexOf("ru") === 0
            ? "Остановка подтверждена сервером; ожидается завершение текущей границы исполнения."
            : "The server accepted the stop request; waiting for the current execution boundary to finish.";
        }
      } catch (_) {
        notice.textContent = document.documentElement.lang.toLowerCase().indexOf("ru") === 0
          ? "Остановка не подтверждена. Повторите запрос или обновите статус Run."
          : "Stop was not confirmed. Retry the request or refresh the Run status.";
        stopRequested = false;
      } finally {
        stopRequestPending = false;
        setSubmitDisabled(false);
      }
    }
    function beginControlsSync() {
      controlsSyncCount += 1;
      syncingControls = true;
    }
    function endControlsSync() {
      controlsSyncCount = Math.max(0, controlsSyncCount - 1);
      syncingControls = controlsSyncCount > 0;
    }
    function offerReadRetry(error, retryRead, retryMessage, recoveredAttempts) {
      var approvalAccepted = acceptedSqlApprovalCaseId === composer.args.case_id ||
        acceptedActionCaseId === composer.args.case_id;
      var transient = Boolean(error && (!error.status || error.status >= 500 ||
        error.status === 409 && error.code === "case_updating"));
      if (transient && retryRead && (recoveredAttempts || 0) < 3) {
        var recoveryDelays = [250, 500, 1000];
        setTimeout(async function () {
          try {
            await retryRead();
            if (notice.dataset.canvasSyncError === "true") {
              notice.textContent = "";
              delete notice.dataset.canvasSyncError;
            }
          } catch (retryError) {
            if (!retryError || retryError.code !== "stale_canvas_controls") {
              offerReadRetry(retryError, retryRead, retryMessage, (recoveredAttempts || 0) + 1);
            }
          }
        }, recoveryDelays[recoveredAttempts || 0]);
        notice.textContent = approvalAccepted
          ? (document.documentElement.lang.toLowerCase().indexOf("ru") === 0
            ? "Разрешение принято. Обновляется состояние Case; выполняется только чтение."
            : "Approval was accepted. Case state is updating; only reading is retried.")
          : (document.documentElement.lang.toLowerCase().indexOf("ru") === 0
            ? "Состояние Case обновляется; выполняется только чтение."
            : "Case state is updating; only reading is retried.");
        notice.dataset.canvasSyncError = "true";
        notice.setAttribute("role", "status");
        return;
      }
      var diagnosticCode = error && typeof error.diagnosticCode === "string"
        ? error.diagnosticCode
        : error && typeof error.code === "string" && /^[a-z0-9_]{1,80}$/.test(error.code)
          ? error.code : "canvas_read_unavailable";
      var safeCode = error && typeof error.code === "string" && /^[a-z0-9_]{1,80}$/.test(error.code)
        ? error.code : "canvas_read_unavailable";
      var safeStatus = Number.isInteger(error && error.status) ? error.status : 0;
      var hideTechnicalCode = ["response_body_too_large", "canvas_read_unavailable"].includes(diagnosticCode);
      var readFailure = hideTechnicalCode
        ? (document.documentElement.lang.toLowerCase().indexOf("ru") === 0
          ? "Не удалось прочитать сохранённый Case. Последнее подтверждённое состояние сохранено."
          : "The saved Case could not be read. The last confirmed state is preserved.")
        : approvalAccepted
        ? (document.documentElement.lang.toLowerCase().indexOf("ru") === 0
          ? "Разрешение принято, но состояние Case пока недоступно (HTTP " + safeStatus + ", " + safeCode + ")."
          : "Approval was accepted, but Case state is unavailable (HTTP " + safeStatus + ", " + safeCode + ").")
        : (document.documentElement.lang.toLowerCase().indexOf("ru") === 0
          ? "Не удалось прочитать Case (HTTP " + safeStatus + ", " + safeCode + "). Состояние действия не подтверждено."
          : "Could not read the Case (HTTP " + safeStatus + ", " + safeCode + "). Action status is unconfirmed.");
      var failureText = retryMessage
        ? retryMessage + (hideTechnicalCode ? "" : " (HTTP " + safeStatus + ", " + safeCode + ")")
        : readFailure;
      notice.replaceChildren(document.createTextNode(failureText));
      notice.dataset.canvasSyncError = "true";
      notice.dataset.canvasSyncDiagnostic = diagnosticCode;
      var retry = document.createElement("button");
      retry.type = "button";
      retry.className = "btn btn-sm btn-outline-secondary ms-1";
      retry.textContent = document.documentElement.lang.toLowerCase().indexOf("ru") === 0 ? "Повторить чтение" : "Retry reading";
      retry.addEventListener("click", async function () {
        if (retry.disabled) return;
        manualReadRetries += 1;
        retry.disabled = true;
        try {
          if (retryRead) await retryRead();
          else if (canvasChat && composer.args.case_id) await syncCanvasControls(composer.args.case_id);
          else throw new Error("saved_case_reader_unavailable");
          if (notice.dataset.canvasSyncError === "true") {
            notice.textContent = "";
            delete notice.dataset.canvasSyncError;
            delete notice.dataset.canvasSyncDiagnostic;
          }
        } catch (nextError) {
          if (!nextError || nextError.code !== "stale_canvas_controls") {
            offerReadRetry(nextError, retryRead, retryMessage);
          }
        }
      });
      notice.append(retry);
      notice.setAttribute("role", "alert");
    }
    function setCanvasWaiting(state) {
      if (!waiting) return;
      delete waiting.dataset.status;
      var visible = state === "sending" || state === "processing" || state === "starting";
      var messagesRoot = workspace.querySelector("[data-chat-messages]");
      if (waitingActionCaseId === composer.args.case_id) {
        var actionCards = messagesRoot
          ? messagesRoot.querySelectorAll(":scope > [data-message-id]")
          : [];
        var actionKey = waitingActionRunId
          ? "run:" + waitingActionRunId
          : waitingActionMessageId
            ? "message:" + waitingActionMessageId
            : "case:" + waitingActionCaseId;
        if (waitingActionLifecycleKey !== actionKey) {
          waitingActionLifecycleKey = actionKey;
          waitingActionLifecycleSeen = false;
        }
        waitingActionLifecycleSeen = waitingActionLifecycleSeen || Array.prototype.some.call(actionCards, function (card) {
          var matchesAction = waitingActionRunId && (
            card.getAttribute("data-run-id") === waitingActionRunId ||
            card.getAttribute("data-message-source") === waitingActionRunId) ||
            waitingActionMessageId &&
            card.getAttribute("data-message-source-request-id") === waitingActionMessageId;
          return matchesAction && card.isConnected && card.getClientRects().length > 0;
        });
        visible = visible && !waitingActionLifecycleSeen;
      } else if (state === "processing" || state === "starting") {
        var operatorMessages = messagesRoot
          ? messagesRoot.querySelectorAll(".chat-bubble-me[data-message-type]")
          : [];
        var latestOperatorMessage = operatorMessages.length
          ? operatorMessages[operatorMessages.length - 1]
          : null;
        var researchPending = !!latestOperatorMessage &&
          latestOperatorMessage.dataset.messageType === "investigation_request";
        if (researchPending) {
          var sourceMessageId = latestOperatorMessage.getAttribute("data-message-id");
          var messageKey = sourceMessageId ? "message:" + sourceMessageId : "";
          if (messageKey && waitingActionLifecycleKey !== messageKey) {
            waitingActionLifecycleKey = messageKey;
            waitingActionLifecycleSeen = false;
          }
          if (messageKey) {
            waitingActionLifecycleSeen = waitingActionLifecycleSeen || Array.prototype.some.call(
              messagesRoot.querySelectorAll(":scope > [data-message-id]"),
              function (card) {
                return card.getAttribute("data-message-source-request-id") === sourceMessageId &&
                  card.getClientRects().length > 0;
              }
            );
          }
          visible = visible && !waitingActionLifecycleSeen;
        }
        if (state === "processing" && !researchPending && !activeExecution) {
          visible = true;
        }
      }
      waiting.hidden = !visible;
      if (!visible) return;
      var label = waiting.querySelector("[data-canvas-chat-waiting-label]");
      if (label) label.textContent = document.documentElement.lang === "ru"
        ? "Выполняется…"
        : "Processing…";
    }
    function preserveCanvasWaitingOnReadFailure() {
      var actionPending = waitingActionCaseId === composer.args.case_id;
      setCanvasWaiting(actionPending ? "processing" : "");
    }
    var historyToggle = workspace.querySelector("[data-chat-history-toggle]");
    var historyHiddenKey = "beeui-chat-history:" + window.location.pathname + ":" + workspace.id;
    function setHistoryHidden(hidden) {
      workspace.toggleAttribute("data-chat-history-hidden", hidden);
      historyToggle.setAttribute("aria-expanded", String(!hidden));
    }
    try { setHistoryHidden(sessionStorage.getItem(historyHiddenKey) === "true"); } catch (_) { }
    historyToggle.addEventListener("click", function () {
      var hidden = !workspace.hasAttribute("data-chat-history-hidden");
      setHistoryHidden(hidden);
      try { sessionStorage.setItem(historyHiddenKey, String(hidden)); } catch (_) { }
    });
    var controller = new AbortController();
    var timer, attempts = 0, failures = 0, fingerprint = "", disposed = false, terminal = false, pollGeneration = 0;
    var closeContextModal, deferredRefresh, resultOpen = false, syncingControls = false;
    var sendingActive = false, stopRequested = false, stopRequestPending = false;
    var activeSendId = typeof composer.active_send_id === "string" &&
      /^[0-9a-f]{32}$/.test(composer.active_send_id) ? composer.active_send_id : null;
    var terminalConversationWaits = 0;
    sendingActive = Boolean(activeSendId && composer.cancel_action_id);
    if (sendingActive) setSubmitDisabled(false);
    var sqliApprovalInFlight = false;
    var sqliApprovalActionRunId = null;
    var awaitingSqlApprovalRunId = null;
    var acceptedSqlApprovalCaseId = null;
    var acceptedSqlApprovalRunId = null;
    var acceptedActionCaseId = null;
    var waitingActionCaseId = null;
    var waitingActionMessageId = null;
    var waitingActionRunId = null;
    var waitingActionLifecycleKey = null;
    var waitingActionLifecycleSeen = false;
    var deferredSummaryTimers = new Map();
    var deferredSummaryCaseId = composer.args.case_id;
    var latestCanvasProjection = null;
    var releasedSummaryKeys = new Set();
    var graphEventFingerprint = "";
    var graphEventInFlightFingerprint = "";
    var graphEventDeferredFingerprint = "";
    var graphSyncRevision = 0;
    var graphController = null;
    var graphSyncPromise = null;
    var graphSyncPending = null;
    var controlsSyncCount = 0;
    var inspector = workspace.querySelector("[data-chat-inspector]");
    var inspection = createExecutionInspector(inspector, function (id) {
      focusExecution(workspace, id);
      if (deferredRefresh) { var pending = deferredRefresh; deferredRefresh = null; pending(); }
      else if (terminal && refresh) finishPolling(id);
    });
    function executionCard(message) {
      var result = message.kind === "result";
      var execution = result ? message.result : message.execution;
      if (!execution || typeof execution !== "object" || Array.isArray(execution)) {
        throw new Error("Invalid execution card");
      }
      var progress = execution.progress;
      var tone = execution.tone === undefined ? "secondary" : execution.tone;
      var outcomeText = execution.outcome === undefined ? "" : execution.outcome;
      var rows = execution.metrics === undefined ? [] : execution.metrics;
      if (!message.name || !message.status || !validExecutionTime(message.timestamp) ||
          message.terminal != null && typeof message.terminal !== "boolean" ||
          !["secondary", "blue", "green", "yellow", "red"].includes(tone) ||
          !boundedText(outcomeText, 160) ||
          (execution.duration_ms != null && !executionCount(execution.duration_ms, 10 ** 12)) ||
          !Array.isArray(rows) || rows.length > 8 ||
          (result && (progress == null || execution.inspector_href != null)) ||
          (progress != null && (typeof progress !== "object" || Array.isArray(progress) ||
            !["blue", "green", "yellow", "red"].includes(progress.tone === undefined ? "blue" : progress.tone) ||
            progress.indeterminate != null && typeof progress.indeterminate !== "boolean" ||
            progress.indeterminate === true && (result || message.terminal === true || progress.total != null) ||
            (progress.completed != null && !executionCount(progress.completed, 10 ** 9)) ||
            (progress.total != null && (!executionCount(progress.total, 10 ** 9) ||
              progress.total === 0 || progress.completed == null || progress.completed > progress.total))))) {
        throw new Error("Invalid execution card");
      }
      var template = result ? "[data-chat-result-template]" : "[data-chat-execution-template]";
      var card = workspace.querySelector(template).content.firstElementChild.cloneNode(true);
      var icons = { green: "check", blue: "loader", yellow: "alert-triangle", red: "x", secondary: "circle-dashed" };
      card.querySelector("[data-card-tone]").classList.replace("bg-secondary-lt", "bg-" + tone + "-lt");
      card.querySelector("[data-card-icon]").classList.replace("ti-circle-dashed", "ti-" + icons[tone]);
      card.setAttribute("data-message-id", message.id);
      if (Number.isSafeInteger(message.sequence_revision) && message.sequence_revision > 0) {
        card.dataset.messageSequenceRevision = String(message.sequence_revision);
      }
      card.dataset.messageType = message.type || (result ? "result" : "execution");
      card.dataset.messageSource = typeof message.source === "string" ? message.source : "";
      card.dataset.runId = typeof message.run_id === "string"
        ? message.run_id : card.dataset.messageSource;
      if (message.run_row_start === true) card.dataset.runRowStart = "true";
      card.dataset.messageSourceRequestId = typeof message.source_message_id === "string" ? message.source_message_id : "";
      card.dataset.messageExecutionKind = typeof execution.kind === "string" ? execution.kind : "";
      card.dataset.messageTerminal = message.terminal === true || result ? "true" : "false";
      card.querySelector("[data-execution-name]").textContent = message.name;
      {
        var description = [message.status];
        if (outcomeText && outcomeText !== message.status) description.push(outcomeText);
        card.setAttribute("data-bs-title", description.join(" · "));
        card.setAttribute("aria-label", [message.name].concat(description).join(" · "));
      }
      var time = card.querySelector("[data-execution-time]");
      time.dateTime = message.timestamp;
      time.textContent = message.timestamp;
      time.hidden = !message.timestamp;
      localTime(time);
      var duration = card.querySelector("[data-execution-duration]");
      duration.hidden = true;
      var metrics = card.querySelector("[data-execution-metrics]");
      rows.forEach(function (row) {
        if (!row || !boundedText(row.label, 80) || !boundedText(row.value, 80)) throw new Error("Invalid execution metric");
        var group = document.createElement("span");
        group.textContent = row.label + ": " + row.value;
        metrics.append(group);
      });
      metrics.hidden = !rows.length;
      var bar = card.querySelector("[data-execution-progress]");
      var progressValue = card.querySelector("[data-execution-progress-value]");
      bar.hidden = progress == null;
      if (progress) {
        ["bg-blue", "bg-green", "bg-yellow", "bg-red"].forEach(function (toneClass) {
          progressValue.classList.remove(toneClass);
        });
        progressValue.classList.add("bg-" + (progress.tone || "blue"));
      }
      var activeZeroProgress = progress && Number.isInteger(progress.completed) &&
        progress.completed === 0 && Number.isInteger(progress.total) && progress.total > 0 &&
        message.terminal === false;
      if (progress && progress.total != null && !activeZeroProgress) {
        progressValue.classList.remove("progress-bar-indeterminate");
        progressValue.setAttribute("aria-valuemin", "0");
        progressValue.setAttribute("aria-valuemax", String(progress.total));
        progressValue.setAttribute("aria-valuenow", String(progress.completed));
        progressValue.style.width = (progress.completed * 100 / progress.total) + "%";
      } else if (progress && (progress.indeterminate === true || activeZeroProgress) && !result && message.terminal !== true) {
        progressValue.classList.add("progress-bar-indeterminate");
        progressValue.removeAttribute("aria-valuemin");
        progressValue.removeAttribute("aria-valuemax");
        progressValue.removeAttribute("aria-valuenow");
        progressValue.style.removeProperty("width");
      } else if (progress) {
        progressValue.classList.remove("progress-bar-indeterminate");
        progressValue.removeAttribute("aria-valuemin");
        progressValue.removeAttribute("aria-valuemax");
        progressValue.removeAttribute("aria-valuenow");
        progressValue.style.removeProperty("width");
      }
      if (result) {
        var resultUrl = messageUrl(execution.href);
        card.setAttribute("href", resultUrl.pathname + resultUrl.search + resultUrl.hash);
      } else if (execution.inspector_href != null) {
        var url = messageUrl(execution.inspector_href);
        card.dataset.chatInspect = url.pathname + url.search + url.hash;
        card.disabled = false;
      }
      return card;
    }
    workspace.beeuiOpenExecutionInspector = function (detail, trigger) {
      var canvasRoot = canvasChat && canvasChat.closest("[data-canvas-workspace]");
      if (!detail || typeof detail.id !== "string" ||
          !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,159}$/.test(detail.id) ||
          typeof detail.title !== "string" || detail.title.length > 256 ||
          typeof detail.href !== "string" ||
          !workspace.isConnected || !canvasRoot ||
          canvasRoot.dataset.workspaceCaseId !== composer.args.case_id) return false;
      try {
        var href = messageUrl(detail.href);
        var prefix = (document.body.getAttribute("data-beeui-route-prefix") || "").replace(/\/$/, "");
        var params = href.searchParams;
        if (!href.pathname.startsWith(prefix + "/api/") ||
            !href.pathname.endsWith("/execution") ||
            params.getAll("case_id").length !== 1 ||
            params.get("case_id") !== composer.args.case_id ||
            params.getAll("run_id").length !== 1 ||
            !/^[A-Za-z][A-Za-z0-9_.-]{0,127}$/.test(params.get("run_id") || "") ||
            params.getAll("execution_id").length !== 1 ||
            !/^[A-Za-z][A-Za-z0-9_.-]{0,127}$/.test(params.get("execution_id") || "") ||
            params.getAll("lang").length !== 1 || !["en", "ru"].includes(params.get("lang"))) {
          return false;
        }
        inspection.open(detail.id, detail.title, href.href, trigger || null);
        return true;
      } catch (_) {
        return false;
      }
    };
    workspace.addEventListener("click", function (event) {
      var button = event.target.closest("[data-chat-inspect]");
      if (!button || button.disabled) return;
      var card = button.closest("[data-message-id]");
      inspection.open(card.dataset.messageId, card.querySelector("[data-execution-name]").textContent, button.dataset.chatInspect, button);
    });
    workspace.addEventListener("click", function (event) {
      var title = event.target.closest("[data-workspace-title-rename]");
      if (!title || !workspace.contains(title) || title.disabled) return;
      event.preventDefault();
      try {
        var action = JSON.parse(title.getAttribute("data-workspace-title-rename"));
        var chatRoot = workspace.querySelector("[data-beeui-chat]");
        if (chatRoot) chatRoot.dispatchEvent(new CustomEvent("beeuiworkspaceaction", { bubbles: true, detail: { action: action, trigger: title } }));
      } catch (_) {}
    });
    function openResultCard(card) {
      var modal = document.createElement("div"), dialog = document.createElement("div"), content = document.createElement("div");
      modal.className = "modal modal-blur fade";
      modal.tabIndex = -1;
      modal.setAttribute("aria-labelledby", workspace.id + "-result-title");
      dialog.className = "modal-dialog modal-xl modal-dialog-centered modal-dialog-scrollable";
      content.className = "modal-content";
      var header = document.createElement("div"), title = document.createElement("h3"), close = document.createElement("button"), body = document.createElement("div");
      header.className = "modal-header";
      title.className = "modal-title";
      title.id = workspace.id + "-result-title";
      title.textContent = card.querySelector("[data-execution-name]").textContent;
      close.type = "button";
      close.className = "btn-close";
      close.setAttribute("data-bs-dismiss", "modal");
      close.setAttribute("aria-label", labels.close || "Close");
      body.className = "modal-body p-0";
      body.textContent = labels.pending;
      header.append(title, close);
      content.append(header, body);
      dialog.append(content);
      modal.append(dialog);
      document.body.append(modal);
      var control = (window.tabler || window.bootstrap).Modal.getOrCreateInstance(modal);
      resultOpen = true;
      var request = new AbortController();
      var detailUrl;
      try { detailUrl = messageUrl(card.getAttribute("href") || ""); }
      catch (_) { detailUrl = null; }
      var deadline = setTimeout(function () { request.abort(); }, 10000);
      modal.addEventListener("hidden.bs.modal", function () {
        clearTimeout(deadline);
        request.abort();
        control.dispose();
        modal.remove();
        resultOpen = false;
        if (card.isConnected) card.focus();
        if (deferredRefresh) { var pending = deferredRefresh; deferredRefresh = null; pending(); }
      }, { once: true });
      control.show(card);
      function unavailable(reason) {
        var notice = document.createElement("p"), link = document.createElement("a");
        notice.className = "alert alert-warning m-3 mb-2";
        notice.setAttribute("role", "alert");
        notice.dataset.resultError = reason || "invalid_url";
        notice.textContent = labels.result_failed || labels.failed || "Result unavailable.";
        if (!detailUrl) { body.replaceChildren(notice); return; }
        link.className = "btn btn-outline-secondary ms-3 mb-3";
        link.href = detailUrl.href;
        link.textContent = labels.open_full_page || "Open full page";
        body.replaceChildren(notice, link);
      }
      function boundedMarkup(response) {
        var maximum = 1048576;
        var declared = Number(response.headers.get("content-length"));
        if (Number.isFinite(declared) && declared > maximum) throw new Error("response_too_large");
        if (!response.body) throw new Error("response_body_missing");
        var reader = response.body.getReader(), chunks = [], size = 0;
        return (async function () {
          try {
            while (true) {
              var chunk = await reader.read();
              if (chunk.done) break;
              size += chunk.value.byteLength;
              if (size > maximum) throw new Error("response_too_large");
              chunks.push(chunk.value);
            }
          } finally { await reader.cancel(); }
          var bytes = new Uint8Array(size), offset = 0;
          chunks.forEach(function (chunk) { bytes.set(chunk, offset); offset += chunk.byteLength; });
          return new TextDecoder().decode(bytes);
        })();
      }
      if (!detailUrl) { unavailable(); return; }
      fetch(detailUrl, {
        credentials: "same-origin", cache: "no-store", redirect: "error", signal: request.signal
      }).then(function (response) {
        if (!response.ok) throw new Error("http_" + response.status);
        if (!(response.headers.get("content-type") || "").toLowerCase().startsWith("text/html")) throw new Error("invalid_content_type");
        return boundedMarkup(response);
      }).then(function (markup) {
        var parsed = new DOMParser().parseFromString(markup, "text/html");
        var detail = parsed.querySelector(".beeui-detail-sections") || parsed.querySelector(".page-body");
        if (!detail) throw new Error("detail_missing");
        body.replaceChildren(detail.cloneNode(true));
      }).catch(function (error) {
        var reason = error.name === "AbortError" ? "request_aborted" : error.message;
        if (!/^(?:http_[1-5][0-9]{2}|response_too_large|response_body_missing|invalid_content_type|detail_missing|request_aborted)$/.test(reason)) reason = "request_failed";
        if (modal.isConnected) unavailable(reason);
      }).finally(function () {
        clearTimeout(deadline);
      });
    }
    workspace.addEventListener("click", function (event) {
      var card = event.target.closest(".beeui-result-card");
      if (!card || !workspace.contains(card) || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      openResultCard(card);
    });
    function focusExecution(root, id) {
      var card = Array.from(root.querySelectorAll("[data-chat-messages] [data-message-id]")).find(function (node) {
        return node.dataset.messageId === id;
      });
      var trigger = card && card.matches("[data-chat-inspect]:enabled, .beeui-result-card") && card;
      (trigger || root.querySelector(".beeui-chat-messages")).focus();
    }
    function refreshWorkspace(url, historyMode, focusId, replaceCanvas, preservedViewport) {
      var oldScroll = workspace.querySelector(".beeui-chat-messages");
      var oldViewport = preservedViewport || captureChatViewport(oldScroll);
      var targetUrl = new URL(url && url.href || url, window.location.href);
      var targetIsLatestPage = !targetUrl.searchParams.has("message_page");
      function canReplace() {
        if (!closeContextModal && !resultOpen && !inspection.active()) return true;
        deferredRefresh = function () { refreshWorkspace(url, historyMode, focusId, replaceCanvas); };
        setSubmitDisabled(false);
        return false;
      }
      if (!canReplace()) return;
      setSubmitDisabled(true);
      replacePageTabs((replaceCanvas && workspace.closest("[data-canvas-workspace]")) || workspace.closest("[data-beeui-page-tabs-surface]") || workspace, url, historyMode, function (replacement) {
        var values = {};
        if (form.isConnected) composer.fields.forEach(function (field) {
          var input = form.elements.namedItem(field.name);
          if (field.type !== "secret" && input) values[field.name] = input.value;
        });
        var next = replacement.matches("[data-beeui-chat]") ? replacement : replacement.querySelector("#" + workspace.id + "[data-beeui-chat]");
        var nextComposer = next && JSON.parse(next.getAttribute("data-composer"));
        if (nextComposer) nextComposer.fields.forEach(function (field) {
          var input = next.querySelector("[data-chat-composer]").elements.namedItem(field.name);
          if (field.type !== "secret" && Object.prototype.hasOwnProperty.call(values, field.name) && input) {
            input.value = values[field.name];
            if (field.widget === "dropdown") {
              next.querySelectorAll("[data-chat-select-option]").forEach(function (option) {
                if (option.getAttribute("data-chat-select-name") !== field.name) return;
                var active = option.getAttribute("data-chat-select-option") === input.value;
                option.classList.toggle("active", active); option.setAttribute("aria-checked", String(active));
                if (active) option.closest(".dropdown").querySelector("[data-chat-selected-label]").textContent = option.textContent;
              });
            }
          }
        });
        var nextScroll = next && next.querySelector(".beeui-chat-messages");
        var oldRoot = workspace.querySelector("[data-chat-messages]");
        var nextRoot = next && next.querySelector("[data-chat-messages]");
        var receivedNewMessage = false;
        if (next && nextComposer && nextComposer.args && nextRoot && oldRoot && historyMode !== "push" &&
            nextComposer.args.case_id === composer.args.case_id) {
          var oldMessageIds = new Set(Array.from(oldRoot.querySelectorAll(":scope > [data-message-id]"), function (node) {
            return node.dataset.messageId;
          }));
          receivedNewMessage = Array.from(nextRoot.querySelectorAll(":scope > [data-message-id]")).some(function (node) {
            return !oldMessageIds.has(node.dataset.messageId);
          });
          var refreshedMessages = Array.from(nextRoot.querySelectorAll(":scope > [data-message-id]"));
          if (targetIsLatestPage) {
            refreshedMessages.forEach(function (node) {
              if (!oldMessageIds.has(node.dataset.messageId)) unreadMessageIds.add(node.dataset.messageId);
            });
          }
          nextRoot.replaceChildren.apply(nextRoot, mergeMessageNodes(
            oldRoot,
            targetIsLatestPage
              ? refreshedMessages
              : refreshedMessages.filter(function (node) { return oldMessageIds.has(node.dataset.messageId); })
          ));
        }
        if (next && focusId) focusExecution(next, focusId);
        if (nextScroll) {
          if (historyMode === "push") nextScroll.scrollTop = 0;
          else {
            var restoreViewport = function () {
              if (!nextScroll.isConnected) return;
              if (targetIsLatestPage && oldViewport.nearEnd) nextScroll.scrollTop = nextScroll.scrollHeight;
              else restoreChatViewport(nextScroll, oldViewport, next, true);
            };
            requestAnimationFrame(function () {
              requestAnimationFrame(restoreViewport);
            });
            setTimeout(restoreViewport, 120);
          }
          var newMessages = next.querySelector("[data-chat-new-messages]");
          if (newMessages) {
            var wasUnread = !workspace.querySelector("[data-chat-new-messages]")?.hidden;
            var hasNewMessages = targetIsLatestPage && receivedNewMessage;
            newMessages.hidden = historyMode === "push" || (targetIsLatestPage && oldViewport.nearEnd) ||
              (!hasNewMessages && !wasUnread);
          }
        }
      }, canReplace);
    }
    function renderCanvasComposer(next) {
      if (!next || !next.args || !Array.isArray(next.chips) ||
          !Array.isArray(next.hints) || next.hints.length > 3 ||
          (next.menu && (!Array.isArray(next.menu.items) || next.menu.items.length > 6)) || next.chips.length > 32 ||
          typeof next.args.case_id !== "string" || typeof next.args.revision !== "string" ||
          typeof next.args.nonce !== "string") throw new Error("Invalid canvas controls");
      var chips = document.createDocumentFragment();
      next.chips.forEach(function (chip) {
        if (!chip || typeof chip.id !== "string" || typeof chip.label !== "string" || chip.label.length > 256) throw new Error("Invalid canvas chip");
        var badge = document.createElement("span");
        badge.className = "badge bg-secondary-lt text-wrap";
        badge.dataset.chipId = chip.id;
        badge.append(document.createTextNode(chip.label));
        [["edit", "ti-pencil"], ["remove", "ti-x"]].forEach(function (entry) {
          var action = chip[entry[0]];
          if (!action) return;
          var button = document.createElement("button"), icon = document.createElement("i");
          button.type = "button"; button.className = "btn btn-sm btn-icon";
          button.setAttribute("data-chat-action", JSON.stringify(action));
          button.setAttribute("aria-label", action.label); button.disabled = action.disabled;
          icon.className = "ti " + entry[1]; icon.setAttribute("aria-hidden", "true");
          button.append(icon); badge.append(button);
        });
        chips.append(badge);
      });
      var menuRoot = form.querySelector(".dropdown-menu[role=menu]");
      var entries = document.createDocumentFragment();
      (next.menu ? next.menu.items : []).forEach(function (item) {
        var button = document.createElement("button");
        button.type = "button"; button.className = "dropdown-item";
        button.setAttribute("role", "menuitem");
        if (typeof item === "string") { button.disabled = true; button.textContent = item; }
        else {
          if (!item || typeof item.id !== "string" || typeof item.label !== "string" || !item.action) throw new Error("Invalid canvas menu");
          button.dataset.chatMenu = item.id; button.disabled = item.action.disabled; button.textContent = item.label;
        }
        entries.append(button);
      });
      if (!menuRoot && next.menu) throw new Error("Canvas menu unavailable");
      workspace.querySelector("[data-chat-chips]").replaceChildren(chips);
      if (menuRoot) { menuRoot.replaceChildren(entries); menuRoot.closest(".dropdown").hidden = !next.menu; }
      var hint = workspace.querySelector("[data-chat-composer-hint]");
      if (hint) {
        hint.textContent = typeof next.hint === "string" ? next.hint : "";
        hint.hidden = !hint.textContent;
      }
      var hintRoot = workspace.querySelector("[data-canvas-chat-hints]");
      if (!hintRoot) throw new Error("Canvas hints unavailable");
      var hintButtons = document.createDocumentFragment();
      next.hints.forEach(function (item) {
        if (!item || typeof item.label !== "string" || !item.label.trim() || item.label.length > 80) throw new Error("Invalid canvas hint");
        var button = document.createElement("button");
        button.type = "button";
        button.className = "btn btn-sm btn-outline-secondary";
        button.textContent = item.label;
        if (item.kind === "chat" && typeof item.message === "string" && item.message.length <= 256) {
          button.dataset.canvasChatHint = item.message;
        } else if (item.kind === "panel" && ["overview", "network", "results", "terminal"].includes(item.panel)) {
          button.dataset.workspaceTool = item.panel;
          button.dataset.workspaceOpen = "";
        } else {
          throw new Error("Invalid canvas hint action");
        }
        hintButtons.append(button);
      });
      if (typeof next.hint_state !== "string" || !["empty", "discovery", "login_required", "login_refused", "authenticated", "partial", "finding_available"].includes(next.hint_state)) throw new Error("Invalid canvas hint state");
      hintRoot.dataset.hintState = next.hint_state;
      hintRoot.replaceChildren(hintButtons);
      composer = next;
      workspace.setAttribute("data-composer", JSON.stringify(next));
      var canvasWorkspace = workspace.closest("[data-canvas-workspace]");
      if (canvasWorkspace) {
        var previousCaseId = canvasWorkspace.dataset.workspaceCaseId;
        canvasWorkspace.dataset.workspaceCaseId = next.args.case_id;
        if (previousCaseId !== next.args.case_id) {
          deferredSummaryTimers.forEach(function (deferredTimer) {
            clearTimeout(deferredTimer);
          });
          deferredSummaryTimers.clear();
          deferredSummaryCaseId = next.args.case_id;
          releasedSummaryKeys.clear();
          latestCanvasProjection = null;
          waitingActionCaseId = null;
          waitingActionMessageId = null;
          waitingActionRunId = null;
          waitingActionLifecycleKey = null;
          waitingActionLifecycleSeen = false;
          graphEventFingerprint = "";
          graphEventInFlightFingerprint = "";
          graphEventDeferredFingerprint = "";
          graphSyncPending = null;
          graphSyncRevision += 1;
          if (graphController) graphController.abort();
          graphController = null;
          canvasWorkspace.dispatchEvent(new CustomEvent("beeuiworkspacecasechange"));
        }
      }
      setSubmitDisabled(false);
    }
    function canvasControlsHref(caseId) {
      if (composer.sync_href) {
        try {
          var synchronized = messageUrl(composer.sync_href);
          if (
            synchronized.searchParams.get("run_id") === caseId &&
            synchronized.searchParams.get("canvas") === "controls"
          ) {
            var currentPage = new URL(window.location.href).searchParams.get("message_page");
            if (currentPage !== null) synchronized.searchParams.set("message_page", currentPage);
            else synchronized.searchParams.delete("message_page");
            return synchronized.pathname + synchronized.search;
          }
        } catch (_) {}
      }
      var canvasWorkspace = workspace.closest("[data-canvas-workspace]");
      var url = messageUrl(canvasWorkspace && canvasWorkspace.dataset.workspaceStatusHref);
      url.searchParams.set("run_id", caseId);
      url.searchParams.set("lang", document.documentElement.lang === "ru" ? "ru" : "en");
      url.searchParams.set("canvas", "controls");
      var currentUrl = new URL(window.location.href);
      var messagePage = currentUrl.searchParams.get("message_page");
      if (messagePage !== null) url.searchParams.set("message_page", messagePage);
      else url.searchParams.delete("message_page");
      return url.pathname + url.search;
    }
    async function syncTerminalGraph(caseId, revision, pageContext, requestRevision, requestFingerprint) {
      graphController = new AbortController();
      var currentGraphController = graphController;
      var graphSection = canvasChat && canvasChat.closest("[data-canvas-workspace]") &&
        canvasChat.closest("[data-canvas-workspace]").querySelector("[data-graph-workspace]");
      var graphUrl = messageUrl(canvasControlsHref(caseId));
      graphUrl.searchParams.set("canvas", "graph");
      var delays = [100, 250, 500, 1000, 1500];
      var failure = "terminal_graph_unavailable";
      for (var attempt = 0; attempt < delays.length; attempt += 1) {
        var graphRequestController = new AbortController();
        var abortGraphRequest = function () { graphRequestController.abort(); };
        currentGraphController.signal.addEventListener("abort", abortGraphRequest, { once: true });
        var graphTimeout = window.setTimeout(function () { graphRequestController.abort(); }, 8000);
        try {
          var response = await fetch(graphUrl.pathname + graphUrl.search, {
            credentials: "same-origin", cache: "no-store", redirect: "error",
            signal: graphRequestController.signal
          });
          var envelope = await boundedJson(response);
          var data = envelope && envelope.data;
          var graph = data && data.presentation && data.presentation.canvas_graph;
          if (!response.ok || envelope.ok !== true || !graph) {
            var readError = new Error("Terminal Graph projection unavailable");
            readError.status = response.status;
            readError.code = envelope && envelope.error && envelope.error.code;
            throw readError;
          }
          if (!isCurrentPageContext(pageContext)) return false;
          if (requestRevision !== graphSyncRevision) return false;
          if (String(data.revision) !== String(revision)) {
            graphEventDeferredFingerprint = requestFingerprint;
            return false;
          }
          if (!graphSection || typeof graphSection.beeuiUpdateGraph !== "function") {
            if (graphSection) graphSection.beeuiPendingGraph = graph;
            graphEventDeferredFingerprint = requestFingerprint;
            return false;
          }
          graphSection.beeuiUpdateGraph(graph);
          if (graphSection.beeuiGraphFingerprint !== JSON.stringify(graph)) {
            failure = "terminal_graph_dom_mismatch";
            throw new Error("Terminal Graph DOM did not reconcile");
          }
          var graphStatus = graphSection.querySelector("[data-graph-runtime-status]");
          if (graphStatus) {
            graphStatus.hidden = true;
            delete graphStatus.dataset.graphFailure;
            graphStatus.textContent = "";
          }
          if (graphController === currentGraphController) graphController = null;
          return true;
        } catch (error) {
          if (graphController !== currentGraphController) return false;
          if (!isCurrentPageContext(pageContext)) return false;
          if (error && error.status === 409 && error.code === "case_updating") {
            graphEventDeferredFingerprint = requestFingerprint;
            return false;
          }
          if (requestRevision !== graphSyncRevision ||
              error && error.name === "AbortError") return false;
          if (attempt < delays.length - 1) {
            await new Promise(function (resolve) { setTimeout(resolve, delays[attempt]); });
          }
        } finally {
          clearTimeout(graphTimeout);
          currentGraphController.signal.removeEventListener("abort", abortGraphRequest);
        }
      }
      if (requestRevision !== graphSyncRevision) return false;
      var graphStatus = graphSection && graphSection.querySelector("[data-graph-runtime-status]");
      if (graphStatus) {
        graphStatus.hidden = false;
        graphStatus.dataset.graphFailure = failure;
        graphStatus.textContent = document.documentElement.lang === "ru"
          ? "Финальный граф не удалось синхронизировать. Повторите чтение сохранённого кейса."
          : "The final graph could not be synchronized. Retry reading the saved Case.";
      }
      if (graphController === currentGraphController) graphController = null;
      return false;
    }
    function syncGraphForProjection(caseId, revision, pageContext, projectedMessages) {
      var graphEvents = projectedMessages.filter(function (message) {
        return message && (message.type === "execution" || message.type === "result");
      }).map(function (message) {
        var detail = message.execution || message.result || {};
        return [
          message.id,
          message.sequence_revision,
          message.source,
          message.run_id,
          message.status,
          detail.tone
        ];
      });
      var nextFingerprint = JSON.stringify([String(revision), graphEvents]);
      var graphSection = canvasChat && canvasChat.closest("[data-canvas-workspace]") &&
        canvasChat.closest("[data-canvas-workspace]").querySelector("[data-graph-workspace]");
      if (!graphEvents.length || nextFingerprint === graphEventFingerprint ||
          nextFingerprint === graphEventInFlightFingerprint ||
          nextFingerprint === graphEventDeferredFingerprint ||
          !graphSection || typeof graphSection.beeuiUpdateGraph !== "function") return;
      graphEventDeferredFingerprint = "";
      graphEventInFlightFingerprint = nextFingerprint;
      var request = {
        caseId: caseId,
        revision: revision,
        pageContext: pageContext,
        fingerprint: nextFingerprint
      };
      if (graphSyncPromise) {
        graphSyncPending = request;
        graphSyncRevision += 1;
        return;
      }
      startGraphSync(request);
    }
    function startGraphSync(request) {
      var requestRevision = ++graphSyncRevision;
      var currentPromise = syncTerminalGraph(
        request.caseId,
        request.revision,
        request.pageContext,
        requestRevision,
        request.fingerprint
      ).then(function (applied) {
        if (requestRevision === graphSyncRevision && applied) {
          graphEventFingerprint = request.fingerprint;
          graphEventDeferredFingerprint = "";
        }
      }).catch(function () {}).finally(function () {
        if (graphSyncPromise !== currentPromise) return;
        graphSyncPromise = null;
        if (graphSyncPending) {
          var pending = graphSyncPending;
          graphSyncPending = null;
          startGraphSync(pending);
        } else {
          graphEventInFlightFingerprint = "";
        }
      });
      graphSyncPromise = currentPromise;
    }
    function capturePageContext(caseId) {
      var url = new URL(window.location.href);
      return {
        revision: pageTabState.version,
        caseId: caseId,
        currentCaseId: composer.args.case_id,
        pageCaseId: url.searchParams.get("run_id"),
        messagePage: url.searchParams.get("message_page")
      };
    }
    function isCurrentPageContext(context) {
      if (!context || disposed || !workspace.isConnected ||
          pageTabState.version !== context.revision ||
          ![context.currentCaseId, context.caseId].includes(composer.args.case_id)) return false;
      var url = new URL(window.location.href);
      return [context.pageCaseId, context.caseId].includes(url.searchParams.get("run_id")) &&
        url.searchParams.get("message_page") === context.messagePage;
    }
    async function readCanvasControls(caseId) {
      var pageContext = capturePageContext(caseId);
      var projectionUrl = messageUrl(canvasControlsHref(caseId));
      var start = performance.now();
      var response;
      var envelope;
      var delays = [100, 250, 500, 1000, 1500];
      for (var attempt = 0; attempt < 5; attempt += 1) {
        try {
          response = await fetch(projectionUrl, { credentials: "same-origin", cache: "no-store", redirect: "error" });
          envelope = await boundedJson(response);
          if (response.ok && envelope.ok === true && envelope.data && envelope.data.presentation) break;
          var readFailure = new Error("Canvas controls unavailable");
          readFailure.status = response.status;
          readFailure.code = envelope && envelope.error && envelope.error.code;
          throw readFailure;
        } catch (readError) {
          if (!isCurrentPageContext(pageContext)) {
            var stale = new Error("Stale canvas controls");
            stale.code = "stale_canvas_controls";
            throw stale;
          }
          var transient = !readError.status || readError.status >= 500 ||
            readError.status === 409 && readError.code === "case_updating";
          if (!transient || attempt === 4) {
            var exhausted = new Error("Saved Case read unavailable");
            exhausted.status = readError.status;
            exhausted.code = readError.status === 409
              ? "case_updating"
              : "canvas_read_unavailable";
            exhausted.diagnosticCode = readError.diagnosticCode || readError.code || exhausted.code;
            throw exhausted;
          }
          await new Promise(function (resolve) { setTimeout(resolve, delays[attempt]); });
        }
      }
      var received = performance.now();
      if (!isCurrentPageContext(pageContext)) {
        var staleResponse = new Error("Stale canvas controls");
        staleResponse.code = "stale_canvas_controls";
        throw staleResponse;
      }
      var next = envelope.data.presentation.canvas_composer;
      if (!next || next.args.case_id !== caseId || next.args.revision !== String(envelope.data.revision)) {
        var staleProjection = new Error("Stale canvas controls");
        staleProjection.code = "stale_canvas_controls";
        throw staleProjection;
      }
      renderCanvasComposer(next);
      var visiblePage = new URL(window.location.href).searchParams.get("message_page");
      if (visiblePage === null && Array.isArray(envelope.data.presentation.messages)) {
        renderContext(envelope.data.presentation.context);
        var projectedMessages = envelope.data.presentation.messages;
        if (waitingActionCaseId === caseId && !waitingActionRunId) {
          var actionExecution = projectedMessages.find(function (message) {
            return message && message.type === "execution" &&
              ((waitingActionMessageId && message.source_message_id === waitingActionMessageId) ||
               (waitingActionRunId && message.run_id === waitingActionRunId));
          });
          if (!waitingActionRunId && actionExecution && typeof actionExecution.run_id === "string") {
            waitingActionRunId = actionExecution.run_id;
          }
        }
        renderMessages(
          projectedMessages,
          true,
          envelope.data.presentation.message_count
        );
        latestCanvasProjection = {
          caseId: caseId,
          messages: projectedMessages,
          messageCount: envelope.data.presentation.message_count
        };
        renderMessagePagination(envelope.data.presentation.message_pagination);
        workspace.querySelector("[data-chat-state]").textContent = envelope.data.presentation.state;
        setCanvasWaiting(
          waitingActionCaseId === caseId || !envelope.data.presentation.complete
            ? "processing"
            : ""
        );
      } else if (visiblePage !== null && Number.isInteger(envelope.data.presentation.message_count) &&
          envelope.data.presentation.message_count > Number(workspace.dataset.chatMessageCount || 0)) {
        var unreadMessages = workspace.querySelector("[data-chat-new-messages]");
        if (unreadMessages) unreadMessages.hidden = false;
      }
      if (notice.dataset.canvasSyncError === "true") {
        notice.textContent = "";
        delete notice.dataset.canvasSyncError;
        delete notice.dataset.canvasSyncDiagnostic;
      }
      var canvasRoot = workspace.closest("[data-canvas-workspace]");
      var caseTitle = canvasRoot && canvasRoot.querySelector("[data-workspace-case-title]");
      var projectedHeader = envelope.data.presentation.canvas_header;
      if (caseTitle && projectedHeader && canvasRoot.beeuiRefreshCaseHeader &&
          (caseTitle.textContent.trim() !== projectedHeader.title ||
           caseTitle.dataset.workspaceTitleVersion !== projectedHeader.version ||
           caseTitle.disabled !== (projectedHeader.rename.disabled === true))) {
        canvasRoot.beeuiRefreshCaseHeader(projectedHeader);
      }
      var nextRefresh = envelope.data.presentation.canvas_refresh;
      var projectedMessages = envelope.data.presentation.messages || [];
      if (sqliApprovalInFlight && awaitingSqlApprovalRunId && projectedMessages.some(function (message) {
        return message && (
          message.kind === "execution" && message.execution &&
          message.execution.kind === "verification" &&
          (message.source === awaitingSqlApprovalRunId || message.run_id === awaitingSqlApprovalRunId) ||
          ["refused", "publication_error"].includes(message.type) &&
          message.source === awaitingSqlApprovalRunId);
      })) {
        sqliApprovalInFlight = false;
        sqliApprovalActionRunId = null;
      }
      syncGraphForProjection(caseId, envelope.data.revision, pageContext, projectedMessages);
      var continuationResultVisible = awaitingSqlApprovalRunId && projectedMessages.some(function (message) {
        return message && message.kind === "result" && message.terminal === true &&
          (message.source === awaitingSqlApprovalRunId || message.run_id === awaitingSqlApprovalRunId);
      });
      var continuationTerminalVisible = awaitingSqlApprovalRunId && projectedMessages.some(function (message) {
        return message && ["investigation", "refused", "publication_error"].includes(message.type) &&
          message.source === awaitingSqlApprovalRunId;
      });
      if (continuationTerminalVisible &&
          (continuationResultVisible || projectedMessages.some(function (message) {
            return message && ["refused", "publication_error"].includes(message.type) &&
              message.source === awaitingSqlApprovalRunId;
          }))) awaitingSqlApprovalRunId = null;
      if ((awaitingSqlApprovalRunId || sqliApprovalInFlight) && !nextRefresh) {
        nextRefresh = {
          href: canvasControlsHref(caseId),
          interval_ms: 250,
          max_attempts: 300
        };
      }
      if (acceptedSqlApprovalCaseId === caseId && envelope.data.presentation.complete === true &&
          projectedMessages.some(function (message) {
            return message && message.type === "investigation" && message.source === acceptedSqlApprovalRunId;
          })) {
        acceptedSqlApprovalCaseId = null;
        acceptedSqlApprovalRunId = null;
      }
      setPolling(nextRefresh);
      if (performance.measure) {
        performance.measure("beeui.canvas.projection", { start: start, end: received });
        performance.measure("beeui.canvas.dom", { start: received, end: performance.now() });
      }
      return envelope;
    }
    async function syncCanvasControls(caseId) {
      beginControlsSync();
      setSubmitDisabled(true);
      try {
        return await readCanvasControls(caseId);
      } finally {
        endControlsSync();
        if (!disposed && workspace.isConnected) setSubmitDisabled(false);
      }
    }
    workspace.beeuiSyncCanvasControls = syncCanvasControls;
    function setPolling(next) {
      var nextRefresh = next && typeof next.href === "string" && Number.isInteger(next.interval_ms) &&
        Number.isInteger(next.max_attempts) && next.interval_ms >= 250 && next.max_attempts > 0
        ? next : null;
      if (refresh && nextRefresh && refresh.href === nextRefresh.href &&
          refresh.interval_ms === nextRefresh.interval_ms && refresh.max_attempts === nextRefresh.max_attempts &&
          !terminal && attempts < refresh.max_attempts && !controller.signal.aborted) return;
      pollGeneration += 1;
      clearTimeout(timer);
      controller.abort();
      controller = new AbortController();
      refresh = nextRefresh;
      attempts = 0;
      failures = 0;
      terminal = !refresh;
      if (refresh && !disposed) poll(pollGeneration);
      else setCanvasWaiting("");
    }
    function isCaseUpdatingRead(error) {
      return Boolean(error && error.code === "case_updating");
    }
    function actionResult(action, response, preserveDraft, trigger) {
      if (response.ok !== true) throw new Error("Action refused");
      if (action.result_field) {
        var resultValue = response.data && response.data[action.result_field];
        if (typeof action.result_field !== "string" || !/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(action.result_field) || typeof resultValue !== "string" || !resultValue || resultValue.length > 4096) throw new Error("Invalid one-time result");
        var resultTrigger = null;
        var resultCard = null;
        var canvasRoot = workspace.closest("[data-canvas-workspace]");
        if (canvasRoot && canvasRoot.dataset.workspaceCaseId !== action.args.case_id) throw new Error("Case changed");
        var messagesRoot = workspace.querySelector("[data-chat-messages]");
        if (action.action_id === "beescan_idor_result_reveal" && messagesRoot && messagesRoot.isConnected) {
          if (typeof action.result_message_id === "string" && action.result_message_id) {
            resultCard = Array.from(messagesRoot.querySelectorAll(":scope > [data-message-id]")).find(function (node) {
              return node.dataset.messageId === action.result_message_id;
            }) || null;
          }
          if (!resultCard && trigger && trigger.isConnected && workspace.contains(trigger) && messagesRoot.contains(trigger)) {
            resultTrigger = trigger;
            resultCard = trigger.closest("[data-message-id]");
          }
          if (!resultCard) {
            resultTrigger = Array.from(messagesRoot.querySelectorAll("[data-chat-message-action]")).find(function (button) {
            try {
              var candidate = JSON.parse(button.getAttribute("data-chat-action"));
              return candidate.action_id === action.action_id && candidate.args.run_id === action.args.run_id &&
                candidate.args.finding_id === action.args.finding_id && candidate.args.case_id === action.args.case_id;
            } catch (_) { return false; }
          });
            resultCard = resultTrigger && resultTrigger.closest("[data-message-id]");
          }
          if (resultCard && !resultTrigger) {
            resultTrigger = Array.from(resultCard.querySelectorAll("[data-chat-message-action]")).find(function (button) {
              try {
                var candidate = JSON.parse(button.getAttribute("data-chat-action"));
                return candidate.action_id === action.action_id && candidate.args.run_id === action.args.run_id &&
                  candidate.args.finding_id === action.args.finding_id && candidate.args.case_id === action.args.case_id;
              } catch (_) { return false; }
            }) || null;
          }
        } else if (trigger && trigger.isConnected && workspace.contains(trigger)) {
          resultTrigger = trigger;
          resultCard = trigger.closest("[data-message-id]");
        }
        if (!resultCard) throw new Error("One-time result card unavailable");
        var previousResult = resultCard.querySelector("[data-one-time-result]");
        if (previousResult) {
          var previousOutput = previousResult.querySelector("output");
          if (previousOutput) previousOutput.textContent = "";
          previousResult.remove();
        }
        var resultBlock = document.createElement("section");
        resultBlock.className = "beeui-one-time-result p-3 mt-2 border rounded";
        resultBlock.dataset.oneTimeResult = "";
        var isIdorReveal = action.action_id === "beescan_idor_result_reveal";
        var isRussian = document.documentElement.lang.toLowerCase().indexOf("ru") === 0;
        resultBlock.setAttribute("aria-label", isIdorReveal
          ? (isRussian ? "Результат исследования" : "Investigation result")
          : action.result_label || action.label || "One-time result");
        var resultHeading = document.createElement("h2");
        resultHeading.className = "h4";
        resultHeading.textContent = isIdorReveal
          ? (isRussian ? "Результат исследования" : "Investigation result")
          : action.result_label || action.label || "One-time result";
        if (isIdorReveal) {
          var findingLine = document.createElement("p");
          findingLine.textContent = isRussian ? "Находка: IDOR — CANDIDATE." : "Finding: IDOR — CANDIDATE.";
          var userLine = document.createElement("p");
          userLine.textContent = (isRussian ? "Пользователь: " : "User: ") +
            (typeof action.result_principal === "string" ? action.result_principal : "—") + ".";
          var keyLabel = document.createElement("p");
          keyLabel.textContent = isRussian ? "API key:" : "API key:";
          resultBlock.append(resultHeading, findingLine, userLine, keyLabel);
        }
        var resultOutput = document.createElement("output");
        resultOutput.className = "d-block user-select-all text-break mb-3";
        resultOutput.tabIndex = 0;
        resultOutput.textContent = resultValue;
        var answerLabel = null;
        var answerOutput = null;
        if (isIdorReveal) {
          answerLabel = document.createElement("p");
          answerLabel.textContent = isRussian ? "Ответ для Submit solution:" : "Answer for Submit solution:";
          answerOutput = document.createElement("output");
          answerOutput.className = "d-block user-select-all text-break mb-3";
          answerOutput.tabIndex = 0;
          answerOutput.textContent = resultValue;
        }
        var resultInstruction = document.createElement("p");
        resultInstruction.className = "small text-secondary";
        resultInstruction.textContent = isRussian
          ? (isIdorReveal
            ? "Статус лаборатории: не подтверждена. Значение не сохраняется и будет показано только один раз."
            : "Скопируйте значение сейчас. Оно не сохраняется и будет показано только один раз.")
          : (isIdorReveal
            ? "Lab status: not confirmed. The value is not saved and is shown only once."
            : "Copy the value now. It is not saved and is shown only once.");
        var resultCopy = document.createElement("button");
        resultCopy.type = "button";
        resultCopy.className = "btn btn-outline-secondary me-2";
        resultCopy.textContent = isIdorReveal
          ? (isRussian ? "Копировать ответ" : "Copy answer")
          : (isRussian ? "Копировать" : "Copy");
        resultCopy.addEventListener("click", async function () {
          try {
            if (!navigator.clipboard || typeof navigator.clipboard.writeText !== "function") throw new Error("clipboard_unavailable");
            await navigator.clipboard.writeText(resultValue);
            resultCopy.textContent = document.documentElement.lang.toLowerCase().indexOf("ru") === 0 ? "Скопировано" : "Copied";
          } catch (_) {
            resultInstruction.textContent = isRussian
              ? "Автокопирование недоступно. Выделите ответ и скопируйте его сейчас."
              : "Copy is unavailable. Select the value and copy it now.";
            var selection = window.getSelection();
            var range = document.createRange();
            range.selectNodeContents(answerOutput || resultOutput);
            selection.removeAllRanges();
            selection.addRange(range);
          }
        });
        var resultClose = document.createElement("button");
        resultClose.type = "button";
        resultClose.className = "btn btn-primary";
        resultClose.textContent = isRussian ? "Закрыть" : "Close";
        resultClose.addEventListener("click", function () {
          resultOutput.textContent = "";
          if (answerOutput) answerOutput.textContent = "";
          resultBlock.remove();
        });
        resultBlock.append(resultInstruction, resultOutput);
        if (answerLabel && answerOutput) resultBlock.append(answerLabel, answerOutput);
        resultBlock.append(resultCopy, resultClose);
        resultCard.appendChild(resultBlock);
        resultOutput.focus({ preventScroll: true });
        if (isIdorReveal) {
          var chatScroll = workspace.querySelector(".beeui-chat-messages");
          if (chatScroll) chatScroll.scrollTop = chatScroll.scrollHeight;
          resultBlock.scrollIntoView({ block: "nearest" });
        }
        if (resultTrigger && resultTrigger.hasAttribute("data-chat-message-action")) {
          resultTrigger.disabled = true;
          resultTrigger.textContent = document.documentElement.lang.toLowerCase().indexOf("ru") === 0
            ? "API key показан один раз · использовано"
            : "API key displayed once · used";
        }
        return;
      }
      var url = new URL(window.location.href);
      if (action.redirect) {
        url = safeUrl(action.redirect);
        preserveDraft = preserveDraft && url.href === window.location.href;
      } else if (action.navigate) {
        var value = response.data && response.data[action.navigate.result_key];
        if (typeof value !== "string" || !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/.test(value)) throw new Error("Invalid identity");
        url = safeUrl(action.navigate.href);
        url.searchParams.set(action.navigate.param, value);
      }
      var caseId = response.data && response.data.case_id;
      var sameControlledCase = canvasChat && action.args &&
        typeof action.args.case_id === "string" &&
        (!caseId || action.args.case_id === caseId);
      if (sameControlledCase && !caseId) caseId = action.args.case_id;
      if (canvasChat && caseId && (action.navigate || sameControlledCase)) {
        var changedCase = action.navigate &&
          action.args[action.navigate.result_key] !== caseId;
        if (changedCase) {
          refreshWorkspace(url, "push");
          return;
        }
        beginControlsSync(); setSubmitDisabled(true);
        return syncCanvasControls(caseId).then(function () {
          if (action.action_id === "beescan_access" &&
              response.data && response.data.continued === true) {
            var settleAccessContinuation = function (attempt) {
              if (disposed || !workspace.isConnected || composer.args.case_id !== caseId) {
                endControlsSync();
                return;
              }
              setTimeout(function () {
                syncCanvasControls(caseId).then(function (envelope) {
                  var projection = envelope.data.presentation;
                  var hasSession = projection.canvas_composer.chips.some(function (chip) {
                    return chip.id === "cookie" || chip.id === "bearer";
                  });
                  if (hasSession) {
                    endControlsSync();
                    setSubmitDisabled(false);
                  } else if (projection.canvas_refresh) {
                    endControlsSync();
                    setSubmitDisabled(false);
                  } else if (attempt < 19) {
                    settleAccessContinuation(attempt + 1);
                  } else {
                    var unavailable = new Error("Login continuation was not published");
                    unavailable.code = "case_read_unavailable";
                    offerReadRetry(unavailable, function () { return syncCanvasControls(caseId); });
                    endControlsSync();
                    setSubmitDisabled(false);
                  }
                }).catch(function () {
                  if (attempt < 19) settleAccessContinuation(attempt + 1);
                  else {
                    var unavailable = new Error("Login continuation was not published");
                    unavailable.code = "case_read_unavailable";
                    offerReadRetry(unavailable, function () { return syncCanvasControls(caseId); });
                    endControlsSync();
                    setSubmitDisabled(false);
                  }
                });
              }, 500);
            };
            settleAccessContinuation(0);
            return;
          }
          endControlsSync();
          if (!disposed && workspace.isConnected) setSubmitDisabled(false);
        }).catch(function (error) {
          if (!error || error.code !== "stale_canvas_controls") {
            offerReadRetry(error, function () { return syncCanvasControls(caseId); });
          }
          endControlsSync();
          if (!disposed && workspace.isConnected) setSubmitDisabled(false);
        });
      }
      if (preserveDraft) refreshWorkspace(url, "replace");
      else window.location.assign(url.href);
    }
    function contextAction(action, kind, trigger, controlsCurrent) {
      if (!action || action.disabled || disposed || closeContextModal || syncingControls) return;
      function matchingControl(candidate, original) {
        if (!candidate || candidate.action_id !== original.action_id || !candidate.args || !original.args) return false;
        if (original.action_id === "beescan_access") {
          var originalContinues = original.args.continue === true || original.args.continue === "true";
          var candidateContinues = candidate.args.continue === true || candidate.args.continue === "true";
          return candidate.args.case_id === original.args.case_id &&
            originalContinues === candidateContinues &&
            (!originalContinues || candidate.args.source_run_id === original.args.source_run_id) &&
            JSON.stringify((candidate.fields || []).map(function (field) { return field.name; })) ===
            JSON.stringify((original.fields || []).map(function (field) { return field.name; }));
        }
        return Object.keys(original.args).filter(function (key) { return key !== "nonce" && key !== "revision"; }).every(function (key) {
          return candidate.args[key] === original.args[key];
        }) && JSON.stringify((candidate.fields || []).map(function (field) { return field.name; })) ===
          JSON.stringify((original.fields || []).map(function (field) { return field.name; }));
      }
      function currentControl(original) {
        var controls = (composer.menu ? composer.menu.items : []).map(function (item) { return item.action; });
        composer.chips.forEach(function (chip) { controls.push(chip.edit, chip.remove); });
        return controls.find(function (item) { return matchingControl(item, original); });
      }
      function unavailableAccessMessage(original) {
        if (original.args.continue === true || original.args.continue === "true") {
          return document.documentElement.lang.toLowerCase().indexOf("ru") === 0
            ? "Автоматическое продолжение сейчас недоступно. Доступ не отправлен. Проверьте актуальное разрешение или начните новый разрешённый Discovery."
            : "Automatic continuation is unavailable now. Access was not submitted. Check the current authorization or start a new authorized Discovery.";
        }
        return document.documentElement.lang.toLowerCase().indexOf("ru") === 0
          ? "Действие доступа изменилось. Данные не отправлены. Проверьте текущие controls и подтвердите актуальное действие."
          : "The Test Access action changed. No data was submitted. Review the current controls and confirm the current action.";
      }
      var accessCaseId = canvasChat && action.action_id === "beescan_access" && action.args && action.args.case_id;
      var controlled = accessCaseId || canvasChat && action.args && action.args.case_id && !!currentControl(action);
      if (accessCaseId && controlsCurrent !== true) {
        var accessCanvas = workspace.closest("[data-canvas-workspace]");
        if (!accessCanvas || accessCanvas.dataset.workspaceCaseId !== accessCaseId) {
          notice.textContent = document.documentElement.lang.toLowerCase().indexOf("ru") === 0
            ? "Кейс изменился. Действие доступа не отправлено."
            : "The Case changed. The access action was not submitted.";
          return;
        }
        beginControlsSync();
        setSubmitDisabled(true);
        syncCanvasControls(accessCaseId).then(function () {
          var freshAccess = currentControl(action);
          endControlsSync();
          setSubmitDisabled(false);
          if (!freshAccess || freshAccess.disabled) {
            notice.textContent = unavailableAccessMessage(action);
            return;
          }
          contextAction(freshAccess, kind, trigger, true);
        }).catch(function () {
          endControlsSync();
          setSubmitDisabled(false);
          notice.textContent = document.documentElement.lang.toLowerCase().indexOf("ru") === 0
            ? "Не удалось проверить текущее разрешённое действие. Данные не отправлены."
            : "The current authorized action could not be checked. No data was submitted.";
        });
        return;
      }
      if (kind === "action" && action.action_id === "beescan_sqli_approval" && !action.fields.length) {
        if (sqliApprovalInFlight) return;
        sqliApprovalInFlight = true;
        var approvalCaseId = action.args.case_id;
        sqliApprovalActionRunId = action.args.run_id;
        var approvalCanvasRoot = canvasChat && canvasChat.closest("[data-canvas-workspace]");
        var approvalPostStarted = false;
        var approvalAcknowledged = false;
        var approvalRefused = false;
        var approvalButtons = [];
        notice.className = "";
        notice.removeAttribute("role");
        notice.textContent = "";
        workspace.querySelectorAll("[data-chat-action]").forEach(function (button) {
          try {
            var candidate = JSON.parse(button.getAttribute("data-chat-action"));
            if (candidate.action_id === action.action_id && candidate.args.case_id === approvalCaseId) {
              approvalButtons.push(button);
              button.disabled = true;
            }
          } catch (_) {}
        });
        waitingActionCaseId = approvalCaseId;
        waitingActionMessageId = null;
        waitingActionRunId = null;
        waitingActionLifecycleKey = null;
        waitingActionLifecycleSeen = false;
        setCanvasWaiting("sending");
        (async function () {
          try {
            if (!canvasChat || !approvalCaseId || composer.args.case_id !== approvalCaseId) {
              throw new Error("Case changed");
            }
            var approvalEnvelope = await syncCanvasControls(approvalCaseId);
            if (composer.args.case_id !== approvalCaseId ||
                !approvalCanvasRoot || approvalCanvasRoot.dataset.workspaceCaseId !== approvalCaseId) {
              throw new Error("Case changed");
            }
            var approvalMessages = approvalEnvelope.data.presentation.messages;
            var projectedApprovals = Array.isArray(approvalMessages)
              ? approvalMessages.flatMap(function (message) {
                return Array.isArray(message.actions) ? message.actions : [];
              }).filter(function (candidate) {
                return candidate.action_id === "beescan_sqli_approval" &&
                  candidate.disabled === false &&
                  candidate.args &&
                  candidate.args.case_id === approvalCaseId &&
                  candidate.args.run_id === action.args.run_id &&
                  candidate.args.decision === action.args.decision &&
                  candidate.args.revision === String(approvalEnvelope.data.revision);
              })
              : [];
            var expiredApproval = Array.isArray(approvalMessages)
              ? approvalMessages.flatMap(function (message) {
                return Array.isArray(message.actions) ? message.actions : [];
              }).find(function (candidate) {
                return candidate.action_id === "beescan_sqli_approval" &&
                  candidate.disabled === true &&
                  candidate.args &&
                  candidate.args.case_id === approvalCaseId &&
                  candidate.args.run_id === action.args.run_id &&
                  candidate.args.decision === action.args.decision &&
                  /expired|истек/i.test(candidate.label || "");
              })
              : null;
            if (expiredApproval) {
              waitingActionCaseId = null;
              notice.className = "alert alert-warning mt-2";
              notice.setAttribute("role", "status");
              notice.textContent = document.documentElement.lang.toLowerCase().indexOf("ru") === 0
                ? "Срок разрешения SQLi истёк. Продолжите исследование в текущем Case для нового разрешения."
                : "The SQLi approval expired. Continue the investigation in this Case to request a new approval.";
              return;
            }
            if (projectedApprovals.length !== 1) {
              var changedApproval = new Error("SQLi approval action changed");
              changedApproval.code = "case_conflict";
              throw changedApproval;
            }
            var freshApproval = projectedApprovals[0];
            approvalButtons = [];
            workspace.querySelectorAll("[data-chat-action]").forEach(function (button) {
              try {
                var candidate = JSON.parse(button.getAttribute("data-chat-action"));
                if (candidate.action_id === "beescan_sqli_approval" &&
                    candidate.args.case_id === approvalCaseId &&
                    candidate.args.run_id === action.args.run_id &&
                    candidate.args.decision === action.args.decision) {
                  approvalButtons.push(button);
                  button.disabled = true;
                }
              } catch (_) {}
            });
            var response = await requestBoundedAction(
              "execute",
              { action_id: freshApproval.action_id, payload: freshApproval.args },
              document.documentElement.lang,
              function () {
                approvalPostStarted = true;
                setCanvasWaiting("processing");
                setPolling({
                  href: canvasControlsHref(approvalCaseId),
                  interval_ms: 250,
                  max_attempts: 300
                });
              }
            );
            if (response.ok !== true) {
              var refusal = new Error((response.error || {}).message || "Action refused");
              refusal.code = (response.error || {}).code;
              approvalRefused = true;
              throw refusal;
            }
            if (disposed) return;
            approvalAcknowledged = true;
            acceptedSqlApprovalCaseId = approvalCaseId;
            acceptedSqlApprovalRunId = response.data && typeof response.data.run_id === "string"
              ? response.data.run_id
              : null;
            waitingActionCaseId = approvalCaseId;
            waitingActionMessageId = null;
            waitingActionRunId = acceptedSqlApprovalRunId;
            waitingActionLifecycleKey = null;
            waitingActionLifecycleSeen = false;
            awaitingSqlApprovalRunId = response.data && typeof response.data.run_id === "string"
              ? response.data.run_id
              : null;
            notice.textContent = "";
            setCanvasWaiting("processing");
            setPolling({
              href: canvasControlsHref(approvalCaseId),
              interval_ms: 250,
              max_attempts: 300
            });
          } catch (error) {
            if (disposed) return;
            if (isCaseUpdatingRead(error)) {
              notice.textContent = "";
              if (approvalAcknowledged) {
                setPolling({
                  href: canvasControlsHref(approvalCaseId),
                  interval_ms: 250,
                  max_attempts: 300
                });
              } else {
                if (approvalPostStarted) {
                  sqliApprovalInFlight = false;
                  sqliApprovalActionRunId = null;
                }
                setPolling(null);
                waitingActionCaseId = null;
                waitingActionMessageId = null;
                waitingActionRunId = null;
                setCanvasWaiting("");
                refreshWorkspace(new URL(window.location.href), "replace", null, false, {
                  top: 0,
                  nearEnd: true,
                  anchor: null
                });
              }
              return;
            }
            if (approvalRefused && error && error.status === 409) {
              sqliApprovalInFlight = false;
              sqliApprovalActionRunId = null;
              setPolling(null);
              offerReadRetry(
                error,
                function () { return syncCanvasControls(approvalCaseId); },
                document.documentElement.lang.toLowerCase().indexOf("ru") === 0
                  ? "Сервер отклонил Allow при обновлении Case. Повторите чтение; Allow не будет отправлен снова."
                  : "The server refused Allow while updating the Case. Retry reading; Allow will not be sent again."
              );
              return;
            }
            var retryableApprovalRead = !Number.isInteger(error && error.status) ||
              error.status >= 500 || error.status === 409 && error.code === "case_updating";
            if (approvalAcknowledged && retryableApprovalRead) {
              notice.textContent = "";
              setPolling({
                href: canvasControlsHref(approvalCaseId),
                interval_ms: 250,
                max_attempts: 300
              });
              return;
            }
            if (!approvalRefused && approvalPostStarted && retryableApprovalRead) {
              waitingActionCaseId = approvalCaseId;
              waitingActionRunId = null;
              setCanvasWaiting("processing");
              offerReadRetry(
                error,
                function () { return syncCanvasControls(approvalCaseId); },
                document.documentElement.lang.toLowerCase().indexOf("ru") === 0
                  ? approvalAcknowledged
                    ? "Разрешение принято. Case ещё обновляется; повторите только чтение, без повторного Allow."
                    : "Ответ разрешения не подтверждён. Повторите только чтение; Allow не будет отправлен снова."
                  : approvalAcknowledged
                    ? "Approval was accepted. The Case is still updating; retry reading only, without another Allow."
                    : "The approval response is unconfirmed. Retry reading only; Allow will not be sent again."
              );
            } else {
              sqliApprovalInFlight = false;
              sqliApprovalActionRunId = null;
              setPolling(null);
              waitingActionCaseId = null;
              waitingActionMessageId = null;
              waitingActionRunId = null;
              setCanvasWaiting("");
              notice.className = "alert alert-danger mt-2";
              notice.setAttribute("role", "alert");
              notice.textContent = actionFailure(error);
              try { await syncCanvasControls(approvalCaseId); } catch (_) {}
              var refreshedApproval = currentControl(action);
              approvalButtons.forEach(function (button) {
                if (!button.isConnected) return;
                if (refreshedApproval && !refreshedApproval.disabled) {
                  button.setAttribute("data-chat-action", JSON.stringify(refreshedApproval));
                  button.disabled = false;
                }
              });
            }
          } finally {
            if (!approvalPostStarted || approvalRefused) {
              sqliApprovalInFlight = false;
              sqliApprovalActionRunId = null;
            }
          }
        })();
        return;
      }
      var container = workspace.querySelector("[data-chat-forms]");
      container.replaceChildren();
      if (kind === "file") {
        var picker = document.createElement("input");
        picker.type = "file"; picker.multiple = true; picker.className = "visually-hidden";
        picker.setAttribute("aria-label", action.label);
        container.append(picker);
        picker.addEventListener("change", async function () {
          var files = Array.from(picker.files || []);
          if (!files.length) return;
          if (files.length > 8 || files.some(function (file) { return file.size > 2097152; })) { notice.textContent = labels.failed; picker.value = ""; return; }
          picker.disabled = true;
          try {
            var data = new FormData();
            data.append("action_id", action.action_id);
            data.append("payload", JSON.stringify(action.args));
            files.forEach(function (file) { data.append("files", file); });
            var csrfResponse = await fetch(csrfPath(), { credentials: "same-origin", redirect: "error", signal: controller.signal });
            var csrf = await boundedJson(csrfResponse);
            var response = await fetch(actionApiPath("upload"), { method: "POST", credentials: "same-origin", redirect: "error", signal: controller.signal, headers: { "X-CSRF-Token": (csrf.data || {}).csrf_token || "" }, body: data });
          actionResult(action, await boundedJson(response), true, trigger);
          } catch (_) { notice.textContent = labels.failed; }
          finally { picker.value = ""; picker.disabled = false; }
        });
        picker.click();
        return;
      }
      var modal = document.createElement("div"), dialog = document.createElement("div");
      modal.className = "modal modal-blur"; modal.tabIndex = -1;
      modal.setAttribute("aria-labelledby", workspace.id + "-context-title");
      dialog.className = "modal-dialog modal-dialog-centered modal-dialog-scrollable";
      var contextForm = document.createElement("form");
      contextForm.className = "modal-content";
      var heading = document.createElement("h3"), body = document.createElement("div"), footer = document.createElement("div");
      heading.className = "modal-title"; heading.id = workspace.id + "-context-title"; heading.textContent = action.label;
      var header = document.createElement("div"); header.className = "modal-header"; header.append(heading);
      body.className = "modal-body"; footer.className = "modal-footer";
      if (action.confirmation) { var confirmation = document.createElement("p"); confirmation.textContent = action.confirmation; body.append(confirmation); }
      contextForm.append(header, body, footer); dialog.append(contextForm); modal.append(dialog);
      document.body.append(modal);
      var modalControl = (window.tabler || window.bootstrap).Modal.getOrCreateInstance(modal);
      var saved = false;
      closeContextModal = function () { modalControl.hide(); };
      modal.addEventListener("hidden.bs.modal", function () {
        closeContextModal = null;
        var pending = deferredRefresh;
        deferredRefresh = null;
        contextForm.reset();
        modalControl.dispose();
        modal.remove();
        if (disposed) return;
        if (trigger && trigger.isConnected) trigger.focus();
        if (pending) pending();
        else if (!saved && terminal && refresh) finishPolling();
      }, { once: true });
      contextForm.setAttribute("aria-label", action.label);
      var conditionalFields = [];
      action.fields.forEach(function (field) {
        var group = document.createElement("div"), label = document.createElement("label");
        group.className = "mb-2"; label.className = "form-label"; label.textContent = field.label;
        var input = document.createElement(field.type === "select" ? "select" : field.type === "textarea" ? "textarea" : "input");
        input.id = workspace.id + "-context-field-" + field.name; input.name = field.name;
        input.className = field.type === "select" ? "form-select" : "form-control";
        label.htmlFor = input.id;
        if (field.type === "select") field.options.forEach(function (option) { var node = document.createElement("option"); node.value = option.value; node.textContent = option.label; input.append(node); });
        else if (field.type !== "textarea") input.type = field.type === "secret" ? "password" : field.type;
        input.maxLength = field.max_length; input.required = field.required;
        input.autocomplete = "off";
        var source = composer.fields.find(function (item) { return item.name === field.name; });
        var inherited = field.inherit === true && source && source.type !== "secret" && form.elements.namedItem(field.name);
        if (field.type !== "secret") input.value = inherited ? inherited.value : field.value;
        group.append(label, input); body.append(group);
        if (field.visible_when) conditionalFields.push({ field: field, group: group, input: input });
      });
      function updateConditionalFields() {
        conditionalFields.forEach(function (entry) {
          var visible = Object.keys(entry.field.visible_when).every(function (name) {
            var source = contextForm.elements.namedItem(name);
            return source && entry.field.visible_when[name].includes(source.value);
          });
          entry.group.hidden = !visible;
          entry.input.required = visible && entry.field.required;
          if (!visible && entry.input.type === "password") entry.input.value = "";
        });
      }
      contextForm.addEventListener("change", updateConditionalFields);
      updateConditionalFields();
      var save = document.createElement("button"), cancel = document.createElement("button");
      save.type = "submit"; save.className = "btn btn-primary btn-sm"; save.textContent = action.label;
      cancel.type = "button"; cancel.className = "btn btn-sm"; cancel.textContent = labels.close || actionLabels().cancel;
      cancel.addEventListener("click", function () { modalControl.hide(); });
      var actionError = document.createElement("p"); actionError.className = "text-danger"; actionError.setAttribute("role", "alert"); body.append(actionError);
      footer.append(cancel, save);
      modal.addEventListener("shown.bs.modal", function () { if (contextForm.elements.length) contextForm.elements[0].focus(); }, { once: true });
      modalControl.show(trigger);
      contextForm.addEventListener("submit", async function (event) {
        event.preventDefault();
        if (!contextForm.reportValidity() || save.disabled) return;
        save.disabled = true;
        var payload = {};
        var submitted = false;
        var postStarted = false;
        var actionResponse = null;
        var confirmedSuccess = false;
        var confirmedConflict = false;
        var accessActionChanged = false;
        var reconciliationError = null;
        try {
          if (controlled) {
            var caseId = action.args.case_id;
            var canvasRoot = workspace.closest("[data-canvas-workspace]");
            if (!canvasRoot || canvasRoot.dataset.workspaceCaseId !== caseId) throw new Error("Case changed");
            await syncCanvasControls(caseId);
            if (composer.args.case_id !== caseId) throw new Error("Case changed");
            var fresh = currentControl(action);
            if (!fresh || fresh.disabled) {
              var changed = new Error("Test Access action changed");
              changed.code = "access_action_changed";
              throw changed;
            }
            action = fresh;
          }
          payload = Object.assign({}, action.args);
          action.fields.forEach(function (field) { payload[field.name] = contextForm.elements.namedItem(field.name).value; });
          submitted = true;
          var response = await requestBoundedAction("execute", { action_id: action.action_id, payload: payload }, document.documentElement.lang, function () { postStarted = true; });
          if (disposed) return;
          if (response.ok !== true) {
            var refused = new Error((response.error || {}).message || "Action refused");
            refused.code = (response.error || {}).code;
            throw refused;
          }
          actionResponse = response;
          confirmedSuccess = true;
          saved = true;
          modalControl.hide();
          if (action.result_field) actionResult(action, response, true, trigger);
          if (action.action_id === "beescan_idor_result_reveal" && canvasChat) {
            try { await syncCanvasControls(action.args.case_id); } catch (_) {}
          }
          if (action.action_id === "beescan_sqli_approval" && canvasChat) {
            var approvalReadError = null;
            try { await syncCanvasControls(action.args.case_id); } catch (readError) {
              approvalReadError = readError;
            }
            if (isCaseUpdatingRead(approvalReadError)) {
              // The active Case projection poll will read the new revision.
            } else if (approvalReadError && approvalReadError.code !== "stale_canvas_controls") {
              offerReadRetry(
                approvalReadError,
                function () { return syncCanvasControls(action.args.case_id); },
                document.documentElement.lang.toLowerCase().indexOf("ru") === 0
                  ? "Разрешение принято. Состояние проверки обновляется; повторите только чтение."
                  : "Approval was accepted. Verification state is updating; retry reading only."
              );
            }
          }
          if (!action.result_field) actionResult(action, response, true, trigger);
        } catch (error) {
          if (controlled) {
            try { await syncCanvasControls(action.args.case_id); } catch (readError) {
              reconciliationError = readError;
            }
          }
          if (error && error.code === "login_not_confirmed") {
            actionError.textContent = error.message || actionFailure(error);
            save.disabled = true;
            deferredRefresh = function () {
              refreshWorkspace(new URL(window.location.href), "none");
            };
            modalControl.hide();
            return;
          }
          if (action.action_id === "beescan_idor_result_reveal" && error &&
              ["idor_result_expired", "idor_result_unavailable"].includes(error.code)) {
            if (!controlled && canvasChat) {
              try { await syncCanvasControls(action.args.case_id); } catch (_) {}
            }
            var latestReveal = currentControl(action);
            var latestRevealLabel = latestReveal && typeof latestReveal.label === "string"
              ? latestReveal.label
              : "";
            var revealState = error.code === "idor_result_expired" ||
              /expired|ист[её]к/i.test(latestRevealLabel)
              ? "expired"
              : /used|использовано/i.test(latestRevealLabel)
                ? "used"
                : /not obtained|не получен/i.test(latestRevealLabel)
                  ? "not_obtained"
                  : "unavailable";
            var revealStateMessage = {
              expired: document.documentElement.lang.toLowerCase().indexOf("ru") === 0
                ? "Одноразовая выдача истекла. Значение не сохранено; явно подтвердите новую проверку для повторной выдачи."
                : "The one-time reveal expired. The value was not saved; explicitly approve a new verification to request another reveal.",
              used: document.documentElement.lang.toLowerCase().indexOf("ru") === 0
                ? "Одноразовая выдача уже использована. Значение не хранится; для новой выдачи явно подтвердите новую проверку."
                : "The one-time reveal was used. The value is not stored; explicitly approve a new verification for another reveal.",
              not_obtained: document.documentElement.lang.toLowerCase().indexOf("ru") === 0
                ? "API key не был получен. Явно подтвердите новую проверку, чтобы запросить выдачу."
                : "The API key was not obtained. Explicitly approve a new verification to request a reveal.",
              unavailable: document.documentElement.lang.toLowerCase().indexOf("ru") === 0
                ? "API key недоступен при текущей проверке полномочий или доказательств. Повторите чтение сохранённого Case."
                : "The API key is unavailable under the current authorization or evidence checks. Retry reading the saved Case."
            }[revealState];
            if (trigger && trigger.hasAttribute("data-chat-message-action")) {
              trigger.disabled = true;
              trigger.textContent = latestRevealLabel || revealStateMessage;
            }
            actionError.textContent = revealStateMessage;
            return;
          }
          if (action.action_id === "beescan_idor_result_reveal" && error &&
              error.code === "idor_result_outcome_unavailable") {
            if (trigger && trigger.hasAttribute("data-chat-message-action")) {
              trigger.disabled = true;
              trigger.textContent = document.documentElement.lang.toLowerCase().indexOf("ru") === 0
                ? "Одноразовая выдача потреблена · значение не возвращено"
                : "One-time reveal consumed · value not returned";
            }
            actionError.textContent = error.message || actionFailure(error);
            notice.textContent = actionError.textContent;
            modalControl.hide();
            return;
          }
          if (action.action_id === "beescan_idor_result_reveal" && error &&
              typeof error.code === "string" && error.code.indexOf("idor_result_") === 0) {
            actionError.textContent = error.message || actionFailure(error);
            if (trigger && trigger.hasAttribute("data-chat-message-action")) trigger.disabled = true;
            modalControl.hide();
            return;
          }
          if (confirmedSuccess && action.action_id === "beescan_idor_result_reveal") {
            try {
              actionResult(action, actionResponse, true, trigger);
            } catch (_) {
              notice.textContent = document.documentElement.lang.toLowerCase().indexOf("ru") === 0
                ? "Выдача подтверждена, повторный запрос не отправлялся. Повторите только локальное отображение значения."
                : "The reveal succeeded and no second request was sent. Retry displaying the value locally.";
              var retryDisplay = document.createElement("button");
              retryDisplay.type = "button";
              retryDisplay.className = "btn btn-sm btn-outline-secondary ms-2";
              retryDisplay.textContent = document.documentElement.lang.toLowerCase().indexOf("ru") === 0
                ? "Показать полученное значение"
                : "Display received value";
              retryDisplay.addEventListener("click", function () {
                try {
                  actionResult(action, actionResponse, true, trigger);
                  notice.textContent = "";
                } catch (_) {
                  notice.textContent = document.documentElement.lang.toLowerCase().indexOf("ru") === 0
                    ? "Не удалось отобразить значение в карточке. Новый запрос не отправлялся."
                    : "Could not display the value in the card. No new request was sent.";
                }
              });
              notice.append(retryDisplay);
            }
            return;
          }
          if (postStarted && action.action_id === "beescan_idor_result_reveal" &&
              (!Number.isInteger(error && error.status) ||
                (error.status >= 500 && ![
                  "idor_result_refused",
                  "idor_result_expired",
                  "idor_result_unavailable",
                  "idor_result_outcome_unavailable"
                ].includes(error.code)))) {
            var revealReadError = null;
            try { await syncCanvasControls(action.args.case_id); } catch (readError) {
              revealReadError = readError;
            }
            var revealReadMessage = document.documentElement.lang.toLowerCase().indexOf("ru") === 0
              ? "Результат одноразовой выдачи не подтверждён. Повторите только чтение; запрос выдачи не будет повторён."
              : "The one-time reveal outcome is unconfirmed. Retry reading only; the reveal will not be requested again.";
            actionError.textContent = revealReadMessage;
            notice.textContent = revealReadMessage;
            offerReadRetry(
              revealReadError || error,
              function () { return syncCanvasControls(action.args.case_id); },
              revealReadMessage
            );
            modalControl.hide();
            return;
          }
          if (action.action_id === "beescan_access" && error && error.code === "access_action_changed") {
            actionError.textContent = unavailableAccessMessage(action);
            accessActionChanged = true;
            return;
          }
          if (postStarted && action.action_id === "beescan_access" && error && error.code === "case_conflict") {
            var currentAccess = currentControl(action);
            if (currentAccess && !currentAccess.disabled) {
              action = currentAccess;
              heading.textContent = action.label;
              save.textContent = action.label;
              actionError.textContent = document.documentElement.lang.toLowerCase().indexOf("ru") === 0
                ? "Кейс изменился до отправки. Данные сохранены в этой форме; проверьте обновлённое действие и подтвердите ещё раз."
                : "The Case changed before submission. The form is still local; review the updated action and confirm again.";
              confirmedConflict = true;
            } else {
              actionError.textContent = unavailableAccessMessage(action);
              accessActionChanged = true;
            }
            return;
          }
          if (postStarted && action.action_id === "beescan_access") {
            var unknownLoginOutcome = reconciliationError ||
              !Number.isInteger(error && error.status) || error.status >= 500;
            if (unknownLoginOutcome) {
              var loginReadMessage = document.documentElement.lang.toLowerCase().indexOf("ru") === 0
                ? "Результат Login не подтверждён. Повторите только чтение; Login не будет отправлен снова."
                : "The Login outcome is unconfirmed. Retry reading only; Login will not be sent again.";
              notice.textContent = loginReadMessage;
              offerReadRetry(
                reconciliationError || error,
                function () { return syncCanvasControls(action.args.case_id); },
                loginReadMessage
              );
              actionError.textContent = loginReadMessage;
            } else if (["revision_conflict", "case_updating"].includes(error.code)) {
              actionError.textContent = document.documentElement.lang.toLowerCase().indexOf("ru") === 0
                ? "Login отклонён: revision Case изменилась до сохранения. Управление обновлено; проверьте его перед новым подтверждением."
                : "Login was refused because the Case revision changed before saving. Controls were refreshed; review them before confirming another action.";
              notice.textContent = actionError.textContent;
            } else {
              actionError.textContent = actionFailure(error);
              notice.textContent = actionError.textContent;
            }
            modalControl.hide();
            return;
          }
          actionError.textContent = actionFailure(error);
        } finally {
          action.fields.forEach(function (field) { if (field.type === "secret") { if (!confirmedConflict) contextForm.elements.namedItem(field.name).value = ""; delete payload[field.name]; } });
          save.disabled = accessActionChanged || submitted && !saved && !confirmedConflict;
        }
      });
      if (kind === "action" && !action.fields.length) contextForm.requestSubmit();
    }
    workspace.addEventListener("click", function (event) {
      var button = event.target.closest("[data-chat-menu]");
      if (!button || !workspace.contains(button) || button.disabled || !composer.menu) return;
      var item = composer.menu.items.find(function (entry) { return entry.id === button.getAttribute("data-chat-menu"); });
      if (item) {
        var parent = button.closest(".dropdown");
        contextAction(item.action, item.kind, parent ? parent.querySelector("[data-bs-toggle=dropdown]") : button);
      }
    });
    workspace.addEventListener("click", function (event) {
      var button = event.target.closest("[data-chat-action]");
      if (!button || !workspace.contains(button) || button.disabled) return;
      var action = JSON.parse(button.getAttribute("data-chat-action"));
      contextAction(action, button.hasAttribute("data-chat-message-action") && !action.fields.length ? "action" : "form", button);
    });
    workspace.addEventListener("beeuiworkspaceaction", function (event) {
      var detail = event.detail || {};
      if (detail.action && typeof detail.action === "object") contextAction(detail.action, "form", detail.trigger || submit);
    });
    var executionTooltip = (window.tabler || window.bootstrap || {}).Tooltip;
    function cardTooltips(scope, dispose) {
      if (!executionTooltip) return;
      scope.querySelectorAll("[data-chat-inspect][data-bs-title]").forEach(function (card) {
        if (dispose) executionTooltip.getInstance(card)?.dispose();
        else executionTooltip.getOrCreateInstance(card, { container: document.body, html: false });
      });
    }
    cardTooltips(workspace, false);
    function captureChatViewport(scroll, root) {
      root = root || workspace;
      var bounds = scroll.getBoundingClientRect();
      var anchor = null;
      root.querySelectorAll("[data-chat-messages] [data-message-id]").forEach(function (message) {
        if (anchor) return;
        var rect = message.getBoundingClientRect();
        if (rect.bottom > bounds.top + 1 && rect.top < bounds.bottom - 1) {
          anchor = { id: message.dataset.messageId, top: rect.top };
        }
      });
      return {
        top: scroll.scrollTop,
        nearEnd: scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < 80,
        anchor: anchor
      };
    }
    function isLatestMessagePage() {
      var page = new URL(window.location.href).searchParams.get("message_page");
      historyCursor = page === null ? null : Number(page);
      return historyCursor === null;
    }
    function isLatestMessageRead(viewport) {
      return isLatestMessagePage() && viewport.nearEnd;
    }
    function restoreChatViewport(scroll, viewport, root, forceAnchor) {
      root = root || workspace;
      if (!forceAnchor && isLatestMessageRead(viewport)) {
        scroll.scrollTop = scroll.scrollHeight;
        return;
      }
      var anchor = null;
      if (viewport.anchor) {
        anchor = Array.from(root.querySelectorAll("[data-chat-messages] [data-message-id]")).find(function (message) {
          return message.dataset.messageId === viewport.anchor.id;
        });
      }
      if (anchor) {
        scroll.scrollTop += anchor.getBoundingClientRect().top - viewport.anchor.top;
      } else {
        scroll.scrollTop = viewport.top;
      }
    }
    function mergeMessageNodes(root, incoming, prepend) {
      var previous = Array.from(root.querySelectorAll(":scope > [data-message-id]"));
      var incomingById = new Map(incoming.map(function (node) {
        return [node.dataset.messageId, node];
      }));
      var authoritativeExecutionRuns = new Set(incoming.filter(function (node) {
        return node.dataset.messageType === "execution" && node.dataset.runId;
      }).map(function (node) { return node.dataset.runId; }));
      var completedSources = new Set(incoming.filter(function (node) {
        return node.dataset.messageSource &&
          ["answer", "investigation", "refused", "result"].indexOf(node.dataset.messageType) !== -1;
      }).map(function (node) { return node.dataset.messageSource; }));
      var terminalExecutionSources = new Set(incoming.filter(function (node) {
        return node.dataset.messageType === "execution" &&
          node.dataset.messageTerminal === "true" && node.dataset.messageSource;
      }).map(function (node) { return node.dataset.messageSource; }));
      var activeExecutionSources = new Set(incoming.filter(function (node) {
        return node.dataset.messageType === "execution" &&
          node.dataset.messageTerminal !== "true" && node.dataset.messageSource;
      }).map(function (node) { return node.dataset.messageSource; }));
      var merged = previous.map(function (node) {
        if (node.dataset.messageType === "publication_error" &&
            completedSources.has(node.dataset.messageSource) &&
            !incomingById.has(node.dataset.messageId)) return null;
        if (node.dataset.messageType === "execution" &&
            node.dataset.messageTerminal !== "true" &&
            (terminalExecutionSources.has(node.dataset.messageSource) ||
              activeExecutionSources.has(node.dataset.messageSource)) &&
            !incomingById.has(node.dataset.messageId)) return null;
        if (node.dataset.messageType === "execution" &&
            node.dataset.messageTerminal !== "true" &&
            completedSources.has(node.dataset.messageSource) &&
            !authoritativeExecutionRuns.has(node.dataset.runId)) return null;
        if (node.dataset.messageType === "execution" &&
            node.dataset.runId && authoritativeExecutionRuns.has(node.dataset.runId) &&
            !incomingById.has(node.dataset.messageId)) return null;
        var replacement = incomingById.get(node.dataset.messageId);
        if (replacement) {
          incomingById.delete(node.dataset.messageId);
          var oneTimeResult = node.querySelector("[data-one-time-result]");
          if (oneTimeResult) replacement.appendChild(oneTimeResult);
        }
        return replacement || node.cloneNode(true);
      });
      var additions = incoming.filter(function (node) {
        if (!incomingById.has(node.dataset.messageId)) return false;
        incomingById.delete(node.dataset.messageId);
        return true;
      });
      merged = merged.filter(Boolean);
      merged = prepend ? additions.concat(merged) : merged.concat(additions);
      Array.from(root.querySelectorAll(":scope > [data-chat-pending]")).forEach(function (node) {
        merged.push(node.cloneNode(true));
      });
      return prepend ? merged.slice(0, 100) : merged.slice(-100);
    }
    workspace.addEventListener("click", function (event) {
      if (!event.target.closest("[data-chat-message-details] summary")) return;
      var scroll = workspace.querySelector(".beeui-chat-messages");
      var viewport = captureChatViewport(scroll);
      requestAnimationFrame(function () { restoreChatViewport(scroll, viewport); });
    }, true);
    var newMessagesButton = workspace.querySelector("[data-chat-new-messages]");
    var unreadMessageIds = new Set();
    var unreadCaseId = composer.args.case_id;
    if (newMessagesButton) newMessagesButton.addEventListener("click", function () {
      var root = workspace.querySelector("[data-chat-messages]");
      var target = root && Array.from(root.querySelectorAll(":scope > [data-message-id]")).reverse().find(function (node) {
        return unreadMessageIds.has(node.dataset.messageId);
      });
      if (target) target.scrollIntoView({ block: "nearest" });
      unreadMessageIds.clear();
      newMessagesButton.hidden = true;
    });
    var historyLoading = false;
    var historyLoadRevision = 0;
    var suppressHistoryScrollLoad = false;
    var historyCursor = new URL(window.location.href).searchParams.get("message_page");
    historyCursor = historyCursor === null ? null : Number(historyCursor);
    function loadAdjacentHistory(older, scrollToEnd) {
      var nav = workspace.querySelector("[data-chat-history-pagination]");
      if (!nav || historyLoading) return;
      var expectedCursor = historyCursor;
      var currentPage = expectedCursor === null ? Number.MAX_SAFE_INTEGER : expectedCursor;
      var candidates = Array.from(nav.querySelectorAll("a[href]"))
        .map(function (link) { return messageUrl(link.getAttribute("href")); })
        .filter(function (url) {
          var page = url.searchParams.get("message_page");
          var pageNumber = page === null ? Number.MAX_SAFE_INTEGER : Number(page);
          return Number.isSafeInteger(pageNumber) && (older
            ? pageNumber < currentPage : pageNumber > currentPage);
        })
        .sort(function (left, right) {
          var leftPage = left.searchParams.has("message_page")
            ? Number(left.searchParams.get("message_page")) : Number.MAX_SAFE_INTEGER;
          var rightPage = right.searchParams.has("message_page")
            ? Number(right.searchParams.get("message_page")) : Number.MAX_SAFE_INTEGER;
          return older ? rightPage - leftPage : leftPage - rightPage;
        });
      if (!candidates.length) return;
      var target = candidates[0];
      var loadRevision = ++historyLoadRevision;
      var caseId = target.searchParams.get("run_id");
      var pageTabRevision = pageTabState.version;
      var canvasRoot = workspace.closest("[data-canvas-workspace]");
      var statusHref = workspace.dataset.workspaceStatusHref ||
        (canvasRoot && canvasRoot.dataset.workspaceStatusHref);
      if (caseId !== composer.args.case_id || !statusHref) return;
      var statusUrl = messageUrl(statusHref);
      statusUrl.search = "";
      statusUrl.searchParams.set("run_id", caseId);
      var targetPage = target.searchParams.get("message_page");
      if (targetPage === null) statusUrl.searchParams.delete("message_page");
      else statusUrl.searchParams.set("message_page", targetPage);
      statusUrl.searchParams.set("lang", document.documentElement.lang === "ru" ? "ru" : "en");
      historyLoading = true;
      return fetch(statusUrl.href, { credentials: "same-origin", cache: "no-store", redirect: "error" })
        .then(boundedJson)
        .then(function (envelope) {
          var presentation = envelope && envelope.ok === true && envelope.data && envelope.data.presentation;
          if (loadRevision !== historyLoadRevision || pageTabRevision !== pageTabState.version ||
              historyCursor !== expectedCursor) return;
          if (!presentation || !Array.isArray(presentation.messages) || composer.args.case_id !== caseId) throw new Error("History page unavailable");
          renderMessages(
            presentation.messages,
            true,
            presentation.message_count,
            older === true || older === "restore",
            scrollToEnd ? "page" : "adjacent"
          );
          workspace.dataset.chatHistoryLoadFailed = "false";
          renderMessagePagination(presentation.message_pagination);
          if (notice.dataset.canvasSyncError === "true") {
            notice.textContent = "";
            delete notice.dataset.canvasSyncError;
          }
          if (older === "restore") workspace.dataset.chatHistoryAutoRestored = "true";
          var loadedPage = target.searchParams.get("message_page");
          historyCursor = loadedPage === null ? null : Number(loadedPage);
          if (scrollToEnd) {
            var latestScroll = workspace.querySelector(".beeui-chat-messages");
            if (latestScroll) {
              suppressHistoryScrollLoad = true;
              latestScroll.scrollTop = latestScroll.scrollHeight;
              requestAnimationFrame(function () { suppressHistoryScrollLoad = false; });
            }
            if (newMessagesButton) newMessagesButton.hidden = true;
            target.searchParams.set("lang", document.documentElement.lang === "ru" ? "ru" : "en");
            window.history.replaceState({}, "", target.href);
          }
        })
        .catch(function (error) {
          if (loadRevision === historyLoadRevision && pageTabRevision === pageTabState.version &&
              historyCursor === expectedCursor) {
            workspace.dataset.chatHistoryLoadFailed = "true";
            renderMessagePagination(JSON.parse(workspace.dataset.chatPagination || "null"));
            if (scrollToEnd) {
              offerReadRetry(
                error,
                function () { return loadAdjacentHistory(false, true); },
                document.documentElement.lang === "ru"
                  ? "Не удалось обновить сообщения Case. Повторите чтение."
                  : "Could not refresh Case messages. Retry reading."
              );
              throw error;
            }
            offerReadRetry(error, function () { return syncCanvasControls(composer.args.case_id); });
          }
        })
        .finally(function () { historyLoading = false; });
    }
    workspace.beeuiLoadAdjacentHistory = loadAdjacentHistory;
    renderMessagePagination(JSON.parse(workspace.dataset.chatPagination || "null"));
    var initialMessageCount = Number(workspace.dataset.chatMessageCount || 0);
    var initialRenderedMessageCount = workspace.querySelectorAll(
      "[data-chat-messages] > [data-message-id]"
    ).length;
    if (initialMessageCount > initialRenderedMessageCount && initialMessageCount <= 16) {
      loadAdjacentHistory("restore");
    }
    document.addEventListener("scroll", function (event) {
      var activeScroll = event.target;
      var activeWorkspace = activeScroll && activeScroll.closest("[data-beeui-chat]");
      var loadHistory = activeWorkspace && activeWorkspace.beeuiLoadAdjacentHistory;
      if (!activeScroll || !activeScroll.matches(".beeui-chat-messages") ||
          typeof loadHistory !== "function" || suppressHistoryScrollLoad) return;
      if (activeScroll.scrollTop < 48) loadHistory(true);
      if (activeScroll.scrollHeight - activeScroll.scrollTop - activeScroll.clientHeight < 48 &&
          !(newMessagesButton && !newMessagesButton.hidden)) {
        loadHistory(false);
      }
      if (isLatestMessagePage() && activeScroll.scrollHeight - activeScroll.scrollTop - activeScroll.clientHeight < 80 && newMessagesButton) {
        newMessagesButton.hidden = true;
        unreadMessageIds.clear();
      }
    }, { passive: true, capture: true });
    function renderMessages(messages, appendOnly, totalCount, prependOlder, allowAdjacentHistory) {
      if (!Array.isArray(messages) || messages.length > 100) throw new Error("Invalid messages");
      if (deferredSummaryCaseId !== composer.args.case_id) {
        deferredSummaryTimers.forEach(function (deferredTimer) {
          clearTimeout(deferredTimer);
        });
        deferredSummaryTimers.clear();
        deferredSummaryCaseId = composer.args.case_id;
        releasedSummaryKeys.clear();
        latestCanvasProjection = null;
      }
      if (composer.args.case_id !== unreadCaseId) {
        unreadMessageIds.clear();
        unreadCaseId = composer.args.case_id;
      }
      messages = messages.map(function (message) {
        if (canvasChat && message) message = { ...message, actions: (message.actions || []).filter(function (action) { return action.canvas_safe === true; }) };
        return message && ["execution", "result"].includes(message.kind)
          ? { text: "", timestamp: "", ...message }
          : message;
      });
      var root = workspace.querySelector("[data-chat-messages]");
      var existingIds = new Set(Array.from(root.querySelectorAll(":scope > [data-message-id]"), function (node) {
        return node.dataset.messageId;
      }));
      var resultRunIds = new Set(messages.filter(function (message) {
        return message && message.kind === "result" && message.terminal === true;
      }).map(function (message) { return message.run_id || message.source; }));
      var terminalExecutionRunIds = new Set(messages.filter(function (message) {
        return message && message.kind === "execution" && message.terminal === true;
      }).map(function (message) { return message.run_id || message.source; }));
      var activeExecutionRunIds = new Set(messages.filter(function (message) {
        return message && message.kind === "execution" && message.terminal !== true;
      }).map(function (message) { return message.run_id || message.source; }));
      var deferredResultRunIds = new Set();
      messages = messages.filter(function (message) {
        if (!message || message.kind !== "result" || message.terminal !== true) return true;
        var runId = message.run_id || message.source;
        if (!terminalExecutionRunIds.has(runId)) {
          if (!activeExecutionRunIds.has(runId)) return true;
          deferredResultRunIds.add(runId);
          return false;
        }
        return true;
      });
      var deferredSummaryMessages = messages.filter(function (message) {
        return message && message.type === "investigation" &&
          resultRunIds.has(message.source);
      });
      var deferredSummaryRequests = [];
      var deferredSummaryMessageIds = new Set();
      deferredSummaryMessages.forEach(function (deferredSummary) {
        var nextSummaryKey = composer.args.case_id + "\0" + deferredSummary.source +
          "\0" + deferredSummary.id;
        if (releasedSummaryKeys.has(nextSummaryKey)) return;
        if (deferredResultRunIds.has(deferredSummary.source)) {
          deferredSummaryMessageIds.add(deferredSummary.id);
          return;
        }
        var summaryResult = messages.find(function (message) {
          return message && message.kind === "result" &&
            message.terminal === true &&
            (message.run_id || message.source) === deferredSummary.source;
        });
        if (!summaryResult) return;
        if (appendOnly !== false && !existingIds.has(deferredSummary.id)) {
          deferredSummaryMessageIds.add(deferredSummary.id);
          if (!deferredSummaryTimers.has(nextSummaryKey)) {
            deferredSummaryRequests.push({
              key: nextSummaryKey,
              caseId: composer.args.case_id,
              resultId: summaryResult.id,
              delay: 5100
            });
          }
        }
      });
      if (deferredSummaryMessageIds.size) {
        messages = messages.filter(function (message) {
          return !deferredSummaryMessageIds.has(message.id);
        });
      }
      var seen = new Set(), total = 0;
      messages.forEach(function (message) {
        if (!message || typeof message.id !== "string" || !message.id || message.id.length > 128 || seen.has(message.id) || !["operator", "host", "assistant"].includes(message.sender) || typeof message.name !== "string" || message.name.length > 256 || typeof message.text !== "string" || message.text.length > 4096 || typeof message.status !== "string" || message.status.length > 80 || typeof message.timestamp !== "string" || message.timestamp.length > 40 || message.sequence_revision != null && (!Number.isSafeInteger(message.sequence_revision) || message.sequence_revision < 1)) throw new Error("Invalid message");
        if (message.details != null && (typeof message.details !== "string" || message.details.length > 4096 || typeof message.details_label !== "string" || message.details_label.length > 256)) throw new Error("Invalid message details");
        if (message.links != null && (!Array.isArray(message.links) || message.links.length > 8)) throw new Error("Invalid message links");
        (message.links || []).forEach(function (link) { if (!link || typeof link.label !== "string" || link.label.length > 256) throw new Error("Invalid message link"); safeUrl(link.href); });
        if (message.actions != null && (!Array.isArray(message.actions) || message.actions.length > 3)) throw new Error("Invalid message actions");
        if (message.menu_action != null && (typeof message.menu_action !== "string" || !/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(message.menu_action))) throw new Error("Invalid menu action");
        (message.actions || []).forEach(function (action) {
          if (!action || typeof action.action_id !== "string" || !/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(action.action_id) || typeof action.label !== "string" || action.label.length > 256 || typeof action.disabled !== "boolean" || !action.args || typeof action.args !== "object" || Array.isArray(action.args) || Object.keys(action.args).length > 10 || !Array.isArray(action.fields) || action.fields.length > 8 || JSON.stringify(action).length > 32768) throw new Error("Invalid message action");
          Object.keys(action.args).forEach(function (key) { if (!/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(key) || typeof action.args[key] !== "string" || action.args[key].length > 4096) throw new Error("Invalid message argument"); });
        });
        seen.add(message.id); total += message.text.length + (message.details || "").length;
      });
      if (total > 32768) throw new Error("Message limit");
      var scroll = workspace.querySelector(".beeui-chat-messages");
      var viewport = captureChatViewport(scroll);
      var previousCount = Number(workspace.dataset.chatMessageCount || 0);
      var count = Number.isInteger(totalCount) && totalCount >= 0 ? totalCount : previousCount;
      function scheduleSummaryReveal(requests) {
        requests.forEach(function (request) {
          if (!request || deferredSummaryTimers.has(request.key) ||
              releasedSummaryKeys.has(request.key) ||
              !Array.from(root.children).some(function (node) {
                return node.dataset.messageId === request.resultId;
              })) return;
          deferredSummaryTimers.set(request.key, setTimeout(function () {
            deferredSummaryTimers.delete(request.key);
            if (disposed || !workspace.isConnected ||
                composer.args.case_id !== request.caseId) return;
            releasedSummaryKeys.add(request.key);
            var projection = latestCanvasProjection;
            if (projection && projection.caseId === request.caseId) {
              renderMessages(projection.messages, true, projection.messageCount);
            }
          }, request.delay));
        });
      }
      var newVisibleMessageIds = messages
        .filter(function (message) { return message && !existingIds.has(message.id); })
        .map(function (message) { return message.id; });
      var hasNewMessages = appendOnly !== false && prependOlder !== true &&
        allowAdjacentHistory !== "adjacent" && isLatestMessagePage() && newVisibleMessageIds.length > 0;
      if (hasNewMessages) newVisibleMessageIds.forEach(function (id) { unreadMessageIds.add(id); });
      var hasUnreadVisibleMessages = messages.some(function (message) {
        return message && unreadMessageIds.has(message.id);
      });
      var preserveUnreadHistory = !isLatestMessagePage() && newMessagesButton &&
        !newMessagesButton.hidden && allowAdjacentHistory !== "page";
      if (!isLatestMessagePage() && allowAdjacentHistory !== "page" &&
          (allowAdjacentHistory !== "adjacent" || preserveUnreadHistory)) {
        messages = messages.filter(function (message) { return existingIds.has(message.id); });
      }
      var next = JSON.stringify(messages);
      if (next === fingerprint) {
        var unchangedNotice = workspace.querySelector("[data-chat-new-messages]");
        if (unchangedNotice) {
          if (isLatestMessagePage() && isLatestMessageRead(viewport)) unchangedNotice.hidden = true;
          else if (hasNewMessages || hasUnreadVisibleMessages) unchangedNotice.hidden = false;
        }
        workspace.dataset.chatMessageCount = String(count);
        scheduleSummaryReveal(deferredSummaryRequests);
        return;
      }
      var expandedDetails = new Set();
      workspace.querySelectorAll("[data-message-id] details[open]").forEach(function (node) { expandedDetails.add(node.closest("[data-message-id]").getAttribute("data-message-id")); });
      var nodes = messages.map(function (message) {
        if (["execution", "result"].includes(message.kind)) return executionCard(message);
        if (message.kind != null && message.kind !== "text") throw new Error("Invalid message kind");
        var bubble = document.createElement("div"), title = document.createElement("div"), author = document.createElement("span"), body = document.createElement("div");
        bubble.className = "chat-bubble" + (message.sender === "operator" ? " chat-bubble-me" : "");
        bubble.id = "chat-message-" + message.id;
        bubble.setAttribute("data-message-id", message.id);
        bubble.dataset.messageSender = message.sender;
        if (Number.isSafeInteger(message.sequence_revision) && message.sequence_revision > 0) {
          bubble.dataset.messageSequenceRevision = String(message.sequence_revision);
        }
        bubble.dataset.messageType = typeof message.type === "string" ? message.type : "";
        bubble.dataset.messageSource = typeof message.source === "string" ? message.source : "";
        title.className = "chat-bubble-title"; author.className = "chat-bubble-author";
        author.textContent = message.name; if (!conversational) title.append(author);
        if (message.timestamp) { var date = document.createElement("time"); date.className = "chat-bubble-date"; date.setAttribute("datetime", message.timestamp); date.textContent = message.timestamp; localTime(date); title.append(date); }
        if (message.status && !conversational) { var status = document.createElement("span"); status.className = "badge bg-secondary-lt"; status.textContent = message.status; title.append(status); }
        body.className = "chat-bubble-body"; body.textContent = message.text;
        bubble.append(title, body);
        var menuItem = composer.menu && composer.menu.items.find(function (item) { return item.id === message.menu_action && item.kind === "form" && !item.action.disabled; });
        if (menuItem) {
          var open = document.createElement("button");
          open.type = "button";
          open.className = "btn btn-sm mt-2";
          open.dataset.chatMenu = menuItem.id;
          open.textContent = menuItem.label;
          bubble.append(open);
        }
        if (message.details) { var details = document.createElement("details"), summary = document.createElement("summary"), detail = document.createElement("div"); details.className = "mt-2"; details.id = "chat-message-details-" + message.id; details.setAttribute("data-chat-message-details", ""); details.open = message.details_open === true || expandedDetails.has(message.id); summary.textContent = message.details_label; detail.className = "small text-secondary text-break"; detail.textContent = message.details; details.append(summary, detail); bubble.append(details); }
        if (message.links && message.links.length) { var navigation = document.createElement("nav"); navigation.className = "d-flex flex-wrap gap-2 mt-2"; navigation.setAttribute("aria-label", message.text); message.links.forEach(function (link) { var a = document.createElement("a"); a.href = messageUrl(link.href).href; a.textContent = link.label; navigation.append(a); }); bubble.append(navigation); }
        if (message.actions && message.actions.length) { var actions = document.createElement("div"); actions.className = "d-flex flex-wrap gap-2 mt-2"; message.actions.forEach(function (action) { var button = document.createElement("button"); button.type = "button"; button.className = "btn btn-sm"; button.textContent = action.label; button.disabled = action.disabled || sqliApprovalInFlight && action.action_id === "beescan_sqli_approval" && action.args && action.args.run_id === sqliApprovalActionRunId; button.setAttribute("data-chat-message-action", ""); var bound = Object.assign({}, action); if (action.redirect) bound.redirect = messageUrl(action.redirect).pathname + messageUrl(action.redirect).search + messageUrl(action.redirect).hash; if (action.navigate) bound.navigate = Object.assign({}, action.navigate, { href: messageUrl(action.navigate.href).pathname + messageUrl(action.navigate.href).search + messageUrl(action.navigate.href).hash }); button.setAttribute("data-chat-action", JSON.stringify(bound)); actions.append(button); }); bubble.append(actions); }
        return bubble;
      });
      var focused = document.activeElement;
      var focusedCard = focused && focused.matches("[data-chat-inspect], .beeui-result-card") && focused.closest("[data-message-id]");
      cardTooltips(root, true);
      var mergedNodes = appendOnly === false
        ? nodes
        : mergeMessageNodes(root, nodes, prependOlder === true);
      if (deferredSummaryMessageIds.size) {
        mergedNodes = mergedNodes.filter(function (node) {
          return !deferredSummaryMessageIds.has(node.dataset.messageId);
        });
      }
      root.replaceChildren.apply(root, mergedNodes);
      scheduleSummaryReveal(deferredSummaryRequests);
      cardTooltips(root, false);
      if (focusedCard && !inspection.active()) {
        var card = nodes.find(function (node) { return node.dataset.messageId === focusedCard.dataset.messageId; });
        var button = card && card.matches("[data-chat-inspect]:enabled, .beeui-result-card") && card;
        (button || scroll).focus({ preventScroll: true });
      }
      suppressHistoryScrollLoad = true;
      restoreChatViewport(scroll, viewport);
      requestAnimationFrame(function () { suppressHistoryScrollLoad = false; });
      var newMessages = workspace.querySelector("[data-chat-new-messages]");
      if (newMessages) {
        var unread = !newMessages.hidden;
        newMessages.hidden = (isLatestMessagePage() && isLatestMessageRead(viewport)) ||
          (!hasNewMessages && !hasUnreadVisibleMessages && !unread);
      }
      workspace.dataset.chatMessageCount = String(count);
      fingerprint = next;
    }
    function renderMessagePagination(pagination) {
      var nav = workspace.querySelector("[data-chat-history-pagination]");
      if (!nav) return;
      workspace.dataset.chatPagination = JSON.stringify(pagination);
      if (pagination == null) { nav.hidden = true; nav.replaceChildren(); return; }
      if (typeof pagination.label !== "string" || pagination.label.length > 128 ||
          typeof pagination.load_label !== "string" || pagination.load_label.length > 80 ||
          typeof pagination.status !== "string" || pagination.status.length > 80 ||
          !Array.isArray(pagination.links) || pagination.links.length > 4) throw new Error("Invalid message pagination");
      nav.hidden = false;
      nav.removeAttribute("aria-hidden");
      nav.setAttribute("aria-label", pagination.label);
      var nodes = [];
      var current = new URL(window.location.href).searchParams.get("message_page");
      var currentPage = current === null ? Number.MAX_SAFE_INTEGER : Number(current);
      var earlier = null;
      pagination.links.forEach(function (link) {
        if (!link || typeof link.label !== "string" || link.label.length > 80) throw new Error("Invalid message page link");
        var anchor = document.createElement("a");
        var pageUrl = messageUrl(link.href);
        anchor.setAttribute("href", pageUrl.pathname + pageUrl.search + pageUrl.hash);
        anchor.hidden = true;
        var page = pageUrl.searchParams.get("message_page");
        var pageNumber = page === null ? Number.MAX_SAFE_INTEGER : Number(page);
        if (pageNumber < currentPage && (!earlier || pageNumber > earlier.page)) {
          earlier = { page: pageNumber, href: anchor.getAttribute("href") };
        }
        nodes.push(anchor);
      });
      if (earlier) {
        var button = document.createElement("button");
        button.type = "button";
        button.className = "btn btn-sm btn-outline-secondary";
        button.setAttribute("data-chat-history-load", "");
        button.textContent = pagination.load_label;
        button.hidden = workspace.dataset.chatHistoryLoadFailed !== "true";
        nodes.unshift(button);
      }
      nav.hidden = !earlier || workspace.dataset.chatHistoryLoadFailed !== "true";
      nav.replaceChildren.apply(nav, nodes);
    }
    workspace.beeuiHandleHistoryPageClick = async function (event) {
      var loadButton = event.target.closest("[data-chat-history-load]");
      if (loadButton) {
        event.preventDefault();
        loadButton.hidden = true;
        loadAdjacentHistory(true);
        return;
      }
      var anchor = event.target.closest("a[href]");
      if (!anchor || !anchor.closest("[data-chat-history-pagination]")) return;
      var target;
      try { target = messageUrl(anchor.getAttribute("href")); } catch (_) { return; }
      var page = target.searchParams.get("message_page");
      var caseId = target.searchParams.get("run_id");
      var canvasRoot = anchor.closest("[data-canvas-workspace]");
      if ((page && !/^\d{1,6}$/.test(page)) || caseId !== composer.args.case_id ||
          !canvasRoot || canvasRoot.dataset.workspaceCaseId !== caseId) return;
      event.preventDefault();
      cancelPageTabRequest();
      var pageTabRevision = pageTabState.version;
      historyLoadRevision += 1;
      if (!canvasRoot || !canvasRoot.dataset.workspaceStatusHref) return;
      var statusUrl = messageUrl(canvasRoot.dataset.workspaceStatusHref);
      statusUrl.search = "";
      statusUrl.searchParams.set("run_id", caseId);
      statusUrl.searchParams.set("lang", document.documentElement.lang === "ru" ? "ru" : "en");
      if (page !== null) statusUrl.searchParams.set("message_page", page);
      else statusUrl.searchParams.delete("message_page");
      try {
        var response = await fetch(statusUrl.href, { credentials: "same-origin", cache: "no-store", redirect: "error" });
        var envelope = await boundedJson(response);
        var presentation = envelope && envelope.ok === true && envelope.data && envelope.data.presentation;
        var messages = presentation && presentation.messages;
        if (pageTabRevision !== pageTabState.version || !response.ok ||
            !Array.isArray(messages) || canvasRoot.dataset.workspaceCaseId !== caseId ||
            composer.args.case_id !== caseId) return;
        renderMessages(messages, false, presentation.message_count, false, "page");
        renderMessagePagination(presentation.message_pagination);
        if (Number.isInteger(presentation.message_count)) {
          workspace.dataset.chatMessageCount = String(presentation.message_count);
        }
        if (refresh) {
          refresh.href = statusUrl.pathname + statusUrl.search;
          workspace.setAttribute("data-refresh", JSON.stringify(refresh));
        }
        target.searchParams.set("lang", document.documentElement.lang === "ru" ? "ru" : "en");
        historyCursor = page === null ? null : Number(page);
        window.history.pushState({}, "", target.href);
        if (page === null) {
          var latestScroll = workspace.querySelector(".beeui-chat-messages");
          if (latestScroll) latestScroll.scrollTop = latestScroll.scrollHeight;
          var latestNotice = workspace.querySelector("[data-chat-new-messages]");
          if (latestNotice) latestNotice.hidden = true;
          unreadMessageIds.clear();
        }
        setSubmitDisabled(false);
      } catch (historyError) {
        if (pageTabRevision === pageTabState.version) setSubmitDisabled(false);
        if (pageTabRevision === pageTabState.version) {
          offerReadRetry(historyError, function () { return syncCanvasControls(composer.args.case_id); });
        }
      }
    };
    function renderContext(context) {
      var root = workspace.querySelector("[data-chat-context]");
      if (context == null || !root) return;
      if (typeof context.title !== "string" || context.title.length > 256 || !Array.isArray(context.sections) || context.sections.length > 8) throw new Error("Invalid context");
      var seen = new Set(), count = 0, total = 0;
      context.sections.forEach(function (section) {
        if (!section || typeof section.id !== "string" || !/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(section.id) || seen.has(section.id) || typeof section.title !== "string" || section.title.length > 256 || !Array.isArray(section.items) || section.items.length > 64) throw new Error("Invalid context section");
        if (section.inline !== undefined && typeof section.inline !== "boolean") throw new Error("Invalid context layout");
        seen.add(section.id); total += section.title.length;
        var keys = new Set();
        section.items.forEach(function (item) {
          if (!item || typeof item.id !== "string" || !item.id || item.id.length > 128 || keys.has(item.id)) throw new Error("Invalid context identity");
          if (item.tone != null && !["red", "yellow", "blue", "green", "secondary"].includes(item.tone)) throw new Error("Invalid context tone");
          keys.add(item.id); count++;
          if (item.focus_primary !== undefined && (typeof item.focus_primary !== "boolean" ||
              (item.focus_primary && (item.href != null || item.detail)))) throw new Error("Invalid context composer focus");
          ["label", "value", "detail"].forEach(function (key) {
            if (typeof item[key] !== "string" || item[key].length > (key === "label" ? 256 : 4096)) throw new Error("Invalid context text");
            total += item[key].length;
          });
        });
      });
      if (total > 32768 || count > 128) throw new Error("Context limit");
      var fingerprint = JSON.stringify(context);
      if (root.beeuiContextFingerprint === fingerprint) return;
      var expanded = new Set();
      root.querySelectorAll("details[open]").forEach(function (node) { expanded.add(node.parentElement.getAttribute("data-context-section") + ":" + node.getAttribute("data-context-id")); });
      var nodes = context.sections.map(function (section) {
        var node = document.createElement("section"), heading = document.createElement("h4");
        node.className = "mb-3"; node.setAttribute("data-context-section", section.id);
        if (section.inline) node.setAttribute("data-context-inline", "");
        if (section.title) { heading.className = section.inline ? "subheader mb-0" : "subheader mb-2"; heading.textContent = section.title; node.append(heading); }
        section.items.forEach(function (item) {
          if (item.focus_primary && !form.querySelector("[data-chat-primary]:enabled")) return;
          var entry = document.createElement(item.detail ? "details" : "div"), content = item.detail ? document.createElement("summary") : entry;
          entry.className = "beeui-chat-context-item"; entry.setAttribute("data-context-id", item.id);
          var label = document.createElement("span"), value = document.createElement("span");
          if (item.focus_primary) {
            value = document.createElement("button");
            value.type = "button";
            value.className = "btn btn-sm";
            value.setAttribute("data-chat-focus-primary", "");
          } else if (item.href != null) {
            var link = document.createElement("a"), linkUrl = safeUrl(item.href);
            var prefix = (document.body.getAttribute("data-beeui-route-prefix") || "").replace(/\/$/, "");
            if (prefix && linkUrl.pathname !== prefix && linkUrl.pathname.indexOf(prefix + "/") !== 0) linkUrl = safeUrl(prefix + item.href);
            link.href = linkUrl.href; value = link;
          }
          if (item.tone != null && !item.detail && !item.focus_primary) {
            var dot = document.createElement("span");
            dot.className = "status-dot bg-" + item.tone;
            dot.setAttribute("aria-hidden", "true");
            content.append(dot);
          }
          label.className = "text-secondary small d-block"; label.textContent = item.label; value.textContent = item.value; content.append(label, value);
          if (item.detail) {
            var detail = document.createElement("p"); detail.className = "small mt-2 mb-0 text-secondary"; detail.textContent = item.detail;
            entry.open = expanded.has(section.id + ":" + item.id); entry.append(content, detail);
          }
          node.append(entry);
        });
        return node;
      });
      root.replaceChildren.apply(root, nodes); root.beeuiContextFingerprint = fingerprint;
    }
    workspace.querySelectorAll("[data-chat-panel-target]").forEach(function (button) {
      button.addEventListener("click", function () {
        workspace.setAttribute("data-chat-panel", button.getAttribute("data-chat-panel-target"));
        workspace.querySelectorAll("[data-chat-panel-target]").forEach(function (item) { item.setAttribute("aria-pressed", String(item === button)); });
      });
    });
    workspace.addEventListener("click", function (event) {
      if (!event.target.closest("[data-chat-focus-primary]")) return;
      var primary = form.querySelector("[data-chat-primary]:enabled");
      if (!primary) return;
      workspace.querySelector('[data-chat-panel-target="conversation"]').click();
      primary.focus();
    });
    function finishPolling(focusId) {
      if (inspection.active() || closeContextModal) return;
      refreshWorkspace(new URL(window.location.href), "none", focusId);
    }
    function schedulePoll(generation) {
      if (generation === pollGeneration && refresh) {
        timer = setTimeout(function () { poll(generation); }, refresh.interval_ms);
      }
    }
    async function poll(generation) {
      if (generation !== pollGeneration || !refresh || !workspace.isConnected || controller.signal.aborted) return;
      if (attempts >= refresh.max_attempts) {
        if (canvasChat && composer.args.case_id && !terminal) {
          notice.textContent = document.documentElement.lang.toLowerCase().indexOf("ru") === 0
            ? "Автоматическое чтение Case исчерпало лимит попыток. Последняя подтверждённая проекция сохранена; доступно повторное чтение."
            : "Automatic Case reading reached its retry limit. The last confirmed projection is preserved; reading can be retried.";
          notice.dataset.canvasSyncError = "true";
        }
        preserveCanvasWaitingOnReadFailure();
        return;
      }
      if (document.hidden) { timer = setTimeout(function () { poll(generation); }, refresh.interval_ms); return; }
      attempts += 1;
      var pageContext = capturePageContext(composer.args.case_id);
      var timedOut = false;
      var timeoutError = null;
      var deadline = setTimeout(function () {
        timedOut = true;
        timeoutError = new Error("Workspace request timed out");
        timeoutError.code = "request_timeout";
        controller.abort();
        controller = new AbortController();
      }, 15000);
      try {
        var pollUrl = safeUrl(refresh.href);
        var visibleMessagePage = new URL(window.location.href).searchParams.get("message_page");
        if (visibleMessagePage === null) pollUrl.searchParams.delete("message_page");
        else pollUrl.searchParams.set("message_page", visibleMessagePage);
        var graphSection = canvasChat && canvasChat.closest("[data-canvas-workspace]").querySelector("[data-graph-workspace]");
        var controlsReadStartedAt = canvasChat ? new Date().toISOString() : null;
        if (controlsReadStartedAt && window.console && typeof window.console.debug === "function") {
          window.console.debug("BeeUI status read", {
            at: controlsReadStartedAt,
            phase: "request",
            canvas: "controls",
            caseId: composer.args.case_id,
            runId: waitingActionRunId || null
          });
        }
        var response = await fetch(pollUrl, { credentials: "same-origin", cache: "no-store", redirect: "error", signal: controller.signal });
        var envelope = await boundedJson(response);
        if (controlsReadStartedAt && window.console && typeof window.console.debug === "function") {
          window.console.debug("BeeUI status read", {
            at: new Date().toISOString(),
            phase: "response",
            canvas: "controls",
            caseId: composer.args.case_id,
            runId: waitingActionRunId || null,
            status: response.status,
            errorCode: envelope && envelope.error && envelope.error.code || null
          });
        }
        if (!isCurrentPageContext(pageContext)) {
          schedulePoll(generation);
          return;
        }
        var data = envelope && envelope.data && envelope.data.presentation;
        if (envelope && envelope.ok !== true) {
          var apiError = new Error("Workspace projection refused");
          apiError.status = response.status;
          apiError.code = envelope.error && envelope.error.code;
          throw apiError;
        }
        if (!data || typeof data.state !== "string" || data.state.length > 80 || typeof data.complete !== "boolean" || !Number.isInteger(data.message_count) || data.message_count < 0 || !Array.isArray(data.values) || data.values.length > 12) throw new Error("Invalid workspace projection");
        if (sqliApprovalInFlight && awaitingSqlApprovalRunId && data.messages.some(function (message) {
          return message && (
            message.kind === "execution" && message.execution &&
            message.execution.kind === "verification" &&
            (message.source === awaitingSqlApprovalRunId || message.run_id === awaitingSqlApprovalRunId) ||
            ["refused", "publication_error"].includes(message.type) &&
            message.source === awaitingSqlApprovalRunId);
        })) {
          sqliApprovalInFlight = false;
          sqliApprovalActionRunId = null;
        }
        var canvasRoot = canvasChat && canvasChat.closest("[data-canvas-workspace]");
        if (canvasRoot && data.canvas_header && canvasRoot.beeuiRefreshCaseHeader) {
          var caseTitle = canvasRoot.querySelector("[data-workspace-case-title]");
          if (caseTitle && (caseTitle.textContent !== data.canvas_header.title ||
              caseTitle.dataset.workspaceTitleVersion !== data.canvas_header.version ||
              caseTitle.disabled !== (data.canvas_header.rename.disabled === true))) {
            canvasRoot.beeuiRefreshCaseHeader(data.canvas_header);
          }
        }
        if (graphSection && data.canvas_graph) {
          try {
            if (typeof graphSection.beeuiUpdateGraph === "function") {
              graphSection.beeuiUpdateGraph(data.canvas_graph);
              if (graphSection.beeuiGraphFingerprint !== JSON.stringify(data.canvas_graph)) {
                throw new Error("Graph projection did not reconcile");
              }
              var graphStatus = graphSection.querySelector("[data-graph-runtime-status]");
              if (graphStatus) {
                graphStatus.hidden = true;
                delete graphStatus.dataset.graphFailure;
                graphStatus.textContent = "";
              }
            }
            else graphSection.beeuiPendingGraph = data.canvas_graph;
          } catch (_) {
            var graphStatus = graphSection.querySelector("[data-graph-runtime-status]");
            if (graphStatus) {
              graphStatus.hidden = false;
              graphStatus.dataset.graphFailure = "projection_render_failed";
              graphStatus.textContent = document.documentElement.lang === "ru" ? "Граф временно недоступен." : "Graph is temporarily unavailable.";
            }
          }
        }
        renderContext(data.context);
        var visiblePage = new URL(window.location.href).searchParams.get("message_page");
        if (visiblePage === null) {
          renderMessages(data.messages, true, data.message_count);
          if (canvasChat && window.console && typeof window.console.debug === "function") {
            var progressCapture = data.messages.slice().reverse().find(function (message) {
              return message && message.kind === "execution" && message.execution &&
                message.execution.kind === "verification" &&
                ["sqli-boolean-get-v1", "sqli-union-columns-get-v1"].indexOf(message.execution.profile) >= 0 &&
                message.terminal === false;
            });
            var progressCaptureNode = progressCapture && Array.from(
              workspace.querySelectorAll("[data-message-id]")
            ).some(function (node) {
              return node.dataset.messageId === progressCapture.id;
            });
            window.console.debug("BeeUI capture DOM", {
              at: new Date().toISOString(),
              canvas: "controls",
              runId: progressCapture && (progressCapture.execution.run_id || progressCapture.source) || composer.args.case_id,
              parentRunId: progressCapture && progressCapture.source || null,
              kind: progressCapture && progressCapture.execution.kind || null,
              profile: progressCapture && progressCapture.execution.profile || null,
              lifecycleStatus: progressCapture && progressCapture.status || null,
              completed: progressCapture && progressCapture.execution.progress && progressCapture.execution.progress.completed,
              total: progressCapture && progressCapture.execution.progress && progressCapture.execution.progress.total,
              displayed: Boolean(progressCaptureNode)
            });
          }
          latestCanvasProjection = {
            caseId: composer.args.case_id,
            messages: data.messages,
            messageCount: data.message_count
          };
          renderMessagePagination(data.message_pagination);
        }
        if (canvasChat && data.canvas_composer) {
          if (data.canvas_composer.args.case_id !== composer.args.case_id ||
              data.canvas_composer.args.revision !== String(envelope.data.revision)) {
            throw new Error("Invalid canvas controls");
          }
          renderCanvasComposer(data.canvas_composer);
        }
        setCanvasWaiting(
          waitingActionCaseId === composer.args.case_id || !data.complete
            ? "processing"
            : ""
        );
        syncGraphForProjection(
          composer.args.case_id,
          envelope.data.revision,
          pageContext,
          data.messages
        );
        workspace.querySelector("[data-chat-state]").textContent = data.state;
        data.values.forEach(function (item) {
          if (!item || typeof item.id !== "string" || !/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(item.id) || typeof item.value !== "string" || item.value.length > 256) throw new Error("Invalid workspace value");
          document.querySelectorAll("[data-beeui-value-id]").forEach(function (node) { if (node.getAttribute("data-beeui-value-id") === item.id) node.textContent = item.value; });
        });
        var activeHistory = workspace.querySelector("[aria-current=page] [data-history-status]");
        if (activeHistory) activeHistory.textContent = data.state;
        failures = 0;
        var acceptedSqlApprovalRunVisible = acceptedSqlApprovalRunId && data.messages.some(function (message) {
          return message &&
            (message.run_id === acceptedSqlApprovalRunId || message.source === acceptedSqlApprovalRunId);
        });
        if (data.complete && (sqliApprovalInFlight ||
            acceptedSqlApprovalCaseId === composer.args.case_id &&
            acceptedSqlApprovalRunId && !acceptedSqlApprovalRunVisible)) {
          preserveCanvasWaitingOnReadFailure();
          schedulePoll(generation);
          return;
        }
        var awaitingTerminalConversation = false;
        if (waitingActionCaseId === composer.args.case_id) {
          var terminalActionExecution = data.messages.find(function (message) {
            if (!message || !(message.kind === "execution" && message.terminal === true)) {
              return false;
            }
            return waitingActionRunId &&
              (message.run_id === waitingActionRunId || message.source === waitingActionRunId) ||
              waitingActionMessageId &&
              message.source_message_id === waitingActionMessageId;
          });
          if (terminalActionExecution) {
            var terminalActionRunId = terminalActionExecution.run_id ||
              terminalActionExecution.source;
            awaitingTerminalConversation = !data.messages.some(function (message) {
              return message &&
                ["investigation", "refused", "publication_error"].includes(message.type) &&
                message.source === terminalActionRunId;
            });
          }
        }
        if (data.complete && awaitingTerminalConversation) {
          terminalConversationWaits += 1;
          if (terminalConversationWaits < 5) {
            preserveCanvasWaitingOnReadFailure();
            schedulePoll(generation);
            return;
          }
          sendingActive = false;
          stopRequested = false;
          activeSendId = null;
          preserveCanvasWaitingOnReadFailure();
          notice.textContent = document.documentElement.lang.toLowerCase().indexOf("ru") === 0
            ? "Run завершён, но итоговое сообщение Case не опубликовано. Повторите чтение или восстановление результата."
            : "The Run is terminal, but its Case summary was not published. Retry reading or result recovery.";
          offerReadRetry(new Error("terminal_publication_pending"), function () {
            return syncCanvasControls(composer.args.case_id);
          });
          setSubmitDisabled(false);
          terminal = true;
          return;
        }
        terminalConversationWaits = 0;
        if (data.complete) {
          sendingActive = false;
          stopRequested = false;
          activeSendId = null;
          setSubmitDisabled(false);
          notice.textContent = "";
          if (canvasChat && composer.args.case_id) {
            beginControlsSync(); setSubmitDisabled(true);
            try {
              await syncCanvasControls(composer.args.case_id);
              manualReadRetries = 0;
            }
            catch (controlError) {
              var retryableTerminalRead = !controlError || !Number.isInteger(controlError.status) ||
                controlError.status >= 500 ||
                controlError.status === 409 && controlError.code === "case_updating";
              if (retryableTerminalRead || !controlError || controlError.code !== "stale_canvas_controls") {
                preserveCanvasWaitingOnReadFailure();
                offerReadRetry(controlError, function () { return syncCanvasControls(composer.args.case_id); });
              }
            }
            finally {
              endControlsSync();
              if (!disposed && workspace.isConnected) setSubmitDisabled(false);
            }
          } else finishPolling();
          terminal = true;
          return;
        }
        manualReadRetries = 0;
        notice.textContent = "";
      } catch (error) {
        if (timedOut && generation === pollGeneration && refresh) {
          failures += 1;
          if (failures < 5 && attempts < refresh.max_attempts) {
            preserveCanvasWaitingOnReadFailure();
            schedulePoll(generation);
            return;
          }
          preserveCanvasWaitingOnReadFailure();
          offerReadRetry(timeoutError || error, function () {
            return syncCanvasControls(composer.args.case_id);
          });
          return;
        }
        if (controller.signal.aborted || generation !== pollGeneration) {
          return;
        }
        if (!isCurrentPageContext(pageContext)) {
          schedulePoll(generation);
          return;
        }
        if (canvasChat && composer.args.case_id &&
            error.status === 409 && error.code === "case_updating") {
          failures += 1;
          preserveCanvasWaitingOnReadFailure();
          schedulePoll(generation);
          return;
        }
        failures += 1;
        var transientPollRead = !error.status || error.status >= 500 ||
          error.status === 409 && error.code === "case_updating";
        if (failures >= 5) {
          preserveCanvasWaitingOnReadFailure();
          offerReadRetry(error, function () { return syncCanvasControls(composer.args.case_id); });
          return;
        }
        if (transientPollRead) {
          preserveCanvasWaitingOnReadFailure();
          offerReadRetry(error, function () {
            return syncCanvasControls(composer.args.case_id);
          }, document.documentElement.lang.toLowerCase().indexOf("ru") === 0
            ? "Не удалось прочитать статус Run. Выполнение не подтверждено; повторите только чтение."
            : "Run status could not be read. Execution is unconfirmed; retry reading only.");
        } else {
          preserveCanvasWaitingOnReadFailure();
          offerReadRetry(error, function () {
            return syncCanvasControls(composer.args.case_id);
          });
          return;
        }
      } finally { clearTimeout(deadline); }
      schedulePoll(generation);
    }
    workspace.querySelectorAll("[data-chat-select-option]").forEach(function (button) {
      button.addEventListener("click", function () {
        var name = button.getAttribute("data-chat-select-name"), value = button.getAttribute("data-chat-select-option");
        var field = composer.fields.find(function (item) { return item.name === name && item.widget === "dropdown"; });
        if (!field || field.readonly || !field.options.some(function (item) { return item.value === value; })) return;
        form.elements.namedItem(name).value = value;
        var group = button.closest(".dropdown");
        group.querySelector("[data-chat-selected-label]").textContent = field.options.find(function (item) { return item.value === value; }).label;
        group.querySelectorAll("[data-chat-select-option]").forEach(function (option) { var active = option === button; option.classList.toggle("active", active); option.setAttribute("aria-checked", String(active)); });
        group.querySelector("[data-chat-select]").focus();
      });
    });
    form.querySelectorAll("textarea").forEach(function (input) {
      function grow() { input.style.height = "auto"; input.style.height = Math.min(input.scrollHeight, 160) + "px"; }
      input.addEventListener("input", grow); grow();
    });
    var composingInputs = new WeakSet();
    function trackCompositionStart(event) {
      if (event.target && event.target.matches("textarea[name=message]")) composingInputs.add(event.target);
    }
    function trackCompositionEnd(event) {
      if (event.target && event.target.matches("textarea[name=message]")) composingInputs.delete(event.target);
    }
    function submitOnEnter(event) {
      var input = event.target && event.target.closest &&
        event.target.closest("[data-beeui-chat] textarea[name=message]");
      if (!input || event.beeuiSubmitOnEnterHandled || event.key !== "Enter" || event.shiftKey ||
          composingInputs.has(input) || event.isComposing || event.keyCode === 229) return;
      var activeWorkspace = input.closest("[data-beeui-chat]");
      if (activeWorkspace !== workspace) return;
      var activeComposer;
      try { activeComposer = JSON.parse(activeWorkspace.getAttribute("data-composer") || "null"); }
      catch (_) { return; }
      if (!activeComposer || activeComposer.submit_on_enter !== true || !input.form) return;
      event.beeuiSubmitOnEnterHandled = true;
      event.preventDefault();
      if (composer.disabled || syncingControls || submit.disabled) {
        var reason = composer.disabled ? "composer_disabled"
          : syncingControls ? "controls_syncing" : "submit_disabled";
        reportSubmitBlock(reason, submitBlockedMessage(reason));
        return;
      }
      input.form.requestSubmit();
    }
    document.addEventListener("compositionstart", trackCompositionStart, true);
    document.addEventListener("compositionend", trackCompositionEnd, true);
    document.addEventListener("keydown", submitOnEnter, true);
    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      if (sendingActive) {
        if (!stopRequested) {
          stopRequested = true;
          setSubmitDisabled(false);
          if (activeSendId) requestSendStop();
        }
        return;
      }
      if (submit.disabled || composer.disabled || syncingControls) {
        var reason = composer.disabled ? "composer_disabled"
          : syncingControls ? "controls_syncing" : "submit_disabled";
        reportSubmitBlock(reason, submitBlockedMessage(reason));
        return;
      }
      composer.fields.forEach(function (field) {
        var input = form.elements.namedItem(field.name);
        if (!input || typeof input.setCustomValidity !== "function") return;
        var valid = !field.required || input.value.trim().length > 0;
        if (valid && field.protocols && field.protocols.length) {
          try {
            var target = new URL(input.value);
            valid = field.protocols.includes(target.protocol.slice(0, -1));
            if (field.origin_only) valid = valid && !target.username && !target.password && target.pathname === "/" && !target.search && !target.hash;
          } catch (_) { valid = false; }
        }
        input.setCustomValidity(valid ? "" : field.invalid_message);
      });
      if (!form.checkValidity()) {
        var invalid = form.querySelector(":invalid"), settings = invalid && invalid.closest(".offcanvas");
        if (settings && window.bootstrap) {
          settings.addEventListener("shown.bs.offcanvas", function () { form.reportValidity(); }, { once: true });
          window.bootstrap.Offcanvas.getOrCreateInstance(settings).show();
        } else { form.reportValidity(); notice.textContent = invalid ? invalid.validationMessage : labels.failed; }
        return;
      }
      var currentUrl = new URL(window.location.href);
      var controlsPreflighted = false;
      if (canvasChat && currentUrl.searchParams.has("message_page") && composer.args.case_id) {
        var historicalCaseId = composer.args.case_id;
        setSubmitDisabled(true);
        try {
          await syncCanvasControls(historicalCaseId);
        } catch (readError) {
          notice.textContent = readError.code === "case_updating"
            ? (document.documentElement.lang.toLowerCase().indexOf("ru") === 0
              ? "Состояние Case обновляется. Повторите отправку после обновления."
              : "The Case is updating. Retry after it refreshes.")
            : labels.failed;
          setSubmitDisabled(false);
          return;
        }
        if (disposed || composer.args.case_id !== historicalCaseId ||
            new URL(window.location.href).searchParams.get("run_id") !== historicalCaseId) {
          setSubmitDisabled(false);
          return;
        }
        controlsPreflighted = true;
        setSubmitDisabled(false);
      }
      waitingActionCaseId = null;
      waitingActionMessageId = null;
      waitingActionRunId = null;
      waitingActionLifecycleKey = null;
      waitingActionLifecycleSeen = false;
      if (canvasChat && composer.args.case_id && !controlsPreflighted) {
        setSubmitDisabled(true);
        setCanvasWaiting("sending");
        try {
          await syncCanvasControls(composer.args.case_id);
        } catch (preflightError) {
          setCanvasWaiting("");
          setSubmitDisabled(false);
          if (!preflightError || preflightError.code !== "stale_canvas_controls") {
            offerReadRetry(preflightError, function () {
              return syncCanvasControls(composer.args.case_id);
            });
          }
          return;
        }
        if (disposed || !workspace.isConnected || !canvasChat ||
            new URL(window.location.href).searchParams.get("run_id") !== composer.args.case_id) {
          setCanvasWaiting("");
          setSubmitDisabled(false);
          return;
        }
      }
      var submittedUrl = new URL(window.location.href);
      var submittedScroll = workspace.querySelector(".beeui-chat-messages");
      var submittedViewport = captureChatViewport(submittedScroll);
      setSubmitDisabled(true);
      acceptedActionCaseId = null;
      setCanvasWaiting("sending");
      clearTimeout(timer);
      controller.abort();
      notice.textContent = "";
      var headerWorkspace = canvasChat && workspace.closest("[data-canvas-workspace]");
      var headerTitle = headerWorkspace && headerWorkspace.querySelector("[data-workspace-case-title][data-workspace-title-rename]");
      if (headerTitle) {
        headerTitle.disabled = true;
        headerTitle.setAttribute("aria-busy", "true");
      }
      var fieldValues = {};
      composer.fields.forEach(function (field) { fieldValues[field.name] = form.elements.namedItem(field.name).value; });
      var actionId = composer.action_id;
      var payload = Object.assign({}, composer.args, fieldValues);
      var currentCaseId = composer.args.case_id;
      var messageInput = form.elements.namedItem("message");
      var sentMessage = messageInput && messageInput.value;
      var postAttempted = false;
      var priorMessageIds = new Set(Array.from(workspace.querySelectorAll("[data-chat-messages] [data-message-id]"), function (node) { return node.getAttribute("data-message-id"); }));
      var pendingBubble = null;
      var pendingId = "pending-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);
      function activePendingBubbles() {
        return Array.from(workspace.querySelectorAll("[data-chat-pending]")).filter(function (node) {
          return node.dataset.chatPendingId === pendingId;
        });
      }
      function removePendingBubbles() {
        activePendingBubbles().forEach(function (node) { node.remove(); });
      }
      if (sentMessage && messageInput.tagName === "TEXTAREA") {
        pendingBubble = document.createElement("div");
        pendingBubble.className = "chat-bubble chat-bubble-me";
        pendingBubble.setAttribute("data-chat-pending", "");
        pendingBubble.dataset.chatPendingId = pendingId;
        var pendingBody = document.createElement("div");
        pendingBody.className = "chat-bubble-body";
        pendingBody.textContent = composer.redact_pending && mayCarrySecret(sentMessage)
          ? (labels.pending || "Pending")
          : sentMessage;
        pendingBubble.append(pendingBody);
        var scroll = workspace.querySelector(".beeui-chat-messages");
        var viewport = captureChatViewport(scroll);
        workspace.querySelector("[data-chat-messages]").append(pendingBubble);
        restoreChatViewport(scroll, viewport);
        var newMessages = workspace.querySelector("[data-chat-new-messages]");
        if (newMessages && !isLatestMessageRead(submittedViewport)) newMessages.hidden = false;
        messageInput.value = "";
        messageInput.dispatchEvent(new Event("input", { bubbles: true }));
        pageTabDrafts.delete(pageTabsDraftKey(workspace.closest("[data-beeui-page-tabs-surface]") || workspace, pageTabState.currentUrl));
      }
      if (messageInput && composer.sensitive) {
        messageInput.value = "";
        messageInput.dispatchEvent(new Event("input", { bubbles: true }));
        pageTabDrafts.delete(pageTabsDraftKey(workspace.closest("[data-beeui-page-tabs-surface]") || workspace, pageTabState.currentUrl));
      }
      sendingActive = Boolean(composer.cancel_action_id);
      stopRequested = false;
      stopRequestPending = false;
      activeSendId = null;
      if (sendingActive) setSubmitDisabled(false);
      Promise.resolve().then(function () {
        return requestBoundedAction("execute", { action_id: actionId, payload: payload }, document.documentElement.lang, function () { postAttempted = true; });
      }).then(async function (response) {
        if (disposed) return;
        if (response.ok !== true) {
          var rejected = new Error("Action refused");
          rejected.code = response.error && response.error.code;
          throw rejected;
        }
        acceptedActionCaseId = currentCaseId;
        var acceptedMessage = response.data && response.data.accepted_message;
        var acceptedMessageType = response.data && response.data.accepted_message_type;
        waitingActionCaseId = currentCaseId;
        waitingActionMessageId = response.data && typeof response.data.accepted_message_id === "string"
          ? response.data.accepted_message_id
          : null;
        activeSendId = acceptedMessageType === "investigation_request"
          ? waitingActionMessageId : null;
        waitingActionRunId = null;
        waitingActionLifecycleKey = null;
        waitingActionLifecycleSeen = false;
        if (new URL(window.location.href).searchParams.has("message_page")) {
          var acceptedOnHistoryPage = workspace.querySelector("[data-chat-new-messages]");
          if (acceptedOnHistoryPage) acceptedOnHistoryPage.hidden = false;
        }
        if (acceptedMessageType === "investigation_request") setCanvasWaiting("starting");
        else setCanvasWaiting("processing");
        if (stopRequested && activeSendId) await requestSendStop();
        var acceptedPending = activePendingBubbles();
        if (acceptedPending.length && typeof acceptedMessage === "string" && acceptedMessage.length <= 2048) {
          acceptedPending.forEach(function (bubble) {
            bubble.querySelector(".chat-bubble-body").textContent = acceptedMessage;
          var acceptedMessageId = response.data && response.data.accepted_message_id;
          if (typeof acceptedMessageId === "string" && /^[0-9a-f]{32}$/.test(acceptedMessageId) &&
              acceptedMessageType === "investigation_request") {
            bubble.id = "chat-message-" + acceptedMessageId;
            bubble.setAttribute("data-message-id", acceptedMessageId);
            bubble.dataset.messageType = acceptedMessageType;
          }
            bubble.removeAttribute("data-chat-pending");
            bubble.removeAttribute("data-chat-pending-id");
          });
        }
        if (composer.navigate) {
          var value = response.data && response.data[composer.navigate.result_key];
          if (typeof value !== "string" || !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/.test(value)) throw new Error("Invalid result identity");
          var url = safeUrl(composer.navigate.href);
          url.searchParams.set(composer.navigate.param, value);
          if (canvasChat) {
            var changedCase = composer.args[composer.navigate.result_key] !== value;
            if (changedCase) {
              refreshWorkspace(url, "push", null, true);
              return;
            }
            beginControlsSync(); setSubmitDisabled(true);
            syncCanvasControls(value).then(function () {
              window.history.pushState({}, "", url.href);
            }).catch(function (error) {
              if (isCaseUpdatingRead(error)) {
                return;
              } else if (!error || error.code !== "stale_canvas_controls") {
                offerReadRetry(error, function () { return syncCanvasControls(value); });
              }
            }).finally(function () {
              endControlsSync();
              setSubmitDisabled(false);
            });
          } else refreshWorkspace(url, "push");
        } else {
          if (canvasChat && currentCaseId) {
            var controlsSynced = false;
            var caseReadPending = false;
            beginControlsSync();
            setSubmitDisabled(true);
            try {
              await syncCanvasControls(currentCaseId);
              controlsSynced = true;
            } catch (readError) {
              if (isCaseUpdatingRead(readError)) {
                caseReadPending = true;
              } else if (readError && readError.code === "stale_canvas_controls" &&
                  composer.args.case_id === currentCaseId &&
                  new URL(window.location.href).searchParams.get("run_id") === currentCaseId) {
                caseReadPending = true;
              } else if (!Number.isInteger(readError && readError.status) || readError.status >= 500) {
                caseReadPending = true;
              } else if (!readError || readError.code !== "stale_canvas_controls") {
                offerReadRetry(readError, function () { return syncCanvasControls(currentCaseId); });
              }
            } finally {
              endControlsSync();
              if (!disposed && workspace.isConnected) setSubmitDisabled(false);
            }
            if (submittedUrl.searchParams.has("message_page")) {
              var unreadAfterHistorySend = workspace.querySelector("[data-chat-new-messages]");
              if (unreadAfterHistorySend) unreadAfterHistorySend.hidden = false;
            }
            if ((controlsSynced || caseReadPending) && !disposed && workspace.isConnected) {
              if (!submittedUrl.searchParams.has("message_page")) {
                refreshWorkspace(submittedUrl, "replace", null, false, submittedViewport);
              }
            }
          } else {
            refreshWorkspace(submittedUrl, "none", null, false, submittedViewport);
          }
        }
      }).catch(async function (error) {
        if (disposed) {
          if (sentMessage && !composer.sensitive) {
            document.querySelectorAll("[data-beeui-chat]").forEach(function (activeWorkspace) {
              var activeComposer;
              try { activeComposer = JSON.parse(activeWorkspace.getAttribute("data-composer") || "null"); }
              catch (_) { return; }
              if (!activeComposer || activeComposer.args.case_id !== currentCaseId || activeComposer.sensitive) return;
              var activeForm = activeWorkspace.querySelector("[data-chat-composer]");
              var activeInput = activeForm && activeForm.elements.namedItem("message");
              var activeSurface = activeWorkspace.closest("[data-beeui-page-tabs-surface]") || activeWorkspace;
              pageTabDrafts.set(pageTabsDraftKey(activeSurface, pageTabState.currentUrl), sentMessage);
              if (activeInput && !activeInput.value) {
                activeInput.value = sentMessage;
                activeInput.dispatchEvent(new Event("input", { bubbles: true }));
              }
              activeWorkspace.querySelectorAll("[data-chat-pending-id]").forEach(function (node) {
                if (node.dataset.chatPendingId === pendingId) node.remove();
              });
              var activeSubmit = activeForm && activeForm.querySelector('button[type="submit"]');
              if (activeSubmit && activeComposer.disabled !== true) activeSubmit.disabled = false;
            });
          }
          return;
        }
        if (error && error.code === "stale_canvas_controls") {
          removePendingBubbles();
          if (!postAttempted && messageInput && sentMessage && !composer.sensitive) {
            messageInput.value = sentMessage;
            messageInput.dispatchEvent(new Event("input", { bubbles: true }));
          }
          reportSubmitBlock(
            "stale_canvas_controls",
            document.documentElement.lang.toLowerCase().indexOf("ru") === 0
              ? "Управление кейсом устарело. Черновик сохранён; повторите только чтение."
              : "Case controls are stale. Your draft is preserved; retry reading before submitting."
          );
          if (!disposed && workspace.isConnected) setSubmitDisabled(false);
          return;
        }
        setCanvasWaiting("");
        var definitelyRejected = error && [
          "input_not_saved",
          "login_approval_required",
          "login_post_approval_required",
          "case_conflict"
        ].includes(error.code);

        if (canvasChat && !postAttempted && error &&
            ["case_updating", "canvas_read_unavailable"].includes(error.code)) {
          removePendingBubbles();
          if (messageInput && sentMessage && !composer.sensitive) {
            messageInput.value = sentMessage;
            messageInput.dispatchEvent(new Event("input", { bubbles: true }));
          }
          reportSubmitBlock(
            "controls_read_failure",
            document.documentElement.lang.toLowerCase().indexOf("ru") === 0
              ? "Не удалось прочитать актуальное управление кейсом. Черновик сохранён; повторите только чтение."
              : "Current Case controls could not be read. Your draft is preserved; retry reading only."
          );
          offerReadRetry(error, function () { return syncCanvasControls(currentCaseId); });
          setSubmitDisabled(false);
          return;
        }

        if (canvasChat && !postAttempted && error && error.code === "case_changed") {
          removePendingBubbles();
          if (messageInput && sentMessage && !composer.sensitive) {
            messageInput.value = sentMessage;
            messageInput.dispatchEvent(new Event("input", { bubbles: true }));
          }
          reportSubmitBlock(
            "case_changed",
            document.documentElement.lang.toLowerCase().indexOf("ru") === 0
              ? "Текущий кейс изменился. Черновик сохранён; проверьте кейс перед отправкой."
              : "The current Case changed. Your draft is preserved; review the Case before submitting."
          );
          setSubmitDisabled(false);
          return;
        }

        if (definitelyRejected) {
          removePendingBubbles();
          if (messageInput && sentMessage && !composer.sensitive) {
            messageInput.value = sentMessage;
            messageInput.dispatchEvent(new Event("input", { bubbles: true }));
          }
        } else if (!postAttempted && messageInput && sentMessage && !composer.sensitive && !messageInput.value) {
          messageInput.value = sentMessage;
          messageInput.dispatchEvent(new Event("input", { bubbles: true }));
          removePendingBubbles();
        } else if (pendingBubble) {
          activePendingBubbles().forEach(function (bubble) {
            bubble.setAttribute("data-chat-send-uncertain", "");
          });
        }

        var stateConflict = error && ["revision_conflict", "case_conflict", "case_updating"].includes(error.code);
        var confirmedSaved = false;
        var reconciliationError = null;
        if (currentCaseId && sentMessage && !definitelyRejected) {
          try {
            var historyPresentation;
            if (canvasChat) {
              var reconciled = await syncCanvasControls(currentCaseId);
              historyPresentation = reconciled.data.presentation;
            } else {
              var canvasRoot = workspace.closest("[data-canvas-workspace]");
              var historyUrl = messageUrl(canvasRoot && canvasRoot.dataset.workspaceStatusHref || refresh && refresh.href || window.location.href);
              historyUrl.search = "";
              historyUrl.searchParams.set("run_id", currentCaseId);
              historyUrl.searchParams.set("lang", document.documentElement.lang === "ru" ? "ru" : "en");
              var historyResponse = await fetch(historyUrl.href, { credentials: "same-origin", cache: "no-store", redirect: "error" });
              var historyContentType = (historyResponse.headers.get("content-type") || "").toLowerCase();
              var historyEnvelope = historyContentType.startsWith("application/json")
                ? await boundedJson(historyResponse.clone())
                : null;
              historyPresentation = historyEnvelope && historyEnvelope.ok === true && historyEnvelope.data && historyEnvelope.data.presentation;
              if (!historyPresentation && historyContentType.startsWith("text/html")) {
                var historyDocument = new DOMParser().parseFromString(await historyResponse.text(), "text/html");
                var historyWorkspace = historyDocument.querySelector("[data-beeui-chat]");
                if (historyWorkspace) {
                  var historyMessages = JSON.parse(historyWorkspace.getAttribute("data-messages") || "null");
                  if (Array.isArray(historyMessages)) historyPresentation = { messages: historyMessages };
                }
              }
            }
            if (!historyPresentation || !Array.isArray(historyPresentation.messages) ||
                canvasChat && workspace.closest("[data-canvas-workspace]").dataset.workspaceCaseId !== currentCaseId || composer.args.case_id !== currentCaseId) throw new Error("Conversation history unavailable");
            var savedOperatorMessage = historyPresentation.messages.find(function (message) {
              return message.sender === "operator" && message.text === sentMessage && !priorMessageIds.has(message.id);
            });
            confirmedSaved = Boolean(savedOperatorMessage);
            if (savedOperatorMessage && savedOperatorMessage.type === "investigation_request") {
              activeSendId = savedOperatorMessage.id;
              if (stopRequested) await requestSendStop();
            }
            var viewingHistory = new URL(window.location.href).searchParams.has("message_page");
            if (!viewingHistory) {
              renderMessages(historyPresentation.messages);
              renderMessagePagination(historyPresentation.message_pagination);
            } else if (confirmedSaved) {
              var historyNotice = workspace.querySelector("[data-chat-new-messages]");
              if (historyNotice) historyNotice.hidden = false;
            }
            removePendingBubbles();
          } catch (readError) { reconciliationError = readError; }
        }
        if (stateConflict && canvasChat && currentCaseId) {
          try { await syncCanvasControls(currentCaseId); } catch (controlError) {
            if (controlError && controlError.code) {
              error = controlError;
              stateConflict = ["revision_conflict", "case_conflict", "case_updating"].includes(error.code);
            }
          }
        }

        if (!confirmedSaved || definitelyRejected) {
          sendingActive = false;
          stopRequested = false;
          activeSendId = null;
        }
        if (sentMessage && !composer.sensitive && !confirmedSaved && !reconciliationError) {
          document.querySelectorAll("[data-beeui-chat]").forEach(function (activeWorkspace) {
            var activeComposer;
            try { activeComposer = JSON.parse(activeWorkspace.getAttribute("data-composer") || "null"); }
            catch (_) { return; }
            if (!activeComposer || activeComposer.args.case_id !== currentCaseId) return;
            var activeForm = activeWorkspace.querySelector("[data-chat-composer]");
            var activeInput = activeForm && activeForm.elements.namedItem("message");
            var activeSurface = activeWorkspace.closest("[data-beeui-page-tabs-surface]") || activeWorkspace;
            pageTabDrafts.set(pageTabsDraftKey(activeSurface, pageTabState.currentUrl), sentMessage);
            if (activeInput && !activeInput.value) {
              activeInput.value = sentMessage;
              activeInput.dispatchEvent(new Event("input", { bubbles: true }));
            }
          });
        }

        notice.setAttribute("role", "alert");
        if (reconciliationError && canvasChat && reconciliationError.code !== "stale_canvas_controls") {
          if (messageInput && sentMessage && !composer.sensitive && !messageInput.value) {
            messageInput.value = sentMessage;
            messageInput.dispatchEvent(new Event("input", { bubbles: true }));
          }
          var reconciliationRetryMessage = reconciliationError.code === "case_updating"
            ? (document.documentElement.lang.toLowerCase().indexOf("ru") === 0
              ? "Кейс обновляется. Результат отправки не подтверждён. Повторите только чтение; действие не будет отправлено снова."
              : "The Case is being updated. The submission outcome is unconfirmed. Retry reading only; the action will not be sent again.")
            : document.documentElement.lang.toLowerCase().indexOf("ru") === 0
              ? "Результат отправки не подтверждён. Повторите только чтение; действие не будет отправлено снова."
              : "The submission outcome is unconfirmed. Retry reading only; the action will not be sent again.";
          offerReadRetry(
            reconciliationError,
            function () { return syncCanvasControls(currentCaseId); },
            reconciliationRetryMessage
          );
          setSubmitDisabled(false);
          return;
        }
        notice.textContent = error && error.code === "case_updating"
          ? (document.documentElement.lang.toLowerCase().indexOf("ru") === 0
            ? "Кейс обновляется. Действие отклонено; повторите только чтение."
            : "The Case is being updated. The action was rejected; retry reading only.")
          : confirmedSaved
          ? (document.documentElement.lang.toLowerCase().indexOf("ru") === 0
            ? "Сообщение сохранено. Состояние Case обновлено; повторная отправка не выполнялась."
            : "The message was saved. Case state was refreshed; the action was not sent again.")
          : stateConflict
            ? (document.documentElement.lang.toLowerCase().indexOf("ru") === 0
              ? "Состояние Case изменилось. История и управление обновлены. Проверьте чат перед новым действием."
              : "The Case changed. History and controls were refreshed. Review the chat before taking another action.")
            : postAttempted && sentMessage && !definitelyRejected
              ? (document.documentElement.lang.toLowerCase().indexOf("ru") === 0
                ? "Результат отправки не подтверждён. История проверена; если сообщения нет, черновик восстановлен. Повторная отправка не выполнялась."
                : "The submission outcome is unconfirmed. History was checked; if the message is absent, the draft was restored. It was not sent again.")
              : actionFailure(error);
        setSubmitDisabled(false); controller = new AbortController();
      }).finally(function () {
        if (headerTitle && headerWorkspace && workspace.isConnected &&
            typeof headerWorkspace.beeuiRefreshCaseHeader === "function") {
          headerWorkspace.beeuiRefreshCaseHeader();
        }
      });
    });
    workspace.beeuiChatCleanup = function () {
      disposed = true;
      if (closeContextModal) closeContextModal();
      clearTimeout(timer);
      deferredSummaryTimers.forEach(function (deferredTimer) {
        clearTimeout(deferredTimer);
      });
      deferredSummaryTimers.clear();
      controller.abort();
      inspection.cancel();
      delete workspace.beeuiOpenExecutionInspector;
      cardTooltips(workspace, true);
      document.removeEventListener("compositionstart", trackCompositionStart, true);
      document.removeEventListener("compositionend", trackCompositionEnd, true);
      document.removeEventListener("keydown", submitOnEnter, true);
      window.removeEventListener("pagehide", workspace.beeuiChatCleanup);
    };
    window.addEventListener("pagehide", workspace.beeuiChatCleanup, { once: true });
    if (refresh) {
      pollGeneration += 1;
      poll(pollGeneration);
    } else if (canvasChat && composer.args.case_id) {
      syncCanvasControls(composer.args.case_id).catch(function (error) {
        if (isCaseUpdatingRead(error)) {
          return;
        } else if (!error || error.code !== "stale_canvas_controls") {
          offerReadRetry(error, function () { return syncCanvasControls(composer.args.case_id); });
        }
      });
    }
  }

  function initCanvasChat(chat) {
    var dock = chat.querySelector("[data-canvas-chat-dock]");
    var icon = dock.querySelector("i");
    var sizeKey = "beeui-canvas-chat-size:" + location.pathname + ":" + chat.closest("[data-canvas-workspace]").id;
    function applySize(width, height) {
      var bounds = chat.parentElement.getBoundingClientRect();
      if (Number.isFinite(width)) chat.style.setProperty("--beeui-user-chat-width", Math.max(200, Math.min(width, bounds.width - 16)) + "px");
      if (Number.isFinite(height)) chat.style.setProperty("--beeui-user-chat-height", Math.max(160, Math.min(height, bounds.height - 16)) + "px");
    }
    try {
      var savedSize = JSON.parse(localStorage.getItem(sizeKey));
      if (savedSize) applySize(savedSize.width, savedSize.height);
    } catch (_) {}
    chat.querySelectorAll("[data-chat-resize]").forEach(function (handle) {
      handle.addEventListener("pointerdown", function (event) {
        if (event.button !== 0 || chat.dataset.mode === "compact") return;
        event.preventDefault();
        var rect = chat.getBoundingClientRect(), startX = event.clientX, startY = event.clientY;
        var edge = handle.dataset.chatResize;
        handle.setPointerCapture(event.pointerId);
        function move(e) {
          var dx = e.clientX - startX;
          var factor = chat.dataset.mode === "docked" ? 1 : 2;
          applySize(edge === "top" ? rect.width : rect.width + (edge === "left" ? -dx : dx) * factor,
            edge === "top" ? rect.height - (e.clientY - startY) : rect.height);
        }
        function end() {
          handle.removeEventListener("pointermove", move);
          handle.removeEventListener("pointerup", end);
          handle.removeEventListener("pointercancel", end);
          try { localStorage.setItem(sizeKey, JSON.stringify({ width: parseFloat(chat.style.getPropertyValue("--beeui-user-chat-width")), height: parseFloat(chat.style.getPropertyValue("--beeui-user-chat-height")) })); } catch (_) {}
        }
        handle.addEventListener("pointermove", move);
        handle.addEventListener("pointerup", end);
        handle.addEventListener("pointercancel", end);
      });
    });
    var overlays = ".modal.show, .modal-backdrop, .offcanvas.show, .offcanvas.showing, " +
      ".offcanvas-backdrop, .dropdown-menu.show, .popover.show";
    function place(mode) {
      var docked = mode === "docked";
      var label = docked ? dock.dataset.centerLabel : dock.dataset.dockLabel;
      chat.dataset.mode = mode;
      dock.setAttribute("aria-label", label);
      dock.title = label;
      icon.classList.toggle("ti-layout-sidebar-left-expand", !docked);
      icon.classList.toggle("ti-layout-sidebar-left-collapse", docked);
    }
    dock.addEventListener("click", function () {
      place(chat.dataset.mode === "docked" ? "expanded" : "docked");
    });
    chat.addEventListener("click", function (event) {
      var button = event.target.closest("[data-canvas-chat-hint]");
      if (!button || !chat.contains(button) || button.hasAttribute("data-workspace-tool")) return;
      var input = chat.querySelector("textarea[name=message]");
      if (!input) return;
      input.value = button.getAttribute("data-canvas-chat-hint") || "";
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.focus();
      if (input.form && typeof input.form.requestSubmit === "function") input.form.requestSubmit();
    });
    function compactFocusTarget() {
      return chat.querySelector("button[type=submit]:not(:disabled)");
    }
    chat.addEventListener("click", function (event) {
      if (chat.dataset.mode !== "compact" || event.defaultPrevented ||
          event.target.closest("a, button, input, select, textarea, label, summary, [contenteditable=true]")) return;
      place("expanded");
    });
    chat.addEventListener("focusin", function (event) {
      if (chat.dataset.mode === "compact" && event.target.matches("textarea[name=message]")) {
        place("expanded");
      }
    });
    chat.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && !event.defaultPrevented && chat.dataset.mode === "expanded" &&
          !event.target.closest(".modal, .offcanvas, .dropdown-menu") &&
          !document.querySelector(overlays)) {
        event.stopPropagation();
        place("compact");
        compactFocusTarget()?.focus();
      }
    });
    function outsideClick(event) {
      if (chat.dataset.mode !== "expanded" || event.detail === 0 ||
          chat.contains(event.target) || document.querySelector(overlays)) return;
      var focused = document.activeElement;
      place("compact");
      if (chat.contains(focused) && !focused.getClientRects().length) compactFocusTarget()?.focus();
    }
    document.addEventListener("click", outsideClick, true);
    return function () {
      document.removeEventListener("click", outsideClick, true);
    };
  }

  function initCanvasWorkspace(workspace) {
    if (workspace.dataset.initialized) return;
    workspace.dataset.initialized = "true";
    var bootstrap = !workspace.dataset.workspaceCaseId;
    var createButton = workspace.querySelector("[data-workspace-new-case]");
    var emptyAfterDeleteKey = "beeui-empty-after-delete:" + location.pathname;
    var keepEmptyAfterDelete = bootstrap && sessionStorage.getItem(emptyAfterDeleteKey) === "1";
    var caseError = workspace.querySelector("[data-workspace-case-error]");
    function showCaseError(message) {
      if (!caseError) return;
      caseError.textContent = message;
      caseError.hidden = !message;
    }
    function createCase(openInNewTab) {
      if (createButton.disabled) return;
      var action;
      try { action = JSON.parse(createButton.getAttribute("data-workspace-new-case")); } catch (_) { return; }
      if (!action || typeof action.action_id !== "string" || !/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$/.test(action.action_id) || !action.args) return;
      var newTab = null;
      if (openInNewTab) {
        newTab = window.open("about:blank", "_blank");
        if (!newTab) {
          showCaseError(document.documentElement.lang === "ru"
            ? "Браузер заблокировал новую вкладку. Разрешите всплывающие окна и повторите."
            : "The browser blocked the new tab. Allow pop-ups and try again.");
          return;
        }
        newTab.opener = null;
      }
      createButton.disabled = true;
      showCaseError("");
      var status = workspace.querySelector("[data-workspace-bootstrap-status]");
      if (status) status.hidden = false;
      if (bootstrap) createButton.hidden = true;
      var postAttempted = false;
      (async function () {
        if (!bootstrap) {
          var statusHref = workspace.dataset.workspaceStatusHref;
          var prefix = document.body.getAttribute("data-beeui-route-prefix") || "";
          if (prefix && statusHref && statusHref.charAt(0) === "/" &&
              statusHref.indexOf(prefix + "/") !== 0 && statusHref !== prefix) {
            statusHref = prefix + statusHref;
          }
          var statusUrl = new URL(statusHref || "", window.location.href);
          statusUrl.searchParams.set("run_id", workspace.dataset.workspaceCaseId || "");
          statusUrl.searchParams.set("lang", document.documentElement.lang === "ru" ? "ru" : "en");
          statusUrl.searchParams.set("canvas", "controls");
          var statusResponse = await fetch(statusUrl.href, { credentials: "same-origin", cache: "no-store", redirect: "error" });
          var statusEnvelope = await statusResponse.json().catch(function () { return {}; });
          var freshAction = statusEnvelope.data && statusEnvelope.data.case_selector && statusEnvelope.data.case_selector.new_action;
          if (!statusResponse.ok || statusEnvelope.ok !== true || !freshAction ||
              typeof freshAction.action_id !== "string" ||
              !/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$/.test(freshAction.action_id) ||
              !freshAction.args || typeof freshAction.args !== "object" ||
              Array.isArray(freshAction.args)) {
            var refreshFailure = new Error("Case creation authorization unavailable");
            refreshFailure.code = statusEnvelope.error && statusEnvelope.error.code;
            throw refreshFailure;
          }
          action = freshAction;
        }
        return requestBoundedAction("execute", { action_id: action.action_id, payload: action.args }, document.documentElement.lang, function () { postAttempted = true; });
      })().then(function (response) {
        if (!response || response.ok !== true) {
          var refused = new Error("Case creation was not confirmed");
          refused.code = response && response.error && response.error.code;
          throw refused;
        }
        var caseId = response && response.ok === true && response.data && response.data.case_id;
        if (typeof caseId !== "string" || !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/.test(caseId)) throw new Error("Invalid Case identity");
        var url = new URL(window.location.href);
        var lang = url.searchParams.get("lang");
        url.search = "";
        url.searchParams.set("run_id", caseId);
        if (lang) url.searchParams.set("lang", lang);
        url.hash = "";
        if (newTab) newTab.location.replace(url.href);
        else if (bootstrap) window.location.replace(url.href);
        else window.location.assign(url.href);
      }).catch(function (error) {
        if (newTab && !newTab.closed) newTab.close();
        var ru = document.documentElement.lang.toLowerCase().indexOf("ru") === 0;
        if (postAttempted && !(error && error.code === "action_expired")) {
          if (error && Number.isInteger(error.status) &&
              error.status >= 400 && error.status < 500 && error.status !== 408) {
            createButton.disabled = false;
            createButton.hidden = false;
            if (status) status.hidden = true;
            showCaseError(ru
              ? "Сервер подтвердил отказ создания кейса. Кейс не создан; нажмите «+», чтобы повторить."
              : "The server confirmed Case creation was refused. No Case was created; click + to retry.");
            if (bootstrap) createButton.focus();
            return;
          }
          createButton.disabled = true;
          createButton.hidden = false;
          if (status) status.hidden = true;
          showCaseError(ru
            ? "Не удалось подтвердить создание кейса. Проверьте список кейсов, прежде чем повторять."
            : "Could not confirm Case creation. Check the Case list before retrying.");
          var casesToggle = workspace.querySelector("[data-workspace-cases-toggle]");
          if (casesToggle) casesToggle.click();
          return;
        }
        createButton.disabled = false;
        createButton.hidden = false;
        if (status) status.hidden = true;
        showCaseError(error && error.code === "action_expired"
          ? (ru ? "Срок действия разрешения на создание кейса истёк. Кейс не создан; нажмите «+» ещё раз." : "Case creation authorization expired. No Case was created; click + to retry.")
          : (ru ? "Не удалось обновить разрешение на создание кейса. Кейс не создан; повторите попытку." : "Could not refresh Case creation authorization. No Case was created; try again."));
        if (bootstrap) createButton.focus();
      });
    }
    if (createButton) createButton.addEventListener("click", function (event) {
      if (event.button !== 0) return;
      if (keepEmptyAfterDelete) {
        keepEmptyAfterDelete = false;
        sessionStorage.removeItem(emptyAfterDeleteKey);
      }
      createCase();
    });
    if (createButton) createButton.addEventListener("auxclick", function (event) {
      if (event.button !== 1) return;
      event.preventDefault();
      createCase(true);
    });
    var closeRowOverlay = null;
    function openRowOverlay(toggle, root) {
      if (closeRowOverlay) {
        var same = toggle.getAttribute("aria-expanded") === "true";
        closeRowOverlay();
        if (same) return;
      }
      var parent = toggle.parentElement, menu = parent.querySelector(".dropdown-menu");
      if (!menu) return;
      var listeners = new AbortController(), observer;
      var options = { signal: listeners.signal };
      function close(focus) {
        if (!closeRowOverlay) return;
        closeRowOverlay = null;
        listeners.abort(); observer.disconnect();
        menu.classList.remove("show", "beeui-workspace-row-overlay");
        menu.style.removeProperty("left"); menu.style.removeProperty("top");
        if (parent.isConnected) parent.append(menu); else menu.remove();
        toggle.setAttribute("aria-expanded", "false");
        if (focus !== false && toggle.isConnected) toggle.focus({ preventScroll: true });
      }
      closeRowOverlay = close;
      document.body.append(menu);
      menu.classList.add("show", "beeui-workspace-row-overlay");
      toggle.setAttribute("aria-expanded", "true");
      var anchor = toggle.getBoundingClientRect(), rect = menu.getBoundingClientRect(), margin = 8;
      var left = anchor.right + rect.width <= window.innerWidth - margin ? anchor.right : anchor.left - rect.width;
      var top = anchor.top + rect.height <= window.innerHeight - margin ? anchor.top : anchor.top - rect.height;
      menu.style.left = Math.max(margin, Math.min(left, window.innerWidth - rect.width - margin)) + "px";
      menu.style.top = Math.max(margin, Math.min(top, window.innerHeight - rect.height - margin)) + "px";
      var firstAction = menu.querySelector("button:not(:disabled)");
      if (firstAction) firstAction.focus({ preventScroll: true });
      menu.addEventListener("click", function (click) {
        var action = click.target.closest("[data-workspace-rename], [data-workspace-delete]");
        if (!action || action.disabled) return;
        click.stopPropagation(); close(false); action.click();
      }, options);
      document.addEventListener("pointerdown", function (outside) {
        if (!menu.contains(outside.target) && !toggle.contains(outside.target)) close();
      }, options);
      window.addEventListener("keydown", function (keyEvent) {
        if (keyEvent.key === "Escape") { keyEvent.preventDefault(); keyEvent.stopImmediatePropagation(); close(); }
      }, { signal: listeners.signal, capture: true });
      var scrollList = root.querySelector("[data-workspace-case-list]");
      var listTop = scrollList && scrollList.scrollTop, scrollX = window.scrollX, scrollY = window.scrollY;
      window.addEventListener("scroll", function (scrollEvent) {
        if ((scrollEvent.target === scrollList && scrollList.scrollTop !== listTop) || window.scrollX !== scrollX || window.scrollY !== scrollY) close();
      }, { signal: listeners.signal, capture: true });
      window.addEventListener("resize", function () { close(); }, options);
      window.addEventListener("pagehide", function () { close(false); }, options);
      observer = new MutationObserver(function () { if (!root.isConnected || !parent.isConnected) close(false); });
      observer.observe(document.body, { childList: true, subtree: true });
    }
    if (bootstrap) {
      var launcherList = workspace.querySelector("[data-workspace-case-list]");
      var launcherSearch = workspace.querySelector("[data-workspace-case-search]");
      var launcherStatus = workspace.querySelector("[data-workspace-cases-status]");
      var launcherRetry = workspace.querySelector("[data-workspace-cases-retry]");
      if (launcherList && launcherSearch && launcherList.dataset.workspaceCasesHref) {
        var launcherCursor = null, launcherQuery = "", launcherGeneration = 0, launcherPending = false, launcherRestart = false, launcherTimer = null;
        async function loadLauncherCases(reset, retryCount) {
          if (launcherPending) { if (reset) launcherRestart = true; return; }
          if (!reset && !launcherCursor) return;
          var generation = launcherGeneration, requestedQuery = launcherQuery;
          launcherPending = true;
          if (launcherStatus) launcherStatus.textContent = document.documentElement.lang === "ru" ? "Загрузка Cases…" : "Loading Cases…";
          if (launcherRetry) launcherRetry.hidden = true;
          try {
            var url = new URL(messageUrl(launcherList.dataset.workspaceCasesHref));
            url.searchParams.set("lang", document.documentElement.lang === "ru" ? "ru" : "en");
            if (requestedQuery) url.searchParams.set("q", requestedQuery);
            if (!reset && launcherCursor) url.searchParams.set("cursor", launcherCursor);
            var response = await fetch(url.href, { credentials: "same-origin", cache: "no-store", redirect: "error" });
            var envelope = await boundedJson(response);
            if (!envelope.ok || !envelope.data || !Array.isArray(envelope.data.items) || envelope.data.items.length > 10) throw new Error("Cases unavailable");
            if (!workspace.isConnected || generation !== launcherGeneration) return;
            var fragment = document.createDocumentFragment();
            envelope.data.items.forEach(function (item) {
              if (!item || typeof item.id !== "string" || typeof item.title !== "string" || typeof item.href !== "string") throw new Error("Invalid Case");
              var destination = new URL(messageUrl(item.href));
              if (destination.origin !== window.location.origin || destination.searchParams.get("run_id") !== item.id) throw new Error("Invalid Case link");
              var row = document.createElement("div"), link = document.createElement("a"), title = document.createElement("span"), meta = document.createElement("small");
              row.className = "list-group-item d-flex gap-2 align-items-center";
              row.dataset.workspaceCaseItem = item.id;
              row.dataset.caseSearch = (item.title + " " + item.id + " " + (item.status || "")).toLocaleLowerCase();
              link.className = "text-reset text-decoration-none flex-fill text-truncate";
              link.href = destination.href;
              title.dataset.workspaceRowTitle = "";
              title.textContent = item.title;
              meta.className = "text-secondary";
              meta.dataset.workspaceCaseMeta = "";
              meta.textContent = " " + (item.short_id || item.id.slice(-8)) + " · " + (item.status || "");
              link.append(title, meta);
              row.append(link);
              if (item.rename && item.rename.disabled !== true) {
                var actions = document.createElement("div"), toggle = document.createElement("button"), menu = document.createElement("div"), rename = document.createElement("button"), deletion = document.createElement("button");
                actions.className = "dropdown beeui-workspace-row-actions";
                toggle.className = "btn btn-sm btn-icon btn-ghost-secondary";
                toggle.type = "button"; toggle.dataset.workspaceRowToggle = "";
                toggle.setAttribute("aria-expanded", "false");
                toggle.setAttribute("aria-label", (document.documentElement.lang === "ru" ? "Действия: " : "Actions: ") + item.title);
                toggle.innerHTML = '<i class="ti ti-dots" aria-hidden="true"></i>';
                menu.className = "dropdown-menu dropdown-menu-end";
                rename.className = "dropdown-item"; rename.type = "button";
                rename.dataset.workspaceRename = JSON.stringify(item.rename);
                rename.textContent = item.rename.label || (document.documentElement.lang === "ru" ? "Переименовать" : "Rename");
                deletion.className = "dropdown-item text-danger"; deletion.type = "button";
                deletion.textContent = document.documentElement.lang === "ru" ? "Удалить" : "Delete";
                if (item.delete) deletion.dataset.workspaceDelete = JSON.stringify(item.delete);
                else deletion.disabled = true;
                menu.append(rename, deletion); actions.append(toggle, menu); row.append(actions);
              }
              fragment.append(row);
            });
            if (reset) launcherList.replaceChildren(fragment); else launcherList.append(fragment);
            launcherCursor = envelope.data.next_cursor;
            launcherList.dataset.casesReady = "true";
            if (launcherStatus) launcherStatus.textContent = launcherList.children.length
              ? ""
              : (document.documentElement.lang === "ru" ? "Cases не найдены." : "No Cases found.");
          } catch (error) {
            if (error.name !== "AbortError" && generation === launcherGeneration) {
              if ((retryCount || 0) < 2) {
                await new Promise(function (resolve) { setTimeout(resolve, 200 * ((retryCount || 0) + 1)); });
                launcherPending = false;
                return loadLauncherCases(reset, (retryCount || 0) + 1);
              }
              if (launcherStatus) launcherStatus.textContent = document.documentElement.lang === "ru" ? "Не удалось загрузить Cases." : "Could not load Cases.";
              if (launcherRetry) launcherRetry.hidden = false;
              launcherList.setAttribute("aria-label", document.documentElement.lang === "ru" ? "Не удалось загрузить Cases." : "Could not load Cases.");
            }
          } finally {
            launcherPending = false;
            if (launcherRestart) { launcherRestart = false; loadLauncherCases(true, 0); }
          }
        }
        launcherSearch.addEventListener("input", function () {
          launcherGeneration += 1;
          launcherQuery = launcherSearch.value.trim();
          launcherCursor = null;
          launcherRestart = false;
          clearTimeout(launcherTimer);
          launcherTimer = setTimeout(function () { loadLauncherCases(true, 0); }, 250);
        });
        if (launcherRetry) launcherRetry.addEventListener("click", function () { loadLauncherCases(true, 0); });
        launcherList.addEventListener("scroll", function () {
          if (launcherList.scrollTop + launcherList.clientHeight >= launcherList.scrollHeight - 32) loadLauncherCases(false, 0);
        });
        launcherList.addEventListener("click", function (event) {
          var toggle = event.target.closest("[data-workspace-row-toggle]");
          if (toggle && launcherList.contains(toggle)) {
            event.preventDefault(); event.stopPropagation();
            openRowOverlay(toggle, workspace);
            return;
          }
          var deletion = event.target.closest("[data-workspace-delete]");
          if (deletion && launcherList.contains(deletion)) {
            event.preventDefault(); event.stopPropagation();
            try {
              var deleteAction = JSON.parse(deletion.dataset.workspaceDelete);
              var deleteId = deleteAction.args.case_id;
              showBoundedActionModal(Object.assign({}, deleteAction, { flow: "direct_execute" }), deletion, function (response) {
                if (!response.ok || !response.data || response.data.deleted !== true || response.data.case_id !== deleteId) throw new Error("Delete refused");
                var row = launcherList.querySelector('[data-workspace-case-item="' + deleteId + '"]');
                if (row) row.remove();
                if (launcherStatus && !launcherList.children.length) launcherStatus.textContent = document.documentElement.lang === "ru" ? "Cases не найдены." : "No Cases found.";
              });
            } catch (_) {}
            return;
          }
          var rename = event.target.closest("[data-workspace-rename]");
          if (rename && launcherList.contains(rename)) {
            event.preventDefault(); event.stopPropagation();
            try {
              var action = JSON.parse(rename.dataset.workspaceRename);
              showBoundedActionModal(Object.assign({}, action, { flow: "direct_execute" }), rename, function (response) {
                var saved = response && response.data;
                if (!response.ok || !saved || saved.case_id !== action.args.case_id || typeof saved.title !== "string" || typeof saved.nonce !== "string") throw new Error("Rename refused");
                var row = rename.closest("[data-workspace-case-item]");
                if (!row) throw new Error("Case row unavailable");
                row.querySelector("[data-workspace-row-title]").textContent = saved.title;
                row.dataset.caseSearch = (saved.title + " " + saved.case_id + " " + (row.querySelector("[data-workspace-case-meta]").textContent || "")).toLocaleLowerCase();
                var updated = Object.assign({}, action, {
                  args: Object.assign({}, action.args, { nonce: saved.nonce }),
                  fields: [Object.assign({}, action.fields[0], { value: saved.title })]
                });
                rename.dataset.workspaceRename = JSON.stringify(updated);
                var del = row.querySelector("[data-workspace-delete]");
                if (del) {
                  var deleteAction = JSON.parse(del.dataset.workspaceDelete);
                  deleteAction.args.nonce = saved.nonce;
                  del.dataset.workspaceDelete = JSON.stringify(deleteAction);
                }
                var toggle = row.querySelector("[data-workspace-row-toggle]");
                if (toggle) toggle.setAttribute("aria-label", (document.documentElement.lang === "ru" ? "Действия: " : "Actions: ") + saved.title);
              });
            } catch (_) {}
          }
        });
        loadLauncherCases(true, 0);
      }
      return;
    }
    var chat = workspace.querySelector("[data-canvas-chat]");
    var cleanupChat = chat && initCanvasChat(chat);
    var panels = workspace.querySelector("[data-workspace-panels]");
    var tools = Array.from(workspace.querySelectorAll("[data-workspace-tool]"));
    var pendingRename;
    var caseMenu = workspace.querySelector("[data-workspace-case-menu]");
    workspace.addEventListener("click", function (event) {
      var toggle = event.target.closest("[data-workspace-row-toggle]");
      if (!toggle || !workspace.contains(toggle)) return;
      event.preventDefault(); event.stopPropagation();
      openRowOverlay(toggle, workspace);
    }, true);
    workspace.addEventListener("click", function (event) {
      var trigger = event.target.closest("[data-workspace-case-item] a, [data-workspace-new-case], [data-workspace-rename], [data-workspace-delete]");
      if (!trigger || !pendingRename) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      pendingRename().then(function (saved) {
        if (saved && trigger.isConnected) trigger.click();
      });
    }, true);
    var sections = Array.from(panels.querySelectorAll("[data-workspace-panel]"));
    var resizeHandle = panels.querySelector("[data-workspace-panel-resize]");
    var panelModalRoot = workspace.querySelector("[data-workspace-panel-modal]");
    var panelModalBody = panelModalRoot && panelModalRoot.querySelector("[data-workspace-panel-modal-body]");
    var Modal = (window.tabler || window.bootstrap || {}).Modal;
    var panelModal = panelModalRoot && Modal ? new Modal(panelModalRoot) : null;
    var centered = false;
    var restoreSide = false;
    var panelWidth = 380;
    var key = "beeui-canvas-panel:" + location.pathname + ":" + workspace.id;
    var active = workspace.dataset.activePanel;
    var mobile = panels.classList.contains("offcanvas-lg") && window.tabler &&
      window.tabler.Offcanvas && window.matchMedia("(max-width: 991.98px)");
    var drawer = mobile && new window.tabler.Offcanvas(panels, { keyboard: false });
    var returnFocus;
    var tooltips = new Map();
    var networkController = new AbortController();
    var networkGeneration = 0;
    var networkTimer = 0;
    var networkReadFailures = 0;
    var panelGeneration = 0;
    var panelController = new AbortController();
    if (window.tabler && window.tabler.Tooltip) {
      tools.forEach(function (tool) {
        tooltips.set(tool, new window.tabler.Tooltip(tool, {
          placement: "left", container: document.body, html: false,
          customClass: "beeui-workspace-tooltip"
        }));
      });
    }

    function activeCaseId() {
      var caseId = workspace.dataset.workspaceCaseId;
      if (typeof caseId === "string" && /^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/.test(caseId)) return caseId;
      var composer = workspace.querySelector("[data-beeui-chat]");
      try {
        var value = composer && JSON.parse(composer.getAttribute("data-composer") || "null");
        caseId = value && value.args && value.args.case_id;
        if (typeof caseId === "string" && /^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/.test(caseId)) return caseId;
      } catch (_) {}
      return new URL(window.location.href).searchParams.get("run_id");
    }
    var headerGeneration = 0;
    async function readCaseHeader(caseId) {
      var url = messageUrl(workspace.dataset.workspaceStatusHref);
      url.searchParams.set("run_id", caseId);
      url.searchParams.set("lang", document.documentElement.lang === "ru" ? "ru" : "en");
      url.searchParams.set("canvas", "controls");
      var response = await fetch(url.href, { credentials: "same-origin", cache: "no-store", redirect: "error" });
      var envelope = await boundedJson(response);
      var header = envelope && envelope.ok === true && envelope.data && envelope.data.presentation && envelope.data.presentation.canvas_header;
      if (!response.ok || !envelope || envelope.ok !== true) {
        var failure = new Error("Case header unavailable");
        failure.status = response.status;
        failure.code = envelope && envelope.error && envelope.error.code;
        throw failure;
      }
      var title = workspace.querySelector("[data-workspace-title-rename]");
      var expectedRename = title && JSON.parse(title.dataset.workspaceTitleRename);
      if (!header || header.case_id !== caseId || typeof header.title !== "string" || header.title.length > 160 || !/^[0-9a-f]{64}$/.test(header.version) || !header.rename || !expectedRename || header.rename.action_id !== expectedRename.action_id || !header.rename.args || header.rename.args.case_id !== caseId || !Array.isArray(header.rename.fields) || !header.rename.fields[0] || header.rename.fields[0].value !== header.title) throw new Error("Case header unavailable");
      return header;
    }
    function updateCaseRow(row, header) {
      if (!row || row.dataset.workspaceCaseItem !== header.case_id) return;
      row.dataset.caseSearch = (header.title + " " + header.case_id).toLocaleLowerCase();
      row.querySelector("[data-workspace-row-title]").textContent = header.title;
      var rename = row.querySelector("[data-workspace-rename]");
      if (rename) rename.dataset.workspaceRename = JSON.stringify(header.rename);
      var deletion = row.querySelector("[data-workspace-delete]");
      if (deletion) {
        var action = JSON.parse(deletion.dataset.workspaceDelete);
        action.args.nonce = header.rename.args.nonce;
        action.confirmation = document.documentElement.lang === "ru"
          ? "Удалить „" + header.title + "“? Это действие нельзя отменить."
          : "Delete “" + header.title + "”? This action cannot be undone.";
        deletion.dataset.workspaceDelete = JSON.stringify(action);
      }
      var toggle = row.querySelector("[data-workspace-row-toggle]");
      if (toggle) toggle.setAttribute("aria-label", (document.documentElement.lang === "ru" ? "Действия: " : "Actions: ") + header.title);
    }
    function savedCaseHeader(response, action) {
      var saved = response.data;
      if (!saved || saved.case_id !== action.args.case_id || typeof saved.title !== "string" || saved.title.length > 160 || typeof saved.nonce !== "string" || saved.nonce.length > 1024) throw new Error("Invalid Case header");
      return {
        case_id: saved.case_id,
        title: saved.title,
        rename: Object.assign({}, action, {
          args: Object.assign({}, action.args, { nonce: saved.nonce }),
          fields: [Object.assign({}, action.fields[0], { value: saved.title })],
        }),
      };
    }
    workspace.beeuiRefreshCaseHeader = async function (projectedHeader) {
      var generation = ++headerGeneration;
      var caseId = activeCaseId();
      var title = workspace.querySelector("[data-workspace-case-title]");
      if (!caseId || !title) return;
      try {
        var header = projectedHeader || await readCaseHeader(caseId);
        var currentRename = null;
        try { currentRename = JSON.parse(title.dataset.workspaceTitleRename); } catch (_) {}
        if (!header || header.case_id !== caseId || typeof header.title !== "string" || header.title.length > 160 ||
            !/^[0-9a-f]{64}$/.test(header.version) || !header.rename || !header.rename.args ||
            header.rename.args.case_id !== caseId || !Array.isArray(header.rename.fields) ||
            typeof header.rename.action_id !== "string" ||
            currentRename && header.rename.action_id !== currentRename.action_id ||
            !header.rename.fields[0] || header.rename.fields[0].value !== header.title) {
          throw new Error("Case header unavailable");
        }
        if (!workspace.isConnected || generation !== headerGeneration || activeCaseId() !== caseId) return;
        title.textContent = header.title;
        title.dataset.workspaceTitleRename = JSON.stringify(header.rename);
        title.dataset.workspaceTitleVersion = header.version;
        var selectedRow = workspace.querySelector("[data-workspace-case-item]:has([aria-current=page])");
        updateCaseRow(selectedRow, header);
        workspace.querySelectorAll("[data-workspace-rename]").forEach(function (button) {
          var action = JSON.parse(button.dataset.workspaceRename);
          if (!action.args || action.args.case_id !== caseId) return;
          action.args.nonce = header.rename.args.nonce;
          if (action.action_id === header.rename.action_id) action.fields = header.rename.fields;
          button.dataset.workspaceRename = JSON.stringify(action);
        });
        workspace.querySelectorAll("[data-workspace-delete]").forEach(function (button) {
          var action = JSON.parse(button.dataset.workspaceDelete);
          if (action.args && action.args.case_id === caseId) {
            action.args.nonce = header.rename.args.nonce;
            action.confirmation = document.documentElement.lang === "ru"
              ? "Удалить „" + header.title + "“? Это действие нельзя отменить."
              : "Delete “" + header.title + "”? This action cannot be undone.";
            button.dataset.workspaceDelete = JSON.stringify(action);
          }
        });
        title.disabled = header.rename.disabled === true;
        title.removeAttribute("aria-busy");
        var errorBox = workspace.querySelector("[data-workspace-case-error]");
        if (errorBox) {
          errorBox.hidden = true;
          errorBox.textContent = "";
        }
        var message = workspace.querySelector("[data-chat-notice]");
        if (message && ["Не удалось обновить заголовок кейса. Обновите страницу.", "Could not refresh the Case header. Reload the page."].includes(message.textContent)) message.textContent = "";
      } catch (error) {
        if (workspace.isConnected && generation === headerGeneration && activeCaseId() === caseId) {
          title.removeAttribute("aria-busy");
          var errorBox = workspace.querySelector("[data-workspace-case-error]");
          if (errorBox) {
            errorBox.hidden = false;
            errorBox.textContent = error && error.code === "case_updating"
              ? (document.documentElement.lang === "ru"
                ? "Кейс обновляется. Проверка заголовка будет повторена."
                : "The Case is updating. The title will be checked again.")
              : (document.documentElement.lang === "ru"
                ? "Не удалось проверить заголовок кейса. Повторите чтение."
                : "Could not verify the Case header. Retry reading.");
          }
          offerReadRetry(
            error,
            function () {
              return readCaseHeader(caseId).then(function (header) {
                return workspace.beeuiRefreshCaseHeader(header);
              });
            },
            document.documentElement.lang === "ru"
              ? "Не удалось подтвердить право переименования."
              : "Rename permission could not be confirmed."
          );
        }
      }
    };
    function stopNetworkRefresh() {
      networkGeneration += 1;
      clearTimeout(networkTimer);
      networkController.abort();
      networkController = new AbortController();
    }
    function networkUrl(caseId) {
      var url = messageUrl(workspace.dataset.workspaceStatusHref);
      url.searchParams.set("run_id", caseId);
      url.searchParams.set("lang", document.documentElement.lang === "ru" ? "ru" : "en");
      url.searchParams.set("canvas", "network");
      return url.href;
    }
    function stopPanelRefresh() {
      panelGeneration += 1;
      panelController.abort();
      panelController = new AbortController();
    }
    function canvasPanelUrl(caseId, panel) {
      var url = messageUrl(workspace.dataset.workspaceStatusHref);
      url.searchParams.set("run_id", caseId);
      url.searchParams.set("lang", document.documentElement.lang === "ru" ? "ru" : "en");
      url.searchParams.set("canvas", panel);
      return url.href;
    }
    function renderCanvasOverview(projection) {
      if (!projection || !Array.isArray(projection.items)) throw new Error("Invalid Overview projection");
      var panel = sections.find(function (section) { return section.dataset.workspacePanel === "overview"; });
      var grid = panel && panel.querySelector(".datagrid");
      if (!grid) throw new Error("Overview panel unavailable");
      var items = document.createDocumentFragment();
      projection.items.forEach(function (item) {
        if (!item || typeof item.label !== "string" || typeof item.value !== "string" && typeof item.value !== "number") throw new Error("Invalid Overview item");
        var row = document.createElement("div"), label = document.createElement("dt"), value = document.createElement("dd");
        row.className = "datagrid-item"; label.className = "datagrid-title text-break"; value.className = "datagrid-content text-break mb-0";
        label.textContent = item.label; value.textContent = String(item.value); row.append(label, value); items.append(row);
      });
      grid.replaceChildren(items);
    }
    function renderCanvasResults(projection) {
      function invalidProjection(message) {
        var error = new Error(message);
        error.code = "invalid_results_projection";
        return error;
      }
      if (!Array.isArray(projection) || projection.length > 4) throw invalidProjection("Invalid Results projection");
      var panel = sections.find(function (section) { return section.dataset.workspacePanel === "results"; });
      var content = panel && panel.querySelector(":scope > .card-body");
      if (!content) {
        var unavailable = new Error("Results panel unavailable");
        unavailable.code = "results_panel_unavailable";
        throw unavailable;
      }
      var cards = document.createDocumentFragment();
      projection.forEach(function (group) {
        if (!group || typeof group.title !== "string" || !Array.isArray(group.items) || group.items.length > 32) throw invalidProjection("Invalid Results group");
        var card = document.createElement("div"), header = document.createElement("div"), title = document.createElement("h3"), list = document.createElement("div");
        card.className = "card"; header.className = "card-header"; title.className = "card-title"; title.textContent = group.title; header.append(title);
        list.className = "list-group list-group-flush";
        group.items.forEach(function (item) {
          if (!item || typeof item.label !== "string" || item.label.length > 256) throw invalidProjection("Invalid Results item");
          var row = document.createElement("div"); row.className = "list-group-item";
          var href = null;
          if (typeof item.href === "string") {
            try { href = messageUrl(item.href); } catch (_) { throw invalidProjection("Invalid Results navigation link"); }
            var routePrefix = (document.body.getAttribute("data-beeui-route-prefix") || "").replace(/\/$/, "");
            var beescanPath = routePrefix + "/beescan";
            if (href.origin !== window.location.origin ||
                href.pathname !== beescanPath && !href.pathname.startsWith(beescanPath + "/")) {
              throw invalidProjection("Invalid Results navigation link");
            }
          }
          var inspectorHref = null;
          if (item.inspector_href != null || item.inspector_id != null) {
            if (typeof item.inspector_href !== "string" ||
                typeof item.inspector_id !== "string" ||
                !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,159}$/.test(item.inspector_id)) {
              throw invalidProjection("Invalid Results Inspector reference");
            }
            try { inspectorHref = messageUrl(item.inspector_href); }
            catch (_) { throw invalidProjection("Invalid Results Inspector reference"); }
            var inspectorPrefix = (document.body.getAttribute("data-beeui-route-prefix") || "").replace(/\/$/, "");
            var inspectorParams = inspectorHref.searchParams;
            if (inspectorHref.origin !== window.location.origin ||
                !inspectorHref.pathname.startsWith(inspectorPrefix + "/api/") ||
                !inspectorHref.pathname.endsWith("/execution") ||
                inspectorParams.getAll("case_id").length !== 1 ||
                inspectorParams.get("case_id") !== activeCaseId() ||
                inspectorParams.getAll("run_id").length !== 1 ||
                !/^[A-Za-z][A-Za-z0-9_.-]{0,127}$/.test(inspectorParams.get("run_id") || "") ||
                inspectorParams.getAll("execution_id").length !== 1 ||
                !/^[A-Za-z][A-Za-z0-9_.-]{0,127}$/.test(inspectorParams.get("execution_id") || "") ||
                inspectorParams.getAll("lang").length !== 1 ||
                !["en", "ru"].includes(inspectorParams.get("lang"))) {
              throw invalidProjection("Invalid Results Inspector reference");
            }
          }
          if (href) {
            var link = document.createElement("a"); link.href = href.pathname + href.search + href.hash; link.className = "text-reset text-decoration-none d-block"; link.textContent = item.label; row.append(link);
          } else {
            var text = document.createElement("span"); text.className = "text-secondary"; text.textContent = item.label; row.append(text);
          }
          if (inspectorHref) {
            var inspect = document.createElement("button");
            inspect.type = "button";
            inspect.className = "btn btn-sm btn-outline-secondary mt-2";
            inspect.textContent = document.documentElement.lang.toLowerCase().indexOf("ru") === 0 ? "Инспектор" : "Inspector";
            inspect.addEventListener("click", function () {
              var chat = workspace.querySelector("[data-beeui-chat]");
              if (chat && typeof chat.beeuiOpenExecutionInspector === "function") {
                chat.beeuiOpenExecutionInspector({ id: item.inspector_id, title: item.label, href: inspectorHref.href }, inspect);
              }
            });
            row.append(inspect);
          }
          list.append(row);
        });
        card.append(header, list); cards.append(card);
      });
      content.replaceChildren(cards);
    }
    async function refreshCanvasPanel(panel, caseId) {
      stopPanelRefresh();
      var generation = panelGeneration;
      if (!caseId) return;
      var response;
      var envelope;
      var error = null;
      var retryDelays = [100, 250, 500, 1000, 1500];
      try {
        for (var attempt = 0; attempt < retryDelays.length; attempt += 1) {
          try {
            response = await fetch(canvasPanelUrl(caseId, panel), {
              credentials: "same-origin", cache: "no-store", redirect: "error",
              signal: panelController.signal
            });
          } catch (requestError) {
            if (requestError.name !== "AbortError" && !requestError.code) {
              requestError.code = "canvas_panel_request_failed";
            }
            throw requestError;
          }
          envelope = await boundedJson(response);
          var caseUpdating = response.status === 409 && envelope && envelope.error &&
            envelope.error.code === "case_updating";
          if (!caseUpdating || attempt === retryDelays.length - 1) break;
          await new Promise(function (resolve) { setTimeout(resolve, retryDelays[attempt]); });
        }
        var data = envelope && envelope.data;
        if (!response.ok || !envelope || envelope.ok !== true) {
          error = new Error("Canvas panel API refused");
          error.status = response.status;
          error.code = envelope && envelope.error && envelope.error.code || "canvas_panel_api_refused";
          throw error;
        }
        if (!data || data.case_id !== caseId || !Number.isInteger(data.revision) || !data.presentation) {
          error = new Error("Invalid Canvas panel projection");
          error.code = "invalid_canvas_panel_response";
          throw error;
        }
        if (!workspace.isConnected || activeCaseId() !== caseId || active !== panel || generation !== panelGeneration) return;
        var target = sections.find(function (section) { return section.dataset.workspacePanel === panel; });
        if (target) {
          delete target.dataset.canvasReadError;
          target.querySelector("[data-canvas-panel-read-error]")?.remove();
        }
        if (panel === "overview") renderCanvasOverview(data.presentation.canvas_overview);
        else {
          try {
            renderCanvasResults(data.presentation.canvas_results);
          } catch (renderError) {
            if (!renderError.code) renderError.code = "results_render_failed";
            throw renderError;
          }
        }
      } catch (readError) {
        error = error || readError;
        if (error.name === "AbortError" || !workspace.isConnected || activeCaseId() !== caseId || active !== panel || generation !== panelGeneration) return;
        var target = sections.find(function (section) { return section.dataset.workspacePanel === panel; });
        if (target && !(error.status === 409 && error.code === "case_updating")) {
          target.dataset.canvasReadError = String(error.status || 0) + ":" + (error.code || "canvas_read_failed");
          target.dataset.canvasReadDiagnostic = error.diagnosticCode || error.code || "canvas_read_failed";
          var notice = target.querySelector("[data-canvas-panel-read-error]");
          if (!notice) {
            notice = document.createElement("p");
            notice.className = "alert alert-danger m-3";
            notice.setAttribute("role", "alert");
            notice.dataset.canvasPanelReadError = "";
            target.querySelector(":scope > .card-body")?.prepend(notice);
          }
          var diagnostic = ["response_body_too_large", "canvas_read_unavailable"].includes(error.diagnosticCode || error.code)
            ? (document.documentElement.lang === "ru"
              ? "ответ Case недоступен или слишком велик"
              : "saved Case response is unavailable or too large")
            : Number.isInteger(error.status)
            ? "HTTP " + error.status + ", " + (error.code || "http_error")
            : (error.code === "canvas_panel_request_failed"
              ? "API request: canvas_panel_request_failed"
            : (error.code === "invalid_results_projection" || error.code === "invalid_canvas_panel_response"
              ? "projection: " + error.code
              : "render: " + (error.code || "panel_render_failed")));
          if (notice) notice.textContent = document.documentElement.lang === "ru"
            ? "Не удалось обновить панель (" + diagnostic + "). Последние подтверждённые данные сохранены."
            : "Could not refresh this panel (" + diagnostic + "). The last confirmed data is preserved.";
        }
      }
    }
    function renderNetworkRows(projection) {
      if (!projection || !Array.isArray(projection.rows)) throw new Error("Invalid Network projection");
      var panel = sections.find(function (section) {
        return section.dataset.workspacePanel === "network";
      });
      var feedback = panel && panel.querySelector("[data-workspace-network-feedback]");
      var status = feedback && feedback.querySelector("[data-workspace-network-status]");
      var retry = feedback && feedback.querySelector("[data-workspace-network-retry]");
      var body = panel && panel.querySelector("tbody");
      if (!body && panel) {
        var table = document.createElement("table"), head = document.createElement("thead"), row = document.createElement("tr");
        table.className = "table table-vcenter card-table";
        ["Time", "Tool", "Method", "Path", "Status", "Duration", "Run", "Evidence", "Details"].forEach(function (label) {
          var cell = document.createElement("th"); cell.textContent = label; row.append(cell);
        });
        head.append(row); body = document.createElement("tbody"); table.append(head, body);
        var content = panel.querySelector(".card-body");
        if (!content) throw new Error("Network panel unavailable");
        content.append(table);
      }
      if (!body) throw new Error("Network table unavailable");
      var description = panel.querySelector('[data-beeui-table-description]');
      if (description && typeof projection.description === "string") description.textContent = projection.description;
      if (status) {
        delete status.dataset.networkReadError;
        delete status.dataset.networkReadDiagnostic;
        delete status.dataset.networkReadUrl;
        delete status.dataset.networkReadContentType;
        delete status.dataset.networkReadException;
        status.textContent = projection.rows.length
          ? ""
          : (projection.description || (document.documentElement.lang === "ru" ? "Нет HTTP-наблюдений." : "No HTTP observations."));
        status.hidden = projection.rows.length > 0;
      }
      if (retry) retry.hidden = true;
      var fingerprint = JSON.stringify(projection.rows);
      if (body.dataset.networkFingerprint === fingerprint) return;
      var rows = document.createDocumentFragment();
      projection.rows.forEach(function (row) {
        var tr = document.createElement("tr");
        ["time", "tool", "method", "path", "status", "duration", "execution", "evidence"].forEach(function (key) {
          var cell = document.createElement("td");
          cell.textContent = typeof row[key] === "string" ? row[key] : "—";
          tr.append(cell);
        });
        var details = document.createElement("td"), link = document.createElement("a");
        link.textContent = row.details && typeof row.details.label === "string" ? row.details.label : "Details";
        if (row.details && typeof row.details.href === "string") link.href = row.details.href;
        details.append(link); tr.append(details); rows.append(tr);
      });
      body.replaceChildren(rows);
      body.dataset.networkFingerprint = fingerprint;
    }
    async function refreshNetwork(caseId, generation) {
      if (!caseId || active !== "network" || generation !== networkGeneration || !workspace.isConnected) return;
      var retryDelays = [100, 250, 500, 1000, 1500];
      var error = null;
      try {
        for (var attempt = 0; attempt < retryDelays.length; attempt += 1) {
          var attemptController = new AbortController();
          var networkTimedOut = false;
          var abortNetworkAttempt = function () { attemptController.abort(); };
          networkController.signal.addEventListener("abort", abortNetworkAttempt, { once: true });
          var requestTimeout = window.setTimeout(function () {
            networkTimedOut = true;
            attemptController.abort();
          }, 10000);
          try {
            var requestUrl = networkUrl(caseId);
            var response = await fetch(requestUrl, {
              credentials: "same-origin", cache: "no-store", redirect: "error",
              signal: attemptController.signal
            });
            var contentType = response.headers.get("content-type") || "";
            var envelope;
            try {
              envelope = await boundedJson(response);
            } catch (parseError) {
              parseError.status = response.status;
              parseError.contentType = contentType;
              throw parseError;
            }
            var projection = envelope && envelope.ok === true && envelope.data &&
              envelope.data.presentation && envelope.data.presentation.canvas_network;
            if (!response.ok || !projection) {
              var readError = new Error("Network projection unavailable");
              readError.status = response.status;
              readError.contentType = contentType;
              readError.code = envelope && envelope.error && envelope.error.code;
              if (!readError.code && !projection) readError.code = "network_projection_unavailable";
              throw readError;
            }
            if (activeCaseId() !== caseId || generation !== networkGeneration) return;
            renderNetworkRows(projection);
            networkReadFailures = 0;
            error = null;
            break;
          } catch (readError) {
            if (networkTimedOut) {
              readError.status = 0;
              readError.code = "network_read_timeout";
              readError.name = "NetworkTimeoutError";
            }
            error = readError;
            var transientRead = !readError.status || readError.status >= 500 ||
              readError.status === 409 && readError.code === "case_updating";
            if (readError.name === "AbortError" || !transientRead ||
                attempt === retryDelays.length - 1) throw readError;
            await new Promise(function (resolve) { setTimeout(resolve, retryDelays[attempt]); });
          } finally {
            clearTimeout(requestTimeout);
            networkController.signal.removeEventListener("abort", abortNetworkAttempt);
          }
        }
      } catch (readFailure) {
        error = readFailure;
      }
      if (error && error.name !== "AbortError" && activeCaseId() === caseId && generation === networkGeneration) {
        networkReadFailures += 1;
        var panel = sections.find(function (section) { return section.dataset.workspacePanel === "network"; });
        var status = panel && panel.querySelector("[data-workspace-network-status]");
        var retry = panel && panel.querySelector("[data-workspace-network-retry]");
        if (status) {
          status.hidden = false;
          status.dataset.networkReadError = String(error.status || 0) + ":" + (error.code || "network_read_failed");
          status.dataset.networkReadDiagnostic = error.diagnosticCode || error.code || "network_read_failed";
          status.dataset.networkReadUrl = networkUrl(caseId).href;
          status.dataset.networkReadContentType = error.contentType || "";
          status.dataset.networkReadBytes = String(error.receivedBytes || error.responseBytes || 0);
          status.dataset.networkReadException = error.cause && error.cause.name || error.name || "Error";
          status.textContent = ["response_body_too_large", "canvas_read_unavailable"].includes(error.diagnosticCode || error.code)
            ? (document.documentElement.lang === "ru"
              ? "Сохранённые HTTP-наблюдения пока нельзя прочитать. Последние подтверждённые данные сохранены."
              : "Saved HTTP observations are currently unavailable. The last confirmed data is preserved.")
            : error.status === 409 && error.code === "case_updating"
            ? (document.documentElement.lang === "ru"
              ? "Кейс обновляется. Подтверждённые наблюдения сохранены; чтение продолжится автоматически."
              : "Case is updating. Confirmed observations are preserved; reading will continue automatically.")
            : (document.documentElement.lang === "ru"
              ? "Не удалось загрузить HTTP-наблюдения (HTTP " + String(error.status || "?") + ", " + (error.code || "unknown_error") + ")."
              : "Could not load HTTP observations (HTTP " + String(error.status || "?") + ", " + (error.code || "unknown_error") + ").");
        }
        if (retry) retry.hidden = error.status === 409 && error.code === "case_updating";
      }
      if (active === "network" && generation === networkGeneration && workspace.isConnected &&
          (!error || (!error.status || error.status >= 500 ||
            error.status === 409 && error.code === "case_updating") && networkReadFailures < 5)) {
        networkTimer = window.setTimeout(function () { refreshNetwork(caseId, generation); }, 1000);
      }
    }
    function startNetworkRefresh() {
      stopNetworkRefresh();
      var caseId = activeCaseId();
      if (!caseId) return;
      networkReadFailures = 0;
      var networkPanel = sections.find(function (section) { return section.dataset.workspacePanel === "network"; });
      var networkStatus = networkPanel && networkPanel.querySelector("[data-workspace-network-status]");
      var networkRetry = networkPanel && networkPanel.querySelector("[data-workspace-network-retry]");
      var networkBody = networkPanel && networkPanel.querySelector("tbody");
      if (networkStatus && !(networkBody && networkBody.dataset.networkFingerprint)) {
        networkStatus.hidden = false;
        networkStatus.textContent = document.documentElement.lang === "ru" ? "Загрузка HTTP-наблюдений…" : "Loading HTTP observations…";
      }
      if (networkRetry) networkRetry.hidden = true;
      var generation = networkGeneration;
      refreshNetwork(caseId, generation);
    }
    var networkRetryButton = workspace.querySelector("[data-workspace-network-retry]");
    if (networkRetryButton) networkRetryButton.addEventListener("click", startNetworkRefresh);
    var resetCases = null;
    function caseChanged() {
      stopNetworkRefresh();
      stopPanelRefresh();
      if (resetCases) resetCases();
      if (active === "network") startNetworkRefresh();
      else if (active === "overview" || active === "results") refreshCanvasPanel(active, activeCaseId());
    }
    workspace.addEventListener("beeuiworkspacecasechange", caseChanged);
    function show(panel, moveFocus) {
      var previous = tools.find(function (tool) { return tool.dataset.workspaceTool === active; });
      active = panel;
      if (active === "network") startNetworkRefresh();
      else stopNetworkRefresh();
      if (active === "overview" || active === "results") refreshCanvasPanel(active, activeCaseId());
      else stopPanelRefresh();
      if (active) panels.hidden = false;
      var heading;
      tools.forEach(function (tool) {
        tool.setAttribute("aria-expanded", String(tool.dataset.workspaceTool === active));
      });
      sections.forEach(function (section) {
        section.hidden = section.dataset.workspacePanel !== active;
        if (!section.hidden) heading = section.querySelector("h2");
      });
      if (active === "terminal" && window.beeuiEnsureManagedTerminal) {
        window.beeuiEnsureManagedTerminal(sections.find(function (section) {
          return section.dataset.workspacePanel === "terminal";
        }));
      }
      if (heading) panels.setAttribute("aria-labelledby", heading.id);
      if (drawer && mobile.matches) {
        if (active) {
          tooltips.forEach(function (tooltip) { tooltip.hide(); tooltip.disable(); });
          drawer.show();
        }
        else if (panels.matches(".show, .showing")) {
          returnFocus = moveFocus ? previous : null;
          drawer.hide();
        } else panels.hidden = true;
        return;
      }
      panels.hidden = !active;
      if (moveFocus && heading) heading.focus();
      if (moveFocus && !active && previous) previous.focus();
    }
    function setPanelPlacement(center) {
      if (!active || !panelModal || !panelModalBody || centered === center) return;
      var section = sections.find(function (candidate) {
        return candidate.dataset.workspacePanel === active;
      });
      if (!section) return;
      if (center) {
        centered = true;
        restoreSide = false;
        panels.hidden = true;
        section.classList.add("modal-content");
        section.querySelector(":scope > header").classList.add("modal-header");
        section.querySelector(":scope > .card-body").classList.add("modal-body");
        panelModalBody.append(section);
        panelModalRoot.setAttribute("aria-labelledby", section.getAttribute("aria-labelledby"));
        section.querySelectorAll("[data-workspace-panel-placement]").forEach(function (button) {
          button.setAttribute("aria-label", document.documentElement.lang === "ru" ? "Вернуть панель справа" : "Return panel to side");
          button.title = button.getAttribute("aria-label");
          button.querySelector("i").className = "ti ti-layout-sidebar-right";
        });
        panelModal.show();
        if (active === "terminal" && window.beeuiEnsureManagedTerminal) {
          window.beeuiEnsureManagedTerminal(section);
        }
        return;
      }
      restoreSide = true;
      panelModal.hide();
    }
    if (panelModalRoot) {
      panelModalRoot.addEventListener("hidden.bs.modal", function () {
        var section = sections.find(function (candidate) {
          return candidate.parentElement === panelModalBody;
        });
        if (section) {
          section.classList.remove("modal-content");
          section.querySelector(":scope > header").classList.remove("modal-header");
          section.querySelector(":scope > .card-body").classList.remove("modal-body");
          panels.append(section);
        }
        if (section) section.querySelectorAll("[data-workspace-panel-placement]").forEach(function (button) {
          button.setAttribute("aria-label", document.documentElement.lang === "ru" ? "Развернуть панель" : "Expand panel");
          button.title = button.getAttribute("aria-label");
          button.querySelector("i").className = "ti ti-arrows-maximize";
        });
        var returnToSide = restoreSide && (!mobile || !mobile.matches);
        centered = false;
        restoreSide = false;
        if (returnToSide) {
          panels.hidden = false;
          var placement = section && section.querySelector("[data-workspace-panel-placement]");
          if (placement) placement.focus();
        } else show(mobile && mobile.matches ? active : "", false);
      });
    }
    function resize() {
      workspace.style.setProperty("--beeui-workspace-panel-width", panelWidth + "px");
      var maximum = Math.min(720, Math.max(280, Math.floor(workspace.getBoundingClientRect().width - 96)));
      resizeHandle.setAttribute("aria-valuemax", String(maximum));
      resizeHandle.setAttribute("aria-valuenow", String(panelWidth));
    }
    function boundedPanelWidth(value) {
      var available = Math.max(280, workspace.getBoundingClientRect().width - 96);
      return Math.max(280, Math.min(720, available, Math.round(value)));
    }
    function save() {
      try {
        localStorage.setItem(key, JSON.stringify({ width: panelWidth, panel: active }));
      } catch (_) {}
    }
    try {
      var saved = JSON.parse(localStorage.getItem(key));
      if (saved && Number.isFinite(Number(saved.width))) panelWidth = boundedPanelWidth(Number(saved.width));
    } catch (_) {}
    panelWidth = boundedPanelWidth(panelWidth);
    resize();
    show(active, false);
    resizeHandle.addEventListener("pointerdown", function (event) {
      if (event.button !== 0 || mobile && mobile.matches) return;
      event.preventDefault();
      var startX = event.clientX, startWidth = panelWidth;
      resizeHandle.setPointerCapture(event.pointerId);
      function move(current) {
        panelWidth = boundedPanelWidth(startWidth + startX - current.clientX);
        resize();
      }
      function end() {
        resizeHandle.removeEventListener("pointermove", move);
        resizeHandle.removeEventListener("pointerup", end);
        resizeHandle.removeEventListener("pointercancel", end);
        save();
      }
      resizeHandle.addEventListener("pointermove", move);
      resizeHandle.addEventListener("pointerup", end);
      resizeHandle.addEventListener("pointercancel", end);
    });
    resizeHandle.addEventListener("keydown", function (event) {
      var delta = event.shiftKey ? 40 : 20;
      if (event.key === "ArrowLeft") panelWidth = boundedPanelWidth(panelWidth + delta);
      else if (event.key === "ArrowRight") panelWidth = boundedPanelWidth(panelWidth - delta);
      else if (event.key === "Home") panelWidth = boundedPanelWidth(280);
      else if (event.key === "End") panelWidth = boundedPanelWidth(720);
      else return;
      event.preventDefault();
      resize();
      save();
    });
    workspace.addEventListener("click", function (event) {
      var title = event.target.closest("[data-workspace-title-rename]");
      if (title && workspace.contains(title)) {
        event.preventDefault();
        try {
          var action = JSON.parse(title.getAttribute("data-workspace-title-rename"));
          if (action.disabled) return;
          var input = document.createElement("input"), form = document.createElement("form"), error = document.createElement("p");
          input.className = "form-control form-control-sm";
          input.name = "title";
          input.maxLength = 160;
          input.required = true;
          input.value = action.fields[0].value;
          input.setAttribute("aria-label", action.fields[0].label);
          error.className = "text-danger small mb-0";
          error.setAttribute("role", "alert");
          form.className = "beeui-workspace-title-editor";
          form.noValidate = true;
          form.append(input, error);
          title.replaceWith(form);
          input.focus(); input.select();
          var request;
          var closed = false;
          var caseId = activeCaseId();
          function restore() {
            closed = true;
            pendingRename = null;
            if (form.isConnected) form.replaceWith(title);
          }
          function saveTitle() {
            if (request) return request;
            if (closed || !form.isConnected || activeCaseId() !== caseId) return Promise.resolve(false);
            var value = input.value.trim();
            if (value === action.fields[0].value) {
              restore();
              return Promise.resolve(true);
            }
            if (!value || value.length > input.maxLength || /[\u0000-\u001f]/.test(value)) {
              error.textContent = document.documentElement.lang === "ru" ? "Введите допустимое название кейса." : "Enter a valid Case title.";
              input.setAttribute("aria-invalid", "true");
              return Promise.resolve(false);
            }
            input.readOnly = true;
            input.removeAttribute("aria-invalid");
            error.textContent = "";
            request = requestBoundedAction("execute", { action_id: action.action_id, payload: Object.assign({}, action.args, { title: value }) }, document.documentElement.lang).then(function (response) {
              if (!response.ok) throw new Error("Action refused");
              if (!form.isConnected || activeCaseId() !== caseId) return false;
              if (!chat) {
                var saved = savedCaseHeader(response, action);
                title.textContent = saved.title;
                title.dataset.workspaceTitleRename = JSON.stringify(saved.rename);
                updateCaseRow(workspace.querySelector("[data-workspace-case-item]:has([aria-current=page])"), saved);
                restore();
                return true;
              }
              restore();
              return workspace.beeuiRefreshCaseHeader().then(function () { return true; });
            }).catch(function (reason) {
              request = null;
              input.readOnly = false;
              error.textContent = boundedActionMessage(reason, document.documentElement.lang === "ru" ? "Не удалось переименовать кейс." : "Could not rename Case.");
              return false;
            });
            return request;
          }
          pendingRename = saveTitle;
          form.addEventListener("keydown", function (keyEvent) {
            if (keyEvent.key === "Escape" && !request) {
              keyEvent.preventDefault();
              keyEvent.stopPropagation();
              restore();
              title.focus();
            }
          });
          form.addEventListener("focusout", function (focusEvent) {
            if (!form.contains(focusEvent.relatedTarget)) saveTitle();
          });
          form.addEventListener("submit", function (submitEvent) {
            submitEvent.preventDefault();
            saveTitle();
          });
        } catch (_) {}
        return;
      }
      var deletion = event.target.closest("[data-workspace-delete]");
      if (deletion && workspace.contains(deletion)) {
        try {
          var deleteAction = JSON.parse(deletion.dataset.workspaceDelete);
          var deleteId = deleteAction.args.case_id;
          var deleteRow = deletion.closest("[data-workspace-case-item]");
          var deleteFocus = caseMenu.previousElementSibling;
          var deleteDropdown = (window.tabler || window.bootstrap || {}).Dropdown;
          if (deleteDropdown) deleteDropdown.getInstance(deleteFocus)?.hide();
          showBoundedActionModal(Object.assign({}, deleteAction, { flow: "direct_execute" }), deleteFocus, function (response) {
            if (!response.ok || !response.data || response.data.deleted !== true || response.data.case_id !== deleteId) throw new Error("Delete refused");
            if (deleteId === activeCaseId()) {
              var url = new URL(window.location.href);
              var lang = url.searchParams.get("lang");
              url.search = "";
              if (lang) url.searchParams.set("lang", lang);
              url.hash = "";
              sessionStorage.setItem("beeui-empty-after-delete:" + url.pathname, "1");
              window.history.replaceState(null, "", url.href);
              window.location.replace(url.href);
            } else if (deleteRow && deleteRow.isConnected) deleteRow.remove();
          });
        } catch (_) {}
        return;
      }
      var rename = event.target.closest("[data-workspace-rename]");
      if (rename && workspace.contains(rename)) {
        try {
          var action = JSON.parse(rename.getAttribute("data-workspace-rename"));
          if (action.disabled) return;
          var destination = action.navigate ? messageUrl(action.navigate.href) : null;
          var focus = caseMenu.previousElementSibling;
          var dropdown = (window.tabler || window.bootstrap || {}).Dropdown;
          if (dropdown) dropdown.getInstance(focus)?.hide();
          showBoundedActionModal(Object.assign({}, action, { flow: "direct_execute" }), focus, function (response) {
            if (destination) {
              var value = response.data && response.data[action.navigate.result_key];
              if (typeof value !== "string" || !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/.test(value)) throw new Error("Invalid Case identity");
              destination.searchParams.set(action.navigate.param, value);
              window.location.assign(destination.href);
            } else if (action.args.case_id === activeCaseId() && chat) {
              return workspace.beeuiRefreshCaseHeader();
            } else {
              var saved = savedCaseHeader(response, action);
              if (rename.isConnected) updateCaseRow(rename.closest("[data-workspace-case-item]"), saved);
              if (saved.case_id === activeCaseId()) {
                var titleButton = workspace.querySelector("[data-workspace-case-title]");
                titleButton.textContent = saved.title;
                titleButton.dataset.workspaceTitleRename = JSON.stringify(saved.rename);
              }
            }
          });
        } catch (_) {}
        return;
      }
      var tool = event.target.closest("[data-workspace-tool]");
      if (tool) {
        if (tooltips.has(tool)) tooltips.get(tool).hide();
        show(
          tool.hasAttribute("data-workspace-open")
            ? tool.dataset.workspaceTool
            : tool.dataset.workspaceTool === active
              ? ""
              : tool.dataset.workspaceTool,
          true
        );
      }
      else if (event.target.closest("[data-workspace-panel-placement]")) {
        setPanelPlacement(!centered);
        return;
      }
      else if (event.target.closest("[data-workspace-close]")) {
        if (centered) panelModal.hide();
        else show("", true);
      }
      else return;
      save();
    });
    var caseSearch = workspace.querySelector("[data-workspace-case-search]");
    if (caseMenu && caseSearch) {
      var casesToggle = caseMenu.querySelector("[data-workspace-cases-toggle]");
      var menuToggle = caseMenu.previousElementSibling;
      var dropdown = (window.tabler || window.bootstrap || {}).Dropdown;
      var list = workspace.querySelector("[data-workspace-case-list]");
      var casesGeneration = 0, casesCursor = null, casesLoaded = false, casesPending = false;
      var casesQuery = "", casesController = null, casesRestart = false, searchTimer = null, casesLoadedAt = 0;
      var pointerOpening = false, hoverTimer = null;
      async function loadCases(reset) {
        var caseId = activeCaseId();
        if (!list || !list.dataset.workspaceCasesHref) return;
        if (casesPending) { if (reset) casesRestart = true; return; }
        if (!reset && (!casesLoaded || casesCursor === null)) return;
        var generation = casesGeneration;
        var requestedQuery = casesQuery;
        casesPending = true;
        casesController = new AbortController();
        try {
          var url = new URL(messageUrl(list.dataset.workspaceCasesHref));
          if (caseId) url.searchParams.set("run_id", caseId);
          url.searchParams.set("lang", document.documentElement.lang === "ru" ? "ru" : "en");
          if (requestedQuery) url.searchParams.set("q", requestedQuery);
          if (!reset && casesCursor) url.searchParams.set("cursor", casesCursor);
          var response = await fetch(url.href, { credentials: "same-origin", cache: "no-store", redirect: "error", signal: casesController.signal });
          var envelope = await boundedJson(response);
          if (!envelope.ok || !envelope.data || !Array.isArray(envelope.data.items) || envelope.data.items.length > 10 || (envelope.data.next_cursor !== null && (typeof envelope.data.next_cursor !== "string" || envelope.data.next_cursor.length > 512))) throw new Error("Cases unavailable");
          if (!workspace.isConnected || generation !== casesGeneration) return;
          var fragment = document.createDocumentFragment();
          envelope.data.items.forEach(function (item) {
            if (!item || typeof item.id !== "string" || !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/.test(item.id) || typeof item.title !== "string" || typeof item.href !== "string") throw new Error("Invalid Case");
            if (!reset && list.querySelector('[data-workspace-case-item="' + item.id + '"]')) return;
            var destination = new URL(messageUrl(item.href));
            if (destination.origin !== window.location.origin || destination.searchParams.get("run_id") !== item.id) throw new Error("Invalid Case link");
            var row = document.createElement("div"), link = document.createElement("a"), title = document.createElement("span");
            row.className = "list-group-item d-flex gap-2 align-items-center";
            row.dataset.workspaceCaseItem = item.id;
            row.dataset.caseSearch = (item.title + " " + item.id + " " + (item.status || "")).toLocaleLowerCase();
            link.className = "text-reset text-decoration-none flex-fill text-truncate";
            link.href = destination.href;
            title.dataset.workspaceRowTitle = "";
            title.textContent = item.title;
            link.append(title);
            var meta = document.createElement("small");
            meta.className = "text-secondary";
            meta.dataset.workspaceCaseMeta = "";
            meta.textContent = " " + (item.short_id || item.id.slice(-8)) + " · " + (item.status || "");
            link.append(meta);
            if (item.active) {
              link.setAttribute("aria-current", "page");
              var check = document.createElement("i"); check.className = "ti ti-check ms-1"; check.setAttribute("aria-hidden", "true"); link.append(check);
            }
            row.append(link);
            if (item.rename && !item.rename.disabled) {
              var actions = document.createElement("div"), toggle = document.createElement("button"), menu = document.createElement("div"), rename = document.createElement("button"), deletion = document.createElement("button"), icon = document.createElement("i");
              actions.className = "dropdown beeui-workspace-row-actions";
              toggle.className = "btn btn-sm btn-icon btn-ghost-secondary"; toggle.type = "button"; toggle.dataset.workspaceRowToggle = ""; toggle.setAttribute("aria-expanded", "false"); toggle.setAttribute("aria-label", (document.documentElement.lang === "ru" ? "Действия: " : "Actions: ") + item.title);
              icon.className = "ti ti-dots"; icon.setAttribute("aria-hidden", "true"); toggle.append(icon);
              menu.className = "dropdown-menu dropdown-menu-end";
              rename.className = "dropdown-item"; rename.type = "button"; rename.dataset.workspaceRename = JSON.stringify(item.rename); rename.textContent = item.rename.label;
              deletion.className = "dropdown-item text-danger"; deletion.type = "button"; deletion.textContent = document.documentElement.lang === "ru" ? "Удалить" : "Delete";
              if (item.delete) deletion.dataset.workspaceDelete = JSON.stringify(item.delete); else deletion.disabled = true;
              menu.append(rename, deletion); actions.append(toggle, menu); row.append(actions);
            }
            fragment.append(row);
          });
          if (reset) list.replaceChildren(fragment); else list.append(fragment);
          list.removeAttribute("aria-label");
          casesCursor = envelope.data.next_cursor;
          casesLoaded = true;
          if (reset) casesLoadedAt = Date.now();
          list.dataset.casesReady = "true";
          list.dispatchEvent(new CustomEvent("beeui:cases-loaded", { detail: { reset: reset, count: envelope.data.items.length } }));
        } catch (error) {
          if (error.name !== "AbortError" && generation === casesGeneration) {
            list.setAttribute("aria-label", document.documentElement.lang === "ru" ? "Не удалось загрузить кейсы." : "Could not load Cases.");
          }
        } finally {
          casesPending = false;
          casesController = null;
          if (casesRestart) { casesRestart = false; loadCases(true); }
        }
      }
      casesToggle.addEventListener("pointerenter", function (event) {
        if (event.pointerType === "touch" || !dropdown || !menuToggle.matches('[aria-expanded="true"]')) return;
        clearTimeout(hoverTimer);
        hoverTimer = setTimeout(function () {
          if (!workspace.isConnected || !casesToggle.matches(":hover") || !menuToggle.matches('[aria-expanded="true"]')) return;
          pointerOpening = true;
          dropdown.getOrCreateInstance(casesToggle).show();
          pointerOpening = false;
        }, 60);
      });
      casesToggle.addEventListener("pointerleave", function () { clearTimeout(hoverTimer); });
      casesToggle.addEventListener("click", function () { clearTimeout(hoverTimer); }, true);
      casesToggle.addEventListener("shown.bs.dropdown", function () {
        if (!pointerOpening) caseSearch.focus();
        if ((!casesLoaded || Date.now() - casesLoadedAt > 240000) && !casesPending) loadCases(true);
      });
      if (list) list.addEventListener("scroll", function () {
        if (list.scrollTop + list.clientHeight >= list.scrollHeight - 32) loadCases(false);
      });
      caseSearch.addEventListener("input", function () {
        casesGeneration += 1;
        casesQuery = caseSearch.value.trim();
        casesCursor = null;
        casesLoaded = false;
        casesRestart = false;
        if (casesController) casesController.abort();
        clearTimeout(searchTimer);
        searchTimer = setTimeout(function () { searchTimer = null; loadCases(true); }, 250);
      });
      resetCases = function () {
        casesGeneration += 1;
        casesQuery = "";
        casesCursor = null;
        casesLoaded = false;
        casesRestart = false;
        clearTimeout(searchTimer);
        searchTimer = null;
        if (casesController) casesController.abort();
        caseSearch.value = "";
        if (list) { list.replaceChildren(); delete list.dataset.casesReady; }
        loadCases(true);
      };
      setTimeout(function () {
        function preloadCases() { if (workspace.isConnected && !casesLoaded && !casesPending && !searchTimer) loadCases(true); }
        if (window.requestIdleCallback) window.requestIdleCallback(preloadCases, { timeout: 1000 });
        else preloadCases();
      }, 500);
      menuToggle.addEventListener("hidden.bs.dropdown", function (event) {
        if (event.target === menuToggle && dropdown) dropdown.getInstance(casesToggle)?.hide();
      });
    }
    workspace.addEventListener("click", function (event) {
      var select = event.target.closest("[data-workspace-node-select]");
      if (!select || !workspace.contains(select)) return;
      var graph = workspace.querySelector("[data-graph-workspace]");
      if (graph && typeof graph.beeuiFocusNode === "function") graph.beeuiFocusNode(select.dataset.workspaceNodeSelect);
    });
    workspace.querySelectorAll("[data-workspace-graph-search]").forEach(function (search) {
      search.addEventListener("input", function () {
        var query = search.value.trim().toLocaleLowerCase();
        workspace.querySelectorAll("[data-workspace-node-select]").forEach(function (node) {
          node.hidden = query && node.textContent.toLocaleLowerCase().indexOf(query) === -1;
        });
      });
    });
    panels.addEventListener("keydown", function (event) {
      if (event.key !== "Escape" || event.defaultPrevented ||
          event.target.closest(".modal")) return;
      show("", true);
      save();
    });
    if (drawer) {
      var switchViewport = function () {
        if (mobile.matches) {
          if (centered) panelModal.hide();
          else show(active, false);
        }
        else if (panels.matches(".show, .showing")) drawer.hide();
      };
      mobile.addEventListener("change", switchViewport);
      panels.addEventListener("hidden.bs.offcanvas", function () {
        tooltips.forEach(function (tooltip) { tooltip.enable(); });
        if (!mobile.matches) return;
        returnFocus = returnFocus || tools.find(function (tool) {
          return tool.dataset.workspaceTool === active;
        });
        show("", false);
        if (returnFocus) returnFocus.focus();
        returnFocus = null;
        save();
      });
    }
    workspace.beeuiWorkspaceCleanup = function () {
      if (closeRowOverlay) closeRowOverlay(false);
      stopNetworkRefresh();
      workspace.removeEventListener("beeuiworkspacecasechange", caseChanged);
      if (cleanupChat) cleanupChat();
      if (drawer) {
        mobile.removeEventListener("change", switchViewport);
        drawer.dispose();
      }
      if (panelModal) panelModal.dispose();
      tooltips.forEach(function (tooltip) { tooltip.dispose(); });
    };
  }

  function initComponents(scope) {
    scope.querySelectorAll("[data-canvas-workspace]").forEach(initCanvasWorkspace);
    scope.querySelectorAll("[data-beeui-chat]").forEach(initChatWorkspace);
    scope.querySelectorAll("[data-quick-links]").forEach(function (section) {
      if (section.beeuiQuickCleanup) return;
      var modal = section.querySelector("[data-chat-inspector]");
      if (!modal || !window.beeuiCreateExecutionInspector) return;
      var trigger;
      var inspector = window.beeuiCreateExecutionInspector(modal, function () { if (trigger) trigger.focus(); });
      section.querySelectorAll("[data-quick-inspect]").forEach(function (button) {
        button.addEventListener("click", function () {
          trigger = button;
          inspector.open(button.dataset.inspectionId, button.textContent, button.dataset.quickInspect, button);
        });
      });
      section.beeuiQuickCleanup = function () { inspector.cancel(); };
    });
    var target = scope || document;
    var graphStatuses = target.querySelectorAll("[data-graph-runtime-status]");
    graphStatuses.forEach(function (status) { status.hidden = false; });
    return loadComponentAssets(target).then(function () {
      if (target instanceof Element && !target.isConnected) return;
      initDatepickers(target);
      initCharts(target);
      if (window.beeuiInitManagedTerminal) window.beeuiInitManagedTerminal(target);
      if (window.beeuiInitResearch) window.beeuiInitResearch(target);
    }).catch(function () { }).finally(function () {
      graphStatuses.forEach(function (status) {
        var canvas = status.closest("[data-beeui-research]").querySelector("[data-graph-canvas]");
        status.hidden = !canvas.hidden;
        if (canvas.hidden) status.textContent = status.dataset.unavailable;
      });
    });
  }

  function destroyComponents(scope) {
    if (scope instanceof Element && scope.matches("[data-canvas-workspace]") && scope.beeuiWorkspaceCleanup) {
      scope.beeuiWorkspaceCleanup();
    }
    if (scope instanceof Element && scope.matches("[data-beeui-chat]") && scope.beeuiChatCleanup) {
      scope.beeuiChatCleanup();
    }
    scope.querySelectorAll("[data-canvas-workspace]").forEach(function (workspace) {
      if (workspace.beeuiWorkspaceCleanup) workspace.beeuiWorkspaceCleanup();
    });
    scope.querySelectorAll("[data-quick-links]").forEach(function (section) { if (section.beeuiQuickCleanup) section.beeuiQuickCleanup(); });
    if (window.beeuiDestroyManagedTerminal) window.beeuiDestroyManagedTerminal(scope);
    if (window.beeuiDestroyResearch) window.beeuiDestroyResearch(scope);
    scope.querySelectorAll("[data-beeui-chat]").forEach(function (workspace) { if (workspace.beeuiChatCleanup) workspace.beeuiChatCleanup(); });
    destroyDatepickers(scope);
    destroyCharts(scope);
  }

  window.beeuiInitDatepickers = initDatepickers;
  window.beeuiDestroyDatepickers = destroyDatepickers;
  window.beeuiInitComponents = initComponents;
  window.beeuiDestroyComponents = destroyComponents;

  var pageTabState = { controller: null, version: 0, currentUrl: window.location.href };
  var pageTabDrafts = new Map();

  function isSafePageTabUrl(url) {
    return url && url.origin === window.location.origin && url.protocol === window.location.protocol;
  }

  function findPageTabsSurface(documentNode, surfaceId) {
    var surfaces = documentNode.querySelectorAll("[data-beeui-page-tabs-surface]");
    for (var index = 0; index < surfaces.length; index += 1) {
      if (surfaces[index].getAttribute("data-beeui-page-tabs-surface") === surfaceId) return surfaces[index];
    }
    return null;
  }

  function pageTabsDraftKey(surface, fallbackUrl) {
    var links = Array.from(surface.querySelectorAll("a[data-beeui-page-tab]"), function (link) {
      return new URL(link.href, fallbackUrl);
    });
    if (!links.length) return new URL(fallbackUrl).pathname;
    var first = links[0], common = [];
    first.searchParams.forEach(function (value, key) {
      if (links.every(function (link) { return link.searchParams.getAll(key).join("\u0000") === first.searchParams.getAll(key).join("\u0000"); })) {
        common.push([key, value]);
      }
    });
    common.sort(function (left, right) { return left[0].localeCompare(right[0]); });
    return first.pathname + "?" + new URLSearchParams(common).toString();
  }

  function cancelPageTabRequest() {
    pageTabState.version += 1;
    if (pageTabState.controller) pageTabState.controller.abort();
    pageTabState.controller = null;
  }

  function replacePageTabs(surface, url, historyMode, restored, canReplace) {
    if (!window.fetch || !window.DOMParser || !window.history || !isSafePageTabUrl(url)) {
      window.location.assign(url.href);
      return;
    }
    cancelPageTabRequest();
    var version = pageTabState.version;
    var requestedUrl = new URL(url.href || url, window.location.href);
    var requestedCaseId = requestedUrl.searchParams.get("run_id");
    var requestedMessagePage = requestedUrl.searchParams.get("message_page");
    var controller = typeof AbortController === "function" ? new AbortController() : null;
    pageTabState.controller = controller;
    var options = { credentials: "same-origin", headers: { Accept: "text/html" } };
    if (controller) options.signal = controller.signal;
    function fetchPageTabs() {
      return window.fetch(url.href, options).then(async function (response) {
        if (response.status === 409 &&
            /(?:^|\s|;)text\/html(?:\s|;|$)/i.test(response.headers.get("content-type") || "")) {
          var html = await response.text();
          if (/(?:Case is updating|Кейс обновляется)/i.test(html)) {
            var htmlUpdating = new Error("Case update is still in progress");
            htmlUpdating.status = response.status;
            htmlUpdating.code = "case_updating";
            throw htmlUpdating;
          }
          var htmlConflict = new Error("page_tabs_response");
          htmlConflict.status = response.status;
          throw htmlConflict;
        }
        if (response.status === 409 &&
            /(?:^|\s|;)application\/json(?:\s|;|$)/i.test(response.headers.get("content-type") || "")) {
          var conflict = await boundedJson(response, true);
          var conflictError = new Error("page_tabs_response");
          conflictError.status = response.status;
          conflictError.code = conflict && conflict.error && conflict.error.code;
          throw conflictError;
        }
        var responseUrl = new URL(response.url, window.location.href);
        if (!response.ok || !isSafePageTabUrl(responseUrl)) {
          var responseError = new Error("page_tabs_response");
          responseError.status = response.status;
          throw responseError;
        }
        return response.text().then(function (html) { return { html: html, url: responseUrl }; });
      });
    }
    fetchPageTabs().then(function (result) {
      if (pageTabState.version !== version || (canReplace && !canReplace())) return;
      if (historyMode !== "push" &&
          (surface.matches("[data-beeui-chat]") || surface.matches("[data-canvas-workspace]"))) {
        var currentUrl = new URL(window.location.href);
        if (currentUrl.searchParams.get("run_id") !== requestedCaseId ||
            currentUrl.searchParams.get("message_page") !== requestedMessagePage) return;
      }
      var documentNode = new DOMParser().parseFromString(result.html, "text/html");
      var surfaceId = surface.getAttribute("data-beeui-page-tabs-surface");
      var chat = surface.matches("[data-beeui-chat]");
      var canvas = surface.matches("[data-canvas-workspace]");
      var replacement = chat || canvas ? documentNode.getElementById(surface.id) : findPageTabsSurface(documentNode, surfaceId);
      if (!replacement || (chat ? !replacement.matches("[data-beeui-chat]") : canvas ? !replacement.matches("[data-canvas-workspace]") : replacement.getAttribute("data-beeui-page-tabs-progressive") !== "true")) throw new Error("page_tabs_identity");
      replacement.querySelectorAll('script:not(script[type="application/json"].beeui-chart-config):not(script[type="application/json"][data-graph-data])').forEach(function (script) { script.remove(); });
      replacement = document.importNode(replacement, true);
      var oldDraft = surface.querySelector('[data-chat-composer] textarea[name="message"]');
      var oldKey = pageTabsDraftKey(surface, pageTabState.currentUrl);
      var oldWorkspace = oldDraft && oldDraft.closest("[data-beeui-chat]");
      var oldComposer = oldWorkspace && JSON.parse(oldWorkspace.getAttribute("data-composer") || "null");
      if (oldDraft && oldComposer && !oldComposer.sensitive) pageTabDrafts.set(oldKey, oldDraft.value);
      else pageTabDrafts.delete(oldKey);
      var newDraft = replacement.querySelector('[data-chat-composer] textarea[name="message"]');
      var newKey = pageTabsDraftKey(replacement, result.url.href);
      var newWorkspace = newDraft && newDraft.closest("[data-beeui-chat]");
      var newComposer = newWorkspace && JSON.parse(newWorkspace.getAttribute("data-composer") || "null");
      if (newDraft && newComposer && !newComposer.sensitive && pageTabDrafts.has(newKey)) newDraft.value = pageTabDrafts.get(newKey);
      destroyComponents(surface);
      surface.replaceWith(replacement);
      if (historyMode === "push") window.history.pushState({}, "", result.url.href);
      if (historyMode === "replace") window.history.replaceState({}, "", result.url.href);
      pageTabState.currentUrl = result.url.href;
      if (chat) initChatWorkspace(replacement);
      if (canvas) initCanvasWorkspace(replacement);
      initComponents(replacement);
      if (canvas) replacement.querySelectorAll("[data-beeui-chat]").forEach(initChatWorkspace);
      if (restored) restored(replacement);
    }).catch(function (error) {
      if (pageTabState.version !== version || (error && error.name === "AbortError")) return;
      if (canReplace && !canReplace()) return;
      console.error("Progressive navigation failed", error);
      var parent = surface.parentElement;
      if (!parent || !surface.isConnected) return;
      parent.querySelectorAll("[data-page-tabs-read-error]").forEach(function (item) { item.remove(); });
      var ru = document.documentElement.lang.toLowerCase().indexOf("ru") === 0;
      var notice = document.createElement("div");
      notice.className = "alert alert-warning mt-2";
      notice.setAttribute("role", "alert");
      notice.setAttribute("data-page-tabs-read-error", "");
      var message = document.createElement("p");
      message.className = "mb-2";
      message.textContent = error && error.status === 409 && error.code === "case_updating"
        ? (ru ? "Кейс ещё обновляется. Текущая страница сохранена; повторите чтение." : "The Case is still updating. The current page is preserved; retry reading.")
        : error && error.status === 403
          ? (ru ? "Нет доступа к выбранному кейсу." : "Access to the selected Case was denied.")
          : (ru ? "Не удалось прочитать выбранный кейс. Текущая страница сохранена; повторите чтение." : "Could not read the selected Case. The current page is preserved; retry reading.");
      var retry = document.createElement("button");
      retry.type = "button";
      retry.className = "btn btn-sm btn-outline-secondary";
      retry.textContent = ru ? "Повторить чтение" : "Retry reading";
      retry.addEventListener("click", function () {
        notice.remove();
        replacePageTabs(surface, url, historyMode, restored, canReplace);
      });
      notice.append(message, retry);
      surface.insertAdjacentElement("afterend", notice);
    });
  }

  window.beeuiNavigatePageTabs = function (href, mode) {
    var surface = document.querySelector("[data-beeui-page-tabs-surface][data-beeui-page-tabs-progressive=true]");
    var url = new URL(href, window.location.href);
    if (!surface || !isSafePageTabUrl(url)) { window.location.assign(url.href); return; }
    replacePageTabs(surface, url, mode || "push");
  };

  document.addEventListener("click", function (event) {
    if (!(event.target instanceof Element)) return;
    var copy = event.target.closest("[data-detail-copy]");
    if (copy && navigator.clipboard) navigator.clipboard.writeText(copy.dataset.detailCopy).catch(function () {});
    var link = event.target.closest("a[data-beeui-page-tab]");
    if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    var surface = link.closest("[data-beeui-page-tabs-surface][data-beeui-page-tabs-progressive=true]");
    var url = new URL(link.href, window.location.href);
    if (!surface || !isSafePageTabUrl(url)) return;
    event.preventDefault();
    replacePageTabs(surface, url, "push");
  });

  window.addEventListener("popstate", function () {
    var surface = document.querySelector("[data-beeui-page-tabs-surface][data-beeui-page-tabs-progressive=true]");
    if (surface) replacePageTabs(surface, new URL(window.location.href), "none");
  });

  document.addEventListener("click", function (event) {
    if (!(event.target instanceof Element)) return;
    var navigation = event.target.closest("[data-chat-history-pagination]");
    var workspace = navigation && navigation.closest("[data-beeui-chat]");
    if (!workspace || typeof workspace.beeuiHandleHistoryPageClick !== "function") return;
    workspace.beeuiHandleHistoryPageClick(event);
  }, true);
  initComponents(document);
})();
