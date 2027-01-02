from __future__ import annotations

from dataclasses import replace
from pathlib import Path

from fastapi import FastAPI
from fastapi.testclient import TestClient

from beeui_module.core.paths import settings_path
from beeui_module.core.settings import load_settings
from beeui_module.core.version import get_version
from beeui_module.pages.config import load_beeui_config
from beeui_module.web.app import create_beeui_app, mount_beeui


def test_create_beeui_app_returns_fastapi_app() -> None:
    app = create_beeui_app()

    assert isinstance(app, FastAPI)


def test_get_index_returns_html() -> None:
    app = create_beeui_app()
    client = TestClient(app)

    response = client.get("/")

    assert response.status_code == 200
    assert "Dashboard" in response.text
    assert "Demo operator dashboard" in response.text
    assert "Workspace" in response.text
    assert 'href="/runs"' in response.text
    assert response.headers["X-BeeUI-Read-Only"] == "true"
    assert response.headers["Cache-Control"] == "no-store"


def test_get_runs_returns_html() -> None:
    app = create_beeui_app()
    client = TestClient(app)

    response = client.get("/runs")

    assert response.status_code == 200
    assert "Runs" in response.text
    assert "Placeholder page for future run overview" in response.text


def test_component_catalog_routes_render() -> None:
    app = create_beeui_app()
    client = TestClient(app)

    routes = [
        "/components",
        "/components/interface",
        "/components/forms",
        "/components/layout",
        "/components/extra",
        "/components/plugins",
    ]

    for route in routes:
        response = client.get(route)
        assert response.status_code == 200
        assert response.headers["X-BeeUI-Read-Only"] == "true"
        assert response.headers["Cache-Control"] == "no-store"


def test_component_catalog_routes_follow_route_prefix() -> None:
    settings = load_settings(settings_path())
    settings["web"]["route_prefix"] = "/bee"

    app = create_beeui_app(settings=settings)
    client = TestClient(app)

    prefixed = client.get("/bee/components")
    plain = client.get("/components")

    assert prefixed.status_code == 200
    assert plain.status_code == 404


def test_component_catalog_internal_links_follow_route_prefix() -> None:
    settings = load_settings(settings_path())
    settings["web"]["route_prefix"] = "/bee"

    app = create_beeui_app(settings=settings)
    client = TestClient(app)

    response = client.get("/bee/components/layout")

    assert response.status_code == 200
    assert 'href="/bee/"' in response.text
    assert 'href="/bee/components"' in response.text
    assert 'href="/components"' not in response.text


def test_get_health_returns_expected_payload() -> None:
    app = create_beeui_app()
    client = TestClient(app)

    response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "app": "beeui",
        "version": get_version(),
        "read_only": True,
    }
    assert response.headers["X-BeeUI-Read-Only"] == "true"
    assert response.headers["Cache-Control"] == "no-store"


def test_get_static_css_returns_file() -> None:
    app = create_beeui_app()
    client = TestClient(app)

    response = client.get("/static/css/beeui.css")

    assert response.status_code == 200
    assert "--beeui-sidebar-bg:" in response.text
    assert response.headers["X-BeeUI-Read-Only"] == "true"


def test_get_local_tabler_vendor_asset_returns_file() -> None:
    app = create_beeui_app()
    client = TestClient(app)

    response = client.get("/static/vendor/tabler/css/tabler.min.css")

    assert response.status_code == 200
    assert "--tblr-body-bg:" in response.text
    assert "--tblr-primary-rgb:" in response.text
    assert "Tabler v1.4.0" in response.text
    assert response.headers["X-BeeUI-Read-Only"] == "true"


def test_local_tabler_css_is_not_placeholder() -> None:
    css_path = Path("src/beeui_module/web/static/vendor/tabler/css/tabler.min.css")
    css = css_path.read_text(encoding="utf-8")

    assert css_path.stat().st_size > 100_000
    for marker in (
        ".page-wrapper",
        ".page-body",
        ".navbar-vertical",
        ".card",
        ".card-header",
        ".table-vcenter",
        ".badge",
        "--tblr-",
    ):
        assert marker in css

    lowered = css.lower()
    for forbidden in (
        "cdn.jsdelivr",
        "preview.tabler.io",
        "posthog",
        "scripts.tabler.io",
        "sourcemappingurl",
    ):
        assert forbidden not in lowered


def test_beeui_css_does_not_override_core_grid() -> None:
    css = Path("src/beeui_module/web/static/css/beeui.css").read_text(encoding="utf-8")

    for selector in (
        "\n.row {",
        "\n.col-lg-6 {",
        "\n.container-xl {",
        "\n.card {",
        "\n.table {",
        "\n.badge {",
        "\n.btn {",
    ):
        assert selector not in css


def test_beeui_theme_base_surface_override_is_theme_scoped() -> None:
    css = Path("src/beeui_module/web/static/css/beeui.css").read_text(encoding="utf-8")

    light_rule = css.index('[data-bs-theme="light"] .beeui-theme-base-gray')
    light_value = css.index("--beeui-surface: #ffffff;", light_rule)
    dark_rule = css.index('[data-bs-theme="dark"] .beeui-theme-base-gray')
    dark_value = css.index(
        "--beeui-surface: var(--tblr-bg-surface);",
        dark_rule,
    )

    assert light_rule < light_value < dark_rule < dark_value
    assert "\n.beeui-theme-base-gray," not in css


def test_beeui_footer_override_is_transparent() -> None:
    css = Path("src/beeui_module/web/static/css/beeui.css").read_text(encoding="utf-8")
    footer_rule = css.split(".beeui-footer {", 1)[1].split("}", 1)[0]

    assert "background: transparent;" in footer_rule
    assert "border-top: 0;" in footer_rule
    assert "#fff" not in footer_rule.lower()
    assert "white" not in footer_rule.lower()


def test_get_local_tabler_vendor_js_asset_returns_file() -> None:
    app = create_beeui_app()
    client = TestClient(app)

    response = client.get("/static/vendor/tabler/js/tabler.min.js")

    assert response.status_code == 200
    assert "Tabler v1.4.0" in response.text
    assert "Bootstrap v5.3.7" in response.text
    assert "sourceMappingURL" not in response.text
    assert response.headers["X-BeeUI-Read-Only"] == "true"


def test_html_does_not_include_external_assets_or_tracking() -> None:
    app = create_beeui_app()
    client = TestClient(app)

    response = client.get("/")
    html = response.text.lower()

    assert "http://" not in html
    assert "https://" not in html
    assert "posthog" not in html
    assert "scripts.tabler.io" not in html
    assert "docs.tabler.io" not in html
    assert "preview.tabler.io" not in html
    assert "preview/js/demo" not in html
    assert "preview/css/demo" not in html
    assert "@import url(http" not in html


def test_default_dark_shell_has_no_navbar_and_transparent_footer() -> None:
    response = TestClient(create_beeui_app()).get("/")

    assert response.status_code == 200
    assert "beeui-navbar" not in response.text
    assert (
        'class="footer footer-transparent d-print-none beeui-footer"' in response.text
    )


def test_html_uses_real_local_tabler_assets() -> None:
    app = create_beeui_app()
    client = TestClient(app)

    response = client.get("/")

    assert response.status_code == 200
    tabler_css = "/static/vendor/tabler/css/tabler.min.css"
    tabler_js = "/static/vendor/tabler/js/tabler.min.js"
    beeui_css = "/static/css/beeui.css"
    beeui_js = "/static/js/beeui.js"
    assert tabler_css in response.text
    assert tabler_js in response.text
    assert beeui_css in response.text
    assert beeui_js in response.text
    assert f"{beeui_js}?v=60" in response.text
    javascript_response = client.get(f"{beeui_js}?v=60")
    assert javascript_response.status_code == 200
    assert (
        javascript_response.content
        == Path("src/beeui_module/web/static/js/beeui.js").read_bytes()
    )
    static_cache_seconds = load_settings(settings_path())["web"]["cache_static"]
    assert javascript_response.headers["Cache-Control"] == (
        f"public, max-age={static_cache_seconds}"
    )
    assert response.text.index(tabler_css) < response.text.index(beeui_css)
    assert response.text.index(tabler_js) < response.text.index(beeui_js)
    assert "http://" not in response.text
    assert "https://" not in response.text
    assert 'data-bs-theme="dark"' in response.text
    assert "beeui-theme-primary-blue" in response.text
    assert "beeui-theme-base-gray" in response.text


def test_beeui_js_has_generic_live_table_enhancement() -> None:
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )

    assert "data-beeui-table-id" in javascript
    assert "AbortController" in javascript
    assert "DOMParser" in javascript
    assert "document.importNode(replacement, true);" in javascript
    assert "getTableState(replacement).hadSearch = state.hadSearch;" in javascript
    assert "history.replaceState" in javascript
    assert "beeuiInitDatepickers" in javascript
    assert "beeuiDestroyDatepickers" in javascript
    assert "priority" not in javascript
    assert "case_type" not in javascript


def test_beeui_chat_stop_waits_for_server_acceptance_and_bounds_terminal_polling() -> (
    None
):
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )

    assert "composer.cancel_action_id" in javascript
    assert "source_message_id: activeSendId" in javascript
    assert "Stop was not confirmed" in javascript
    assert "terminalConversationWaits < 5" in javascript
    assert "The Run is terminal, but its Case summary was not published." in javascript


def test_chat_execution_progress_preserves_status_colors_and_visible_wait_boundary() -> (
    None
):
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )

    assert '["blue", "green", "yellow", "red"]' in javascript
    assert (
        'progressValue.classList.add("bg-" + (progress.tone || "blue"))' in javascript
    )
    assert "card.isConnected && card.getClientRects().length > 0" in javascript


def test_beeui_js_resets_active_short_live_searches_without_sending_short_query() -> (
    None
):
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )
    input_handler = javascript.split('document.addEventListener("input"', 1)[1]
    input_handler = input_handler.split('document.addEventListener("change"', 1)[0]

    assert "hadSearch: value.length >= 3" in javascript
    assert "if (query.length >= 3)" in input_handler
    assert "else if (state.hadSearch)" in input_handler
    assert "var resetSearch = false;" in input_handler
    assert "resetSearch = true;" in input_handler
    assert "resetSearch ? input.name : null" in input_handler
    assert "url.searchParams.delete(excludedName);" in javascript
    assert "}, 275);" in input_handler
    assert "cancelTableRequest(table);" in input_handler
    assert "if (state.version !== version) return;" in javascript


def test_beeui_js_preserves_non_live_table_get_controls() -> None:
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )
    change_handler = javascript.split('document.addEventListener("change"', 1)[1]
    change_handler = change_handler.split('document.addEventListener("click"', 1)[0]

    assert "if (table) replaceLiveTable(table, pageSizeUrl);" in change_handler
    assert "else window.location.assign(pageSizeUrl.href);" in change_handler
    assert "data-beeui-table-auto-submit" in change_handler
    assert "select.form.requestSubmit()" in change_handler
    assert "if (!table) return;" not in change_handler


def test_datepicker_cleanup_is_available_for_live_table_replacement() -> None:
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )

    assert "window.beeuiDestroyDatepickers = destroyDatepickers" in javascript
    assert "beeuiDatepickerCleanup" in javascript
    assert "picker.destroy()" in javascript


def test_get_local_litepicker_vendor_js_asset_returns_file() -> None:
    app = create_beeui_app()
    client = TestClient(app)

    response = client.get("/static/vendor/litepicker/litepicker.min.js")

    assert response.status_code == 200
    assert "Litepicker" in response.text
    assert response.headers["X-BeeUI-Read-Only"] == "true"


def test_get_local_litepicker_vendor_css_asset_returns_file() -> None:
    app = create_beeui_app()
    client = TestClient(app)

    response = client.get("/static/vendor/litepicker/litepicker.min.css")

    assert response.status_code == 200
    assert ".litepicker" in response.text
    assert response.headers["X-BeeUI-Read-Only"] == "true"


def test_litepicker_vendor_js_is_not_placeholder() -> None:
    js_path = Path("src/beeui_module/web/static/vendor/litepicker/litepicker.min.js")

    assert js_path.stat().st_size > 50_000
    content = js_path.read_text(encoding="utf-8")
    assert "Litepicker" in content


def test_litepicker_vendor_css_is_not_placeholder() -> None:
    css_path = Path("src/beeui_module/web/static/vendor/litepicker/litepicker.min.css")

    assert css_path.stat().st_size > 5_000
    content = css_path.read_text(encoding="utf-8")
    assert ".litepicker" in content
    assert "sourceMappingURL" not in content


def test_html_does_not_include_litepicker_when_no_date_range() -> None:
    app = create_beeui_app()
    client = TestClient(app)

    response = client.get("/")
    html = response.text

    assert "/static/vendor/litepicker/litepicker.min.css" not in html
    assert "/static/vendor/litepicker/litepicker.min.js" not in html
    assert "new Litepicker" not in html
    assert "disableLitepickerStyles" not in html


def test_litepicker_dark_theme_overrides_are_scoped() -> None:
    css = Path("src/beeui_module/web/static/css/beeui.css").read_text(encoding="utf-8")

    assert '[data-bs-theme="dark"] .litepicker {' in css
    assert "--litepicker-container-months-color-bg: var(--beeui-surface);" in css
    assert "--litepicker-day-color: var(--beeui-text);" in css
    assert "--litepicker-button-reset-color: var(--beeui-text-muted);" in css


def test_litepicker_assets_follow_route_prefix() -> None:
    settings = load_settings(settings_path())
    settings["web"]["route_prefix"] = "/bee"

    app = create_beeui_app(settings=settings)
    client = TestClient(app)

    response = client.get("/bee/components/layout")

    assert response.status_code == 200
    assert "/bee/static/vendor/litepicker/" not in response.text


def test_product_title_is_escaped_in_html() -> None:
    settings = load_settings(settings_path())
    settings["product"]["title"] = "<script>alert(1)</script>"
    ui_config = load_beeui_config(settings_path().parent / "schema.yml")
    ui_config = replace(
        ui_config,
        layout=replace(
            ui_config.layout,
            navbar=replace(ui_config.layout.navbar, enabled=True),
        ),
    )

    app = create_beeui_app(settings=settings, ui_config=ui_config)
    client = TestClient(app)

    response = client.get("/")

    assert response.status_code == 200
    assert "<script>alert(1)</script>" not in response.text
    assert "&lt;script&gt;alert(1)&lt;/script&gt;" in response.text


def test_load_settings_fails_on_missing_web_port(tmp_path) -> None:
    config_path = tmp_path / "settings.yml"
    config_path.write_text(
        "app:\n"
        "  name: beeui\n"
        "web:\n"
        "  host: 127.0.0.1\n"
        "  route_prefix: ''\n"
        "  cache_static: 1\n"
        "logging:\n"
        "  clear_logs: true\n"
        "  utc: true\n"
        "  level: INFO\n"
        "  file: logs/app.log\n"
        "security:\n"
        "  html_autoescape: true\n"
        "  assets_ext: false\n"
        "features:\n"
        "  browser_artifact: false\n"
        "  config_preview: false\n"
        "  config_apply: false\n"
        "  operator_actions: false\n"
        "  api: false\n"
        "storage:\n"
        "  enabled: true\n"
        "  root: storage\n"
        "product:\n"
        "  id: demo\n"
        "  title: BeeUI Demo\n",
        encoding="utf-8",
    )

    try:
        load_settings(config_path)
    except ValueError as exc:
        assert str(exc) == "Missing required key: web.port"
    else:
        raise AssertionError("load_settings must fail fast when web.port is missing")


def test_load_settings_fails_on_invalid_web_port(tmp_path) -> None:
    config_path = tmp_path / "settings.yml"
    config_path.write_text(
        "app:\n"
        "  name: beeui\n"
        "web:\n"
        "  host: 127.0.0.1\n"
        "  port: bad\n"
        "  route_prefix: ''\n"
        "  cache_static: 1\n"
        "logging:\n"
        "  clear_logs: true\n"
        "  utc: true\n"
        "  level: INFO\n"
        "  file: logs/app.log\n"
        "security:\n"
        "  html_autoescape: true\n"
        "  assets_ext: false\n"
        "features:\n"
        "  browser_artifact: false\n"
        "  config_preview: false\n"
        "  config_apply: false\n"
        "  operator_actions: false\n"
        "  api: false\n"
        "storage:\n"
        "  enabled: true\n"
        "  root: storage\n"
        "product:\n"
        "  id: demo\n"
        "  title: BeeUI Demo\n",
        encoding="utf-8",
    )

    try:
        load_settings(config_path)
    except ValueError as exc:
        assert str(exc) == "web.port must be an integer in range 1..65535"
    else:
        raise AssertionError("load_settings must fail fast on invalid web.port")


def test_load_settings_fails_on_missing_web_cache_static(tmp_path) -> None:
    config_path = tmp_path / "settings.yml"
    config_path.write_text(
        "app:\n"
        "  name: beeui\n"
        "web:\n"
        "  host: 127.0.0.1\n"
        "  port: 8780\n"
        "  route_prefix: ''\n"
        "logging:\n"
        "  clear_logs: true\n"
        "  utc: true\n"
        "  level: INFO\n"
        "  file: logs/app.log\n"
        "security:\n"
        "  html_autoescape: true\n"
        "  assets_ext: false\n"
        "features:\n"
        "  browser_artifact: false\n"
        "  config_preview: false\n"
        "  config_apply: false\n"
        "  operator_actions: false\n"
        "  api: false\n"
        "storage:\n"
        "  enabled: true\n"
        "  root: storage\n"
        "product:\n"
        "  id: demo\n"
        "  title: BeeUI Demo\n",
        encoding="utf-8",
    )

    try:
        load_settings(config_path)
    except ValueError as exc:
        assert str(exc) == "Missing required key: web.cache_static"
    else:
        raise AssertionError(
            "load_settings must fail fast when web.cache_static is missing"
        )


def test_load_settings_fails_on_invalid_web_cache_static(tmp_path) -> None:
    config_path = tmp_path / "settings.yml"
    config_path.write_text(
        "app:\n"
        "  name: beeui\n"
        "web:\n"
        "  host: 127.0.0.1\n"
        "  port: 8780\n"
        "  route_prefix: ''\n"
        "  cache_static: bad\n"
        "logging:\n"
        "  clear_logs: true\n"
        "  utc: true\n"
        "  level: INFO\n"
        "  file: logs/app.log\n"
        "security:\n"
        "  html_autoescape: true\n"
        "  assets_ext: false\n"
        "features:\n"
        "  browser_artifact: false\n"
        "  config_preview: false\n"
        "  config_apply: false\n"
        "  operator_actions: false\n"
        "  api: false\n"
        "storage:\n"
        "  enabled: true\n"
        "  root: storage\n"
        "product:\n"
        "  id: demo\n"
        "  title: BeeUI Demo\n",
        encoding="utf-8",
    )

    try:
        load_settings(config_path)
    except ValueError as exc:
        assert str(exc) == "web.cache_static must be an integer >= 0"
    else:
        raise AssertionError("load_settings must fail fast on invalid web.cache_static")


def test_load_settings_fails_on_missing_security_assets_ext(tmp_path) -> None:
    config_path = tmp_path / "settings.yml"
    config_path.write_text(
        "app:\n"
        "  name: beeui\n"
        "web:\n"
        "  host: 127.0.0.1\n"
        "  port: 8780\n"
        "  route_prefix: ''\n"
        "  cache_static: 1\n"
        "logging:\n"
        "  clear_logs: true\n"
        "  utc: true\n"
        "  level: INFO\n"
        "  file: logs/app.log\n"
        "security:\n"
        "  html_autoescape: true\n"
        "features:\n"
        "  browser_artifact: false\n"
        "  config_preview: false\n"
        "  config_apply: false\n"
        "  operator_actions: false\n"
        "  api: false\n"
        "storage:\n"
        "  enabled: true\n"
        "  root: storage\n"
        "product:\n"
        "  id: demo\n"
        "  title: BeeUI Demo\n",
        encoding="utf-8",
    )

    try:
        load_settings(config_path)
    except ValueError as exc:
        assert str(exc) == "Missing required key: security.assets_ext"
    else:
        raise AssertionError(
            "load_settings must fail fast when security.assets_ext is missing"
        )


def test_load_settings_fails_on_invalid_security_assets_ext(tmp_path) -> None:
    config_path = tmp_path / "settings.yml"
    config_path.write_text(
        "app:\n"
        "  name: beeui\n"
        "web:\n"
        "  host: 127.0.0.1\n"
        "  port: 8780\n"
        "  route_prefix: ''\n"
        "  cache_static: 1\n"
        "logging:\n"
        "  clear_logs: true\n"
        "  utc: true\n"
        "  level: INFO\n"
        "  file: logs/app.log\n"
        "security:\n"
        "  html_autoescape: true\n"
        "  assets_ext: bad\n"
        "features:\n"
        "  browser_artifact: false\n"
        "  config_preview: false\n"
        "  config_apply: false\n"
        "  operator_actions: false\n"
        "  api: false\n"
        "storage:\n"
        "  enabled: true\n"
        "  root: storage\n"
        "product:\n"
        "  id: demo\n"
        "  title: BeeUI Demo\n",
        encoding="utf-8",
    )

    try:
        load_settings(config_path)
    except ValueError as exc:
        assert str(exc) == "security.assets_ext must be a boolean"
    else:
        raise AssertionError(
            "load_settings must fail fast on invalid security.assets_ext"
        )


def test_load_settings_fails_on_missing_features_browser_artifact(tmp_path) -> None:
    config_path = tmp_path / "settings.yml"
    config_path.write_text(
        "app:\n"
        "  name: beeui\n"
        "web:\n"
        "  host: 127.0.0.1\n"
        "  port: 8780\n"
        "  route_prefix: ''\n"
        "  cache_static: 1\n"
        "logging:\n"
        "  clear_logs: true\n"
        "  utc: true\n"
        "  level: INFO\n"
        "  file: logs/app.log\n"
        "security:\n"
        "  html_autoescape: true\n"
        "  assets_ext: false\n"
        "features:\n"
        "  config_preview: false\n"
        "  config_apply: false\n"
        "  operator_actions: false\n"
        "  api: false\n"
        "storage:\n"
        "  enabled: true\n"
        "  root: storage\n"
        "product:\n"
        "  id: demo\n"
        "  title: BeeUI Demo\n",
        encoding="utf-8",
    )

    try:
        load_settings(config_path)
    except ValueError as exc:
        assert str(exc) == "Missing required key: features.browser_artifact"
    else:
        raise AssertionError(
            "load_settings must fail fast when features.browser_artifact is missing"
        )


def test_page_with_tabs_renders_tabs_card() -> None:
    from dataclasses import replace

    from beeui_module.pages.models import PageTabsConfig, PageTabsItem

    settings = load_settings(settings_path())
    ui_config = load_beeui_config(settings_path().parent / "schema.yml")
    ui_config = replace(
        ui_config,
        pages=[
            replace(
                ui_config.pages[0],
                tabs=PageTabsConfig(
                    items=(PageTabsItem(tab_id="tab1", title="Tab 1", href="/"),),
                ),
            ),
            ui_config.pages[1],
        ],
    )
    app = create_beeui_app(settings=settings, ui_config=ui_config)
    client = TestClient(app)

    response = client.get("/")

    assert response.status_code == 200
    assert 'class="card beeui-page-tabs-card"' in response.text
    assert "Tab 1" in response.text


def test_progressive_page_tabs_render_canonical_links_and_controlled_icons() -> None:
    from dataclasses import replace

    from beeui_module.pages.models import PageTabsConfig, PageTabsItem

    settings = load_settings(settings_path())
    ui_config = load_beeui_config(settings_path().parent / "schema.yml")
    ui_config = replace(
        ui_config,
        pages=[
            replace(
                ui_config.pages[0],
                tabs=PageTabsConfig(
                    variant="compact_fill_icons",
                    progressive=True,
                    items=(
                        PageTabsItem(
                            tab_id="overview",
                            title="Overview",
                            href="/?tab=overview",
                            icon="dashboard",
                        ),
                        PageTabsItem(
                            tab_id="unknown",
                            title="Unknown",
                            href="/?tab=unknown",
                            icon="unknown",
                        ),
                        PageTabsItem(
                            tab_id="disabled",
                            title="Disabled",
                            href="/?tab=disabled",
                            icon="runs",
                            disabled=True,
                        ),
                    ),
                ),
            ),
            ui_config.pages[1],
        ],
    )
    response = TestClient(create_beeui_app(settings=settings, ui_config=ui_config)).get(
        "/?tab=overview"
    )

    assert response.status_code == 200
    assert 'data-beeui-page-tabs-surface="dashboard"' in response.text
    assert 'data-beeui-page-tabs-progressive="true"' in response.text
    assert "beeui-tabs-compact" in response.text
    assert 'href="/?tab=overview"' in response.text
    assert 'data-beeui-page-tab="true"' in response.text
    assert 'data-beeui-icon="dashboard"' in response.text
    assert 'data-beeui-icon="unknown"' in response.text
    assert 'aria-disabled="true"' in response.text
    assert '<i class="ti ti-dashboard icon me-2"' in response.text
    assert 'aria-hidden="true"' in response.text

    current_tabs = ui_config.pages[0].tabs
    assert current_tabs is not None

    icons_page = replace(
        ui_config.pages[0],
        tabs=replace(current_tabs, variant="icons"),
    )
    icons_config = replace(ui_config, pages=[icons_page, ui_config.pages[1]])
    icons_response = TestClient(
        create_beeui_app(settings=settings, ui_config=icons_config)
    ).get("/?tab=overview")

    assert icons_response.status_code == 200
    assert 'data-beeui-icon="dashboard"' in icons_response.text
    assert '<i class="ti ti-dashboard icon me-2"' in icons_response.text
    assert "nav-fill" not in icons_response.text


def test_progressive_page_tabs_keep_route_prefix_when_mounted() -> None:
    from beeui_module.pages.models import PageTabsConfig, PageTabsItem

    settings = load_settings(settings_path())
    ui_config = load_beeui_config(settings_path().parent / "schema.yml")
    ui_config = replace(
        ui_config,
        pages=[
            replace(
                ui_config.pages[0],
                tabs=PageTabsConfig(
                    progressive=True,
                    items=(
                        PageTabsItem(
                            tab_id="overview",
                            title="Overview",
                            href="/?tab=overview",
                        ),
                    ),
                ),
            ),
            ui_config.pages[1],
        ],
    )
    parent = FastAPI()
    mount_beeui(parent, path="/ui", settings=settings, ui_config=ui_config)
    response = TestClient(parent).get("/ui/?tab=overview&lang=ru")

    assert response.status_code == 200
    assert 'href="/ui/?lang=ru&amp;tab=overview"' in response.text
    assert 'data-beeui-static-prefix="/ui/static"' in response.text
    assert (
        'href="/ui/static/vendor/tabler-icons/tabler-icons.min.css?v=3.46.0"'
        in response.text
    )
    asset = TestClient(parent).get(
        "/ui/static/vendor/tabler-icons/tabler-icons.min.css"
    )
    font = TestClient(parent).get(
        "/ui/static/vendor/tabler-icons/fonts/tabler-icons.woff2"
    )
    assert asset.status_code == 200
    assert 'url("./fonts/tabler-icons.woff2?v3.46.0")' in asset.text
    assert font.status_code == 200


def test_page_tab_icons_spacing_active_inactive_and_disabled() -> None:
    from beeui_module.pages.models import PageTabsConfig, PageTabsItem

    settings = load_settings(settings_path())
    ui_config = load_beeui_config(settings_path().parent / "schema.yml")
    ui_config = replace(
        ui_config,
        pages=[
            replace(
                ui_config.pages[0],
                tabs=PageTabsConfig(
                    variant="icons",
                    items=(
                        PageTabsItem(
                            tab_id="overview",
                            title="Overview",
                            href="/?tab=overview",
                            icon="dashboard",
                        ),
                        PageTabsItem(
                            tab_id="queue",
                            title="Queue",
                            href="/?tab=queue",
                            icon="queue",
                        ),
                        PageTabsItem(
                            tab_id="messages",
                            title="Messages",
                            href="/?tab=messages",
                            icon="messages",
                        ),
                        PageTabsItem(
                            tab_id="disabled",
                            title="Disabled",
                            href="/?tab=disabled",
                            icon="ai",
                            disabled=True,
                        ),
                    ),
                ),
            ),
            ui_config.pages[1],
        ],
    )
    response = TestClient(create_beeui_app(settings=settings, ui_config=ui_config)).get(
        "/?tab=overview"
    )

    assert response.status_code == 200
    html = response.text
    assert html.count(' icon me-2"') == 4
    assert 'aria-hidden="true"' in html
    for icon in ("dashboard", "queue", "messages", "ai"):
        assert f'data-beeui-icon="{icon}"' in html
    assert 'class="nav-link active"' in html
    assert 'aria-selected="true"' in html
    assert 'aria-current="page"' in html
    assert 'aria-selected="false"' in html
    assert 'aria-disabled="true"' in html
    tabs_markup = html.split("data-beeui-page-tabs-surface=", 1)[1]
    tabs_markup = tabs_markup.split("</ul>", 1)[0]
    assert "<script" not in tabs_markup.lower()
    assert "onerror" not in tabs_markup.lower()
    assert "href=" in tabs_markup


def test_page_tab_icon_localized_title_stays_escaped_next_to_icon() -> None:
    from beeui_module.pages.models import PageTabsConfig, PageTabsItem

    settings = load_settings(settings_path())
    ui_config = load_beeui_config(settings_path().parent / "schema.yml")
    ui_config = replace(
        ui_config,
        pages=[
            replace(
                ui_config.pages[0],
                tabs=PageTabsConfig(
                    variant="icons",
                    progressive=True,
                    items=(
                        PageTabsItem(
                            tab_id="overview",
                            title={"en": "Overview", "ru": "Обзор"},
                            href="/?tab=overview",
                            icon="dashboard",
                        ),
                        PageTabsItem(
                            tab_id="queue",
                            title={"en": "Queue", "ru": "Очередь"},
                            href="/?tab=queue",
                            icon="queue",
                        ),
                    ),
                ),
            ),
            ui_config.pages[1],
        ],
    )
    response = TestClient(create_beeui_app(settings=settings, ui_config=ui_config)).get(
        "/?tab=overview&lang=ru"
    )

    assert response.status_code == 200
    html = response.text
    assert "Обзор" in html
    assert "Очередь" in html
    assert html.count(' icon me-2"') == 2
    assert 'data-beeui-page-tab="true"' in html
    assert 'data-beeui-page-tabs-progressive="true"' in html
    assert 'href="/?lang=ru&amp;tab=overview"' in html


def test_beeui_js_has_progressive_page_tabs_and_reusable_components() -> None:
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )

    for token in (
        "AbortController",
        "findPageTabsSurface",
        "data-beeui-page-tabs-surface",
        "history.pushState",
        'window.addEventListener("popstate"',
        "beeuiDestroyComponents",
        "beeuiInitComponents",
        "apexcharts.min.js",
        "litepicker.min.js",
        'script:not(script[type="application/json"].beeui-chart-config)',
    ):
        assert token in javascript


def test_page_without_tabs_renders_normal_blocks() -> None:
    app = create_beeui_app()
    client = TestClient(app)

    response = client.get("/runs")

    assert response.status_code == 200
    assert "beeui-page-tabs-card" not in response.text
    assert "No blocks configured" in response.text


def test_page_body_container_wrapper_consistent() -> None:
    settings = load_settings(settings_path())
    ui_config = load_beeui_config(settings_path().parent / "schema.yml")
    app = create_beeui_app(settings=settings, ui_config=ui_config)
    client = TestClient(app)

    for path in ("/", "/runs"):
        response = client.get(path)
        assert response.status_code == 200
        assert 'class="page-body"' in response.text
        body_idx = response.text.index('class="page-body"')
        container_idx = response.text.index("container-xl")
        assert container_idx > body_idx, (
            f"Path {path}: container-xl must be inside page-body"
        )


def test_configured_page_uses_page_body() -> None:
    settings = load_settings(settings_path())
    ui_config = load_beeui_config(settings_path().parent / "schema.yml")
    app = create_beeui_app(settings=settings, ui_config=ui_config)
    client = TestClient(app)

    response = client.get("/")

    assert response.status_code == 200
    body_idx = response.text.index('class="page-body"')
    container_idx = response.text.index("container-xl", body_idx)
    assert container_idx > body_idx
