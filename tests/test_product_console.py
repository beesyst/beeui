from __future__ import annotations

import asyncio
import re
import time
from pathlib import Path
from typing import Any, cast

from fastapi import FastAPI, Request
from fastapi.routing import APIRoute
from fastapi.testclient import TestClient

from beeui_module.adapters.base import ProductUiAdapterBase
from beeui_module.adapters.envelopes import (
    AdapterMetadata,
    AdapterWarning,
    error_result,
    ok_result,
    partial_result,
)
from beeui_module.core.paths import settings_path
from beeui_module.core.settings import load_settings
from beeui_module.web.app import create_beeui_app, mount_beeui


class FakeProductConsoleAdapter(ProductUiAdapterBase):
    def __init__(self) -> None:
        super().__init__(
            AdapterMetadata(
                product_id="fake_product",
                title="Fake Product",
                version="1.2.3",
                capabilities=("dashboard", "runs", "artifacts", "venues"),
                supported_pages=("/", "/runs", "/venues/{venue_id}"),
            )
        )

    def get_dashboard(self) -> Any:
        return partial_result(
            {
                "latest_run": {
                    "id": "run_safe_001",
                    "status": '<script>alert("x")</script>',
                },
                "summary": {
                    "mode": "paper",
                    "health": "degraded",
                },
                "kpi_items": [
                    {"label": "Total runs", "value": "12"},
                    {"label": "Healthy venues", "value": "2"},
                ],
                "raw_html": '<img src=x onerror="alert(1)">',
            },
            warnings=[
                AdapterWarning(
                    code="partial_data",
                    message="Dashboard is degraded",
                )
            ],
            meta={"source": "fake", "product": "fake_product"},
        )

    def list_runs(self) -> Any:
        return ok_result(
            [
                {
                    "id": "run_safe_001",
                    "status": "completed",
                    "started_at": "2026-06-06T10:00:00Z",
                    "completed_at": "2026-06-06T10:05:00Z",
                },
                {
                    "id": "run_safe_002",
                    "status": "running",
                    "started_at": "2026-06-06T10:07:00Z",
                },
            ],
            meta={"count": 2},
        )

    def get_run(self, run_id: str) -> Any:
        if run_id == "run_error_001":
            return error_result("not_found", "Run not found")
        return ok_result(
            {
                "id": run_id,
                "status": "completed",
                "started_at": "2026-06-06T10:00:00Z",
                "completed_at": "2026-06-06T10:05:00Z",
                "artifacts": [
                    {
                        "artifact_id": "report_json",
                        "content_type": "application/json",
                    }
                ],
            },
            meta={"run_id": run_id},
        )

    def get_venue_dashboard(self, venue_id: str) -> Any:
        if venue_id == "venue_partial_001":
            return partial_result(
                {
                    "venue_id": venue_id,
                    "status": "degraded",
                    "balance": "n/a",
                },
                warnings=[
                    AdapterWarning(
                        code="venue_partial",
                        message="Venue data is partial",
                    )
                ],
                meta={"venue_id": venue_id},
            )
        return ok_result(
            {
                "venue_id": venue_id,
                "status": "healthy",
                "balance": "1200.50",
            },
            meta={"venue_id": venue_id},
        )

    def list_artifacts(self, run_id: str) -> Any:
        return ok_result([])

    def read_artifact(self, run_id: str, artifact_id: str) -> Any:
        return ok_result(
            {
                "artifact_id": artifact_id,
                "content_type": "application/json",
                "content": {"ok": True},
            }
        )

    def get_config_read_model(self) -> Any:
        return ok_result({"read_only": True})


class LegacyProductConsoleAdapter:
    def __init__(self) -> None:
        self.metadata = AdapterMetadata(
            product_id="legacy_product",
            title="Legacy Product",
            version="1.0.0",
        )

    def get_dashboard(self) -> Any:
        return ok_result({})

    def list_runs(self) -> Any:
        return ok_result([])

    def get_run(self, run_id: str) -> Any:
        return ok_result({"id": run_id})

    def list_artifacts(self, run_id: str) -> Any:
        return ok_result([])

    def read_artifact(self, run_id: str, artifact_id: str) -> Any:
        return ok_result({})

    def get_config_read_model(self) -> Any:
        return ok_result({"read_only": True})


class MountedArtifactAdapter(FakeProductConsoleAdapter):
    def list_artifacts(self, run_id: str) -> Any:
        return ok_result(
            [{"artifact_id": "report_json", "content_type": "application/json"}]
        )


def test_synchronous_adapter_calls_do_not_block_event_loop() -> None:
    class SlowAdapter(FakeProductConsoleAdapter):
        def get_dashboard(self) -> Any:
            time.sleep(0.2)
            return super().get_dashboard()

    async def exercise() -> tuple[int, int, float]:
        app = create_beeui_app(adapter=SlowAdapter())
        dashboard_route = next(
            route
            for route in app.routes
            if isinstance(route, APIRoute) and route.path == "/api/dashboard"
        )
        health_route = next(
            route
            for route in app.routes
            if isinstance(route, APIRoute) and route.path == "/health"
        )

        dashboard_endpoint = dashboard_route.endpoint
        health_endpoint = health_route.endpoint
        request = Request({"type": "http", "app": app})
        started = time.monotonic()
        slow = asyncio.create_task(dashboard_endpoint(request))
        await asyncio.sleep(0)
        await asyncio.sleep(0.02)
        health = await asyncio.wait_for(health_endpoint(), timeout=0.1)
        health_elapsed = time.monotonic() - started
        dashboard = await slow
        return dashboard.status_code, health.status_code, health_elapsed

    dashboard_status, health_status, elapsed = asyncio.run(exercise())

    assert dashboard_status == 200
    assert health_status == 200
    assert elapsed < 0.15


def test_adapter_dashboard_html_and_api_work() -> None:
    app = create_beeui_app(adapter=FakeProductConsoleAdapter())
    client = TestClient(app)

    html = client.get("/")
    api = client.get("/api/dashboard")

    assert html.status_code == 200
    assert "Dashboard" in html.text
    assert "run_safe_001" in html.text
    assert "&lt;script&gt;alert" in html.text or "\\u003cscript\\u003e" in html.text
    assert "<script>alert" not in html.text

    assert api.status_code == 200
    payload = api.json()
    assert payload["ok"] is True
    assert payload["api"] == "beeui.v0"
    assert payload["read_only"] is True
    assert payload["data"]["latest_run"]["id"] == "run_safe_001"
    assert payload["meta"]["status"] == "partial"


def test_mounted_artifact_and_catalog_links_use_effective_external_prefix() -> None:
    parent = FastAPI()
    mount_beeui(parent, path="/ui", adapter=MountedArtifactAdapter())
    client = TestClient(parent)

    catalog = client.get("/ui/components?lang=ru")
    assert catalog.status_code == 200
    assert 'href="/ui/static/css/beeui.css?v=41"' in catalog.text
    assert 'href="/ui/"' in catalog.text
    assert 'href="/ui/components/interface?lang=ru"' in catalog.text
    assert 'href="/ui/components?lang=en"' in catalog.text

    artifact_list = client.get("/ui/runs/run_safe_001/artifacts")
    assert artifact_list.status_code == 200
    assert 'href="/ui/runs"' in artifact_list.text
    assert 'href="/ui/runs/run_safe_001/artifacts/report_json"' in artifact_list.text

    artifact_detail = client.get("/ui/runs/run_safe_001/artifacts/report_json")
    assert artifact_detail.status_code == 200
    assert 'href="/ui/runs/run_safe_001/artifacts"' in artifact_detail.text
    assert "/ui/ui/" not in artifact_detail.text


def test_adapter_dashboard_uses_page_body_container_wrapper() -> None:
    app = create_beeui_app(adapter=FakeProductConsoleAdapter())
    client = TestClient(app)

    response = client.get("/")

    assert response.status_code == 200
    body_idx = response.text.index('class="page-body"')
    container_idx = response.text.index("container-xl", body_idx)
    assert container_idx > body_idx


def test_adapter_runs_html_and_api_work() -> None:
    app = create_beeui_app(adapter=FakeProductConsoleAdapter())
    client = TestClient(app)

    html = client.get("/runs")
    api = client.get("/api/runs")

    assert html.status_code == 200
    assert "Run list" in html.text
    assert "run_safe_002" in html.text

    assert api.status_code == 200
    payload = api.json()
    assert payload["ok"] is True
    assert len(payload["data"]) == 2
    assert payload["meta"]["count"] == 2


def test_adapter_run_detail_html_and_api_work() -> None:
    app = create_beeui_app(adapter=FakeProductConsoleAdapter())
    client = TestClient(app)

    html = client.get("/runs/run_safe_001")
    api = client.get("/api/runs/run_safe_001")

    assert html.status_code == 200
    assert "Run run_safe_001" in html.text
    assert "report_json" in html.text

    assert api.status_code == 200
    payload = api.json()
    assert payload["ok"] is True
    assert payload["data"]["id"] == "run_safe_001"


def test_adapter_venue_dashboard_html_and_api_work() -> None:
    app = create_beeui_app(adapter=FakeProductConsoleAdapter())
    client = TestClient(app)

    html = client.get("/venues/venue_safe_001")
    api = client.get("/api/venues/venue_safe_001/dashboard")

    assert html.status_code == 200
    assert "Venue venue_safe_001" in html.text
    assert "healthy" in html.text

    assert api.status_code == 200
    payload = api.json()
    assert payload["ok"] is True
    assert payload["data"]["venue_id"] == "venue_safe_001"


def test_legacy_adapter_without_venue_method_is_supported() -> None:
    legacy_adapter = LegacyProductConsoleAdapter()
    app = create_beeui_app(adapter=cast(Any, legacy_adapter))
    client = TestClient(app)

    response = client.get("/api/venues/venue_safe_001/dashboard")

    assert response.status_code == 503
    payload = response.json()
    assert payload["ok"] is False
    assert payload["error"] == {
        "code": "unavailable",
        "message": "Adapter method get_venue_dashboard is unavailable",
    }


def test_invalid_ids_are_rejected() -> None:
    app = create_beeui_app(adapter=FakeProductConsoleAdapter())
    client = TestClient(app)

    invalid_run_html = client.get("/runs/../bad")
    invalid_run_api = client.get("/api/runs/bad;id")
    invalid_venue_html = client.get("/venues/bad;venue")
    invalid_venue_api = client.get("/api/venues/bad;venue/dashboard")

    assert invalid_run_html.status_code in {400, 404}
    assert invalid_run_api.status_code == 400
    assert invalid_run_api.json()["error"]["code"] == "invalid_id"
    assert invalid_venue_html.status_code == 400
    assert invalid_venue_api.status_code == 400
    assert invalid_venue_api.json()["error"]["code"] == "invalid_id"


def test_not_found_and_partial_states_are_explicit() -> None:
    app = create_beeui_app(adapter=FakeProductConsoleAdapter())
    client = TestClient(app)

    missing_run = client.get("/api/runs/run_error_001")
    partial_venue = client.get("/api/venues/venue_partial_001/dashboard")

    assert missing_run.status_code == 404
    assert missing_run.json()["ok"] is False
    assert missing_run.json()["error"]["code"] == "not_found"

    assert partial_venue.status_code == 200
    assert partial_venue.json()["ok"] is True
    assert partial_venue.json()["meta"]["status"] == "partial"


def test_demo_mode_still_uses_configured_pages_without_adapter() -> None:
    app = create_beeui_app()
    client = TestClient(app)

    response = client.get("/")

    assert response.status_code == 200
    assert "Demo operator dashboard" in response.text
    assert client.get("/api/dashboard").status_code == 404


def test_route_prefix_and_embedded_mount_work_for_product_console() -> None:
    settings = load_settings(settings_path())
    settings["web"]["route_prefix"] = "/bee"

    prefixed_app = create_beeui_app(
        settings=settings,
        adapter=FakeProductConsoleAdapter(),
    )
    prefixed_client = TestClient(prefixed_app)

    prefixed_dashboard = prefixed_client.get("/bee/")
    assert prefixed_dashboard.status_code == 200
    assert 'href="/bee/runs/run_safe_001"' in prefixed_dashboard.text
    assert prefixed_client.get("/bee/api/dashboard").status_code == 200
    assert prefixed_client.get("/").status_code == 404

    parent = FastAPI()
    mount_beeui(parent, path="/ui", adapter=FakeProductConsoleAdapter())
    mounted_client = TestClient(parent)

    mounted_dashboard = mounted_client.get("/ui/")
    assert mounted_dashboard.status_code == 200
    assert 'href="/ui/runs/run_safe_001"' in mounted_dashboard.text
    assert mounted_client.get("/ui/api/runs").status_code == 200
    assert mounted_client.get("/ui/venues/venue_safe_001").status_code == 200
    mounted_run = mounted_client.get("/ui/runs/run_safe_001")
    assert mounted_run.status_code == 200
    assert 'href="/ui/runs/run_safe_001/artifacts/report_json"' in mounted_run.text


def test_html_escapes_adapter_values() -> None:
    app = create_beeui_app(adapter=FakeProductConsoleAdapter())
    client = TestClient(app)

    response = client.get("/")

    assert response.status_code == 200
    assert '<img src=x onerror="alert(1)">' not in response.text
    assert "\\u003cimg" in response.text or "&lt;img" in response.text


def test_malformed_dashboard_api_is_rejected() -> None:
    class MalformedDashboardAdapter(FakeProductConsoleAdapter):
        def get_dashboard(self) -> Any:
            return ok_result(["not", "an", "object"])

    client = TestClient(create_beeui_app(adapter=MalformedDashboardAdapter()))

    response = client.get("/api/dashboard")

    assert response.status_code == 502
    payload = response.json()
    assert payload["ok"] is False
    assert payload["error"]["code"] == "malformed_adapter_payload"
    assert (
        payload["error"]["message"] == "Adapter returned non-object dashboard payload"
    )


def test_malformed_runs_api_is_rejected() -> None:
    class MalformedRunsAdapter(FakeProductConsoleAdapter):
        def list_runs(self) -> Any:
            return ok_result({"not": "a list"})

    client = TestClient(create_beeui_app(adapter=MalformedRunsAdapter()))

    response = client.get("/api/runs")

    assert response.status_code == 502
    payload = response.json()
    assert payload["ok"] is False
    assert payload["error"]["code"] == "malformed_adapter_payload"


def test_malformed_run_detail_api_is_rejected() -> None:
    class MalformedRunAdapter(FakeProductConsoleAdapter):
        def get_run(self, run_id: str) -> Any:
            return ok_result(["not", "an", "object"])

    client = TestClient(create_beeui_app(adapter=MalformedRunAdapter()))

    response = client.get("/api/runs/run_safe_001")

    assert response.status_code == 502
    payload = response.json()
    assert payload["ok"] is False
    assert payload["error"]["code"] == "malformed_adapter_payload"


def test_malformed_venue_api_is_rejected() -> None:
    class MalformedVenueAdapter(FakeProductConsoleAdapter):
        def get_venue_dashboard(self, venue_id: str) -> Any:
            return ok_result(["not", "an", "object"])

    client = TestClient(create_beeui_app(adapter=MalformedVenueAdapter()))

    response = client.get("/api/venues/venue_safe_001/dashboard")

    assert response.status_code == 502
    payload = response.json()
    assert payload["ok"] is False
    assert payload["error"]["code"] == "malformed_adapter_payload"


def test_dashboard_secrets_are_redacted_in_html_and_api() -> None:
    class SecretDashboardAdapter(FakeProductConsoleAdapter):
        def get_dashboard(self) -> Any:
            return ok_result(
                {
                    "summary": {
                        "api_key": "sk-live-probe",
                        "nested": {"token": "token-live-probe"},
                    },
                    "plain": "safe-value",
                }
            )

    client = TestClient(create_beeui_app(adapter=SecretDashboardAdapter()))

    html = client.get("/")
    api = client.get("/api/dashboard")

    assert "sk-live-probe" not in html.text
    assert "token-live-probe" not in html.text
    assert "sk-live-probe" not in api.text
    assert "token-live-probe" not in api.text
    assert "safe-value" in html.text
    assert "safe-value" in api.text


def test_warning_and_meta_secrets_are_redacted_in_html_and_api() -> None:
    class SecretEnvelopeAdapter(FakeProductConsoleAdapter):
        def get_dashboard(self) -> Any:
            return ok_result(
                {"plain": "safe-value"},
                warnings=[
                    AdapterWarning(
                        code="adapter_warning",
                        message="api_key=warning-live-probe",
                    )
                ],
                meta={
                    "session": "session-live-probe",
                    "nested": {"credential": "credential-live-probe"},
                },
            )

    client = TestClient(create_beeui_app(adapter=SecretEnvelopeAdapter()))

    html = client.get("/")
    api = client.get("/api/dashboard")

    for secret in (
        "warning-live-probe",
        "session-live-probe",
        "credential-live-probe",
    ):
        assert secret not in html.text
        assert secret not in api.text
    assert "safe-value" in html.text
    assert "safe-value" in api.text


def test_adapter_error_message_secret_is_redacted_in_html_and_api() -> None:
    class SecretErrorAdapter(FakeProductConsoleAdapter):
        def get_dashboard(self) -> Any:
            return error_result(
                "adapter_error",
                "api_key=error-live-probe",
            )

    client = TestClient(create_beeui_app(adapter=SecretErrorAdapter()))

    html = client.get("/")
    api = client.get("/api/dashboard")

    assert html.status_code == 502
    assert api.status_code == 502
    assert "error-live-probe" not in html.text
    assert "error-live-probe" not in api.text
    assert "*** REDACTED ***" in html.text
    assert "*** REDACTED ***" in api.text


def test_no_product_specific_imports_in_console_router() -> None:
    source = Path("src/beeui_module/pages/product_console.py").read_text(
        encoding="utf-8"
    )
    assert "beecap_module" not in source
    assert "beeagent_module" not in source


def test_adapter_chart_layout_block_renders() -> None:
    class ChartLayoutAdapter(FakeProductConsoleAdapter):
        def get_dashboard(self) -> Any:
            return ok_result(
                {
                    "layout": [
                        {
                            "type": "chart",
                            "title": "BTC/USD Chart",
                            "width": 6,
                            "series": [{"name": "BTC/USD", "data": [1, 2, 3]}],
                        },
                        {
                            "type": "metric_card",
                            "title": "Metric",
                            "value": "42",
                            "width": 6,
                        },
                    ],
                    "latest_run": {"id": "run_001", "status": "ok"},
                }
            )

    app = create_beeui_app(adapter=ChartLayoutAdapter())
    client = TestClient(app)

    response = client.get("/")

    assert response.status_code == 200
    assert "BTC/USD Chart" in response.text
    assert "Metric" in response.text
    assert "Unsupported block type: chart" not in response.text
    assert "TemplateNotFound" not in response.text
    assert "http://" not in response.text
    assert "https://" not in response.text
    assert 'data-chart-unavailable-message="Chart unavailable"' in response.text
    assert 'data-chart-error-message="Chart render error"' in response.text

    ru_response = client.get("/?lang=ru")

    assert 'data-chart-unavailable-message="График недоступен"' in ru_response.text
    assert 'data-chart-error-message="Ошибка рендеринга графика"' in ru_response.text


def test_leaderboard_layout_renders_escaped_initials_without_image_urls() -> None:
    class LeaderboardAdapter(FakeProductConsoleAdapter):
        def get_dashboard(self) -> Any:
            return ok_result(
                {
                    "layout": [
                        {
                            "type": "leaderboard",
                            "title": "<Team>",
                            "subtitle": "September",
                            "items": [
                                {
                                    "rank": 1,
                                    "label": "<Name>",
                                    "initials": "NN",
                                    "avatar_tone": "purple",
                                    "value": "19 emails",
                                    "meta": "90%",
                                    "progress": 90,
                                    "progress_tone": "green",
                                }
                            ],
                        }
                    ]
                }
            )

    response = TestClient(create_beeui_app(adapter=LeaderboardAdapter())).get("/")
    assert response.status_code == 200
    assert "&lt;Team&gt;" in response.text
    assert "&lt;Name&gt;" in response.text
    assert 'class="card beeui-layout-card"' in response.text
    assert 'class="beeui-section-title"' in response.text
    assert 'class="beeui-section-subtitle mt-1"' in response.text
    assert 'class="avatar rounded-circle bg-purple-lt text-purple"' in response.text
    assert 'class="list-group list-group-flush"' in response.text
    assert (
        'class="beeui-progress-native mt-2 beeui-progress-tone-green"' in response.text
    )
    assert 'value="90"' in response.text
    assert 'max="100"' in response.text
    assert "background-image" not in response.text


def test_leaderboard_layout_renders_empty_state() -> None:
    class EmptyLeaderboardAdapter(FakeProductConsoleAdapter):
        def get_dashboard(self) -> Any:
            return ok_result(
                {
                    "layout": [
                        {
                            "type": "leaderboard",
                            "title": "Team leaderboard",
                            "items": [],
                        }
                    ]
                }
            )

    response = TestClient(create_beeui_app(adapter=EmptyLeaderboardAdapter())).get("/")

    assert response.status_code == 200
    assert "No items to display." in response.text


def test_chart_layout_html_escapes_adapter_values() -> None:
    class UnsafeChartAdapter(FakeProductConsoleAdapter):
        def get_dashboard(self) -> Any:
            return ok_result(
                {
                    "layout": [
                        {
                            "type": "chart",
                            "title": "<script>alert(1)</script>",
                            "subtitle": "<b>subtitle</b>",
                            "hint": "<img src=x onerror=alert(1)>",
                            "series": [{"name": "close", "data": [1, 2, 3]}],
                        }
                    ]
                }
            )

    response = TestClient(create_beeui_app(adapter=UnsafeChartAdapter())).get("/")

    assert response.status_code == 200
    assert "&lt;script&gt;alert(1)&lt;/script&gt;" in response.text
    assert "&lt;b&gt;subtitle&lt;/b&gt;" in response.text
    assert "&lt;img src=x onerror=alert(1)&gt;" in response.text
    assert "<script>alert(1)</script>" not in response.text
    assert "<img src=x onerror=alert(1)>" not in response.text


def test_chart_layout_html_uses_safe_json_script_config() -> None:
    class UnsafeChartConfigAdapter(FakeProductConsoleAdapter):
        def get_dashboard(self) -> Any:
            return ok_result(
                {
                    "layout": [
                        {
                            "type": "chart",
                            "title": "Safe chart config",
                            "series": [
                                {
                                    "name": 'A <script>x</script> "quote"',
                                    "data": [1, 2, 3],
                                }
                            ],
                        }
                    ]
                }
            )

    response = TestClient(create_beeui_app(adapter=UnsafeChartConfigAdapter())).get("/")

    assert response.status_code == 200
    assert "<script>x</script>" not in response.text
    assert 'type="application/json"' in response.text
    assert "beeui-chart-config" in response.text
    assert 'data-chart-config="{' not in response.text
    assert "|safe" not in response.text
    assert "\\u003cscript\\u003ex\\u003c/script\\u003e" in response.text


def test_chart_templates_do_not_use_unsafe_serialization() -> None:
    template_root = Path("src/beeui_module/web/templates")
    chart = (template_root / "components/layout/chart.html").read_text(encoding="utf-8")
    base = (template_root / "base.html").read_text(encoding="utf-8")

    assert "|safe" not in chart
    assert 'data-chart-config="{{' not in chart
    assert "innerHTML" not in base


def test_chart_runtime_handles_sync_and_async_render_failures() -> None:
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )

    assert "function chartError(element, state)" in javascript
    assert "var rendered = chart.render();" in javascript
    assert "rendered.then(function ()" in javascript
    assert 'chartError(element, "unavailable");' in javascript
    assert 'chartError(element, "error");' in javascript
    assert "data-chart-unavailable-message" in javascript
    assert "data-chart-error-message" in javascript
    assert "window.beeuiRegisterChart(chart);" in javascript
    assert "catch (_)" in javascript
    assert "e.message" not in javascript


def test_funnel_runtime_uses_bounded_colors_and_escaped_one_line_tooltip() -> None:
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )
    stylesheet = Path("src/beeui_module/web/static/css/beeui.css").read_text(
        encoding="utf-8"
    )

    assert "function resolveTablerChartColors(config)" in javascript
    for token in (
        "primary",
        "secondary",
        "success",
        "warning",
        "danger",
        "info",
        "blue",
        "azure",
        "indigo",
        "purple",
        "pink",
        "red",
        "orange",
        "yellow",
        "lime",
        "green",
        "teal",
        "cyan",
        "chart-[1-5]",
    ):
        assert token in javascript
    assert "function configureFunnelTooltip(config)" in javascript
    assert "function escapeChartTooltipHtml(value)" in javascript
    assert "function isSafeTooltipColor(color)" in javascript
    assert '"beeui-funnel-tooltip"' in javascript
    assert "dataPointIndex" in javascript
    assert "configureFunnelTooltip(config);" in javascript
    assert ".beeui-chart-container-funnel .apexcharts-legend" in stylesheet
    assert "flex-wrap: wrap;" in stylesheet
    assert "justify-content: center;" in stylesheet
    assert "width: 0.5rem !important;" in stylesheet
    assert "height: 0.5rem !important;" in stylesheet
    assert "border-radius: 0 !important;" in stylesheet
    assert "margin-right: 0.375rem !important;" in stylesheet
    assert (
        ".beeui-chart-card .beeui-chart-container-funnel .apexcharts-grid line,\n"
        ".beeui-chart-card .beeui-chart-container-funnel .apexcharts-grid-borders line {\n"
        "  stroke: transparent;\n}" in stylesheet
    )
    assert ".beeui-funnel-tooltip" in stylesheet
    assert "display: inline-flex;" in stylesheet
    assert "white-space: nowrap;" in stylesheet


def test_nested_chart_in_group_loads_chart_asset() -> None:
    class NestedChartAdapter(FakeProductConsoleAdapter):
        def get_dashboard(self) -> Any:
            return ok_result(
                {
                    "layout": [
                        {
                            "type": "group",
                            "children": [
                                {
                                    "type": "chart",
                                    "title": "Nested chart",
                                    "series": [{"name": "x", "data": [1, 2, 3]}],
                                }
                            ],
                        }
                    ]
                }
            )

    response = TestClient(create_beeui_app(adapter=NestedChartAdapter())).get("/")

    assert response.status_code == 200
    assert "beeui-chart-container" in response.text
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )
    assert '"apexcharts", prefix + "/vendor/apexcharts/apexcharts.min.js"' in javascript


def test_layout_links_use_route_prefix_and_embedded_mount() -> None:
    class LayoutAdapter(FakeProductConsoleAdapter):
        def get_dashboard(self) -> Any:
            return ok_result(
                {
                    "layout": [
                        {
                            "type": "hero_snapshot",
                            "title": "<script>alert(1)</script>",
                            "items": [
                                {
                                    "label": "Safe run",
                                    "value": "run_safe_001",
                                    "href": "/runs/run_safe_001",
                                },
                                {
                                    "label": "Unsafe run",
                                    "value": "external",
                                    "href": "https://example.com",
                                },
                            ],
                        },
                        {
                            "type": "attention_list",
                            "title": "Attention",
                            "items": [
                                {
                                    "label": "Check",
                                    "message": "Review state",
                                    "severity": "warning",
                                }
                            ],
                        },
                    ]
                }
            )

    settings = load_settings(settings_path())
    settings["web"]["route_prefix"] = "/bee"
    prefixed_client = TestClient(
        create_beeui_app(settings=settings, adapter=LayoutAdapter())
    )
    response = prefixed_client.get("/bee/")

    assert response.status_code == 200
    for marker in (
        "page-wrapper",
        "page-header",
        "page-body",
        "container-xl",
        "row row-deck row-cards",
        "card",
        "card-header",
        "card-body",
    ):
        assert marker in response.text
    assert "row row-deck row-cards" in response.text
    assert "status-dot" in response.text
    assert "&lt;script&gt;alert(1)&lt;/script&gt;" in response.text
    assert '<a href="/bee/runs/run_safe_001">' in response.text
    assert 'href="https://example.com"' not in response.text

    parent = FastAPI()
    mount_beeui(parent, path="/ui", adapter=LayoutAdapter())
    mounted_response = TestClient(parent).get("/ui/")

    assert mounted_response.status_code == 200
    assert '<a href="/ui/runs/run_safe_001">' in mounted_response.text


def test_data_table_links_use_route_prefix_and_embedded_mount() -> None:
    class DataTableAdapter(FakeProductConsoleAdapter):
        def get_dashboard(self) -> Any:
            return ok_result(
                {
                    "layout": [
                        {
                            "type": "data_table",
                            "title": "Runs",
                            "toolbar": {
                                "actions": [
                                    {"label": "All runs", "href": "/runs"},
                                ]
                            },
                            "columns": [
                                {"key": "run", "label": "Run", "cell": "link"},
                                {"key": "actions", "label": "", "cell": "actions"},
                            ],
                            "rows": [
                                {
                                    "run": {
                                        "label": "Open run",
                                        "href": "/runs/run_safe_001",
                                    },
                                    "actions": [
                                        {
                                            "label": "Edit",
                                            "href": "/runs/run_safe_001/edit",
                                        }
                                    ],
                                }
                            ],
                            "pagination": {
                                "label": "Showing 1 to 1 of 2 entries",
                                "pages": [
                                    {
                                        "label": "2",
                                        "href": "/runs?page=2",
                                    }
                                ],
                            },
                        }
                    ]
                }
            )

    settings = load_settings(settings_path())
    settings["web"]["route_prefix"] = "/bee"
    prefixed_response = TestClient(
        create_beeui_app(settings=settings, adapter=DataTableAdapter())
    ).get("/bee/")

    assert prefixed_response.status_code == 200
    assert 'href="/bee/runs"' in prefixed_response.text
    assert '<a href="/bee/runs/run_safe_001">Open run</a>' in prefixed_response.text
    assert 'href="/bee/runs/run_safe_001/edit"' in prefixed_response.text
    assert 'href="/bee/runs?page=2"' in prefixed_response.text

    parent = FastAPI()
    mount_beeui(parent, path="/ui", adapter=DataTableAdapter())
    mounted_response = TestClient(parent).get("/ui/")

    assert mounted_response.status_code == 200
    assert 'href="/ui/runs"' in mounted_response.text
    assert '<a href="/ui/runs/run_safe_001">Open run</a>' in mounted_response.text
    assert 'href="/ui/runs/run_safe_001/edit"' in mounted_response.text
    assert 'href="/ui/runs?page=2"' in mounted_response.text


def test_kpi_template_uses_responsive_card_grid() -> None:
    template = Path(
        "src/beeui_module/web/templates/components/layout/kpi_strip.html"
    ).read_text(encoding="utf-8")

    assert 'class="col-12 col-sm-6 col-lg-3"' in template
    assert 'class="card h-100"' in template
    assert 'class="card-body text-center"' in template
    assert 'class="col-sm"' not in template


def test_kpi_layout_html_escapes_adapter_title_and_value() -> None:
    class UnsafeKpiAdapter(FakeProductConsoleAdapter):
        def get_dashboard(self) -> Any:
            return ok_result(
                {
                    "layout": [
                        {
                            "type": "kpi_strip",
                            "title": "<script>bad</script>",
                            "items": [
                                {
                                    "label": "Unsafe value",
                                    "value": "<script>bad</script>",
                                }
                            ],
                        }
                    ]
                }
            )

    response = TestClient(create_beeui_app(adapter=UnsafeKpiAdapter())).get("/")

    assert response.status_code == 200
    assert response.text.count("&lt;script&gt;bad&lt;/script&gt;") == 2
    assert "<script>bad</script>" not in response.text


def test_data_table_toolbar_renders_one_column_chooser_after_first_search() -> None:
    class ToolbarAdapter(FakeProductConsoleAdapter):
        def get_dashboard(self) -> Any:
            return ok_result(
                {
                    "layout": [
                        {
                            "type": "data_table",
                            "title": "Queue",
                            "toolbar": {
                                "fields": [
                                    {
                                        "type": "date_range",
                                        "from_value": "2026-07-01",
                                        "to_value": "2026-07-31",
                                    },
                                    {"type": "text", "name": "q", "value": "first"},
                                    {
                                        "type": "text",
                                        "name": "owner",
                                        "value": "second",
                                    },
                                    {
                                        "type": "select",
                                        "name": "status",
                                        "options": [{"value": "open", "label": "Open"}],
                                    },
                                ],
                                "hidden": {"tab": "queue"},
                                "column_toggles": [
                                    {"key": "id", "label": "ID", "visible": True},
                                    {
                                        "key": "owner",
                                        "label": "Owner",
                                        "visible": False,
                                    },
                                ],
                                "reset": {"label": "Reset", "href": "/?reset=1"},
                                "apply": {"label": "Apply"},
                            },
                            "columns": [{"key": "id", "label": "ID"}],
                            "rows": [{"id": {"label": "001"}}],
                        }
                    ]
                }
            )

    response = TestClient(create_beeui_app(adapter=ToolbarAdapter())).get("/")

    assert response.status_code == 200
    assert response.text.count("beeui-canonical-table") == 1
    assert response.text.count("beeui-columns-ellipsis") == 1
    assert "btn-outline-secondary" in response.text
    assert "icon-tabler-dots" in response.text
    assert "icon-tabler-dots-vertical" not in response.text
    assert "input-group input-group-flat" in response.text
    assert "ctrl + K" not in response.text
    assert response.text.index('name="q"') < response.text.index(
        "beeui-columns-ellipsis"
    )
    assert response.text.index("beeui-columns-ellipsis") < response.text.index(
        'name="owner"'
    )
    chooser_start = response.text.index("beeui-columns-ellipsis")
    chooser_end = response.text.index("</div>", chooser_start)
    chooser = response.text[chooser_start : chooser_end + len("</div>")]
    assert 'class="dropdown-item active"' in chooser
    assert "ID" in chooser
    assert "Owner" in chooser
    assert 'name="tab" value="queue"' in response.text
    assert 'href="/?reset=1"' in response.text
    assert (
        '<button type="submit" class="btn btn-sm btn-primary">Apply</button>'
        in response.text
    )
    assert 'style="visibility:hidden"' not in response.text
    assert "icon-tabler-dots" in response.text
    assert "icon-tabler-dots-vertical" not in response.text


def test_data_table_legacy_search_renders_in_header() -> None:
    class LegacySearchAdapter(FakeProductConsoleAdapter):
        def get_dashboard(self) -> Any:
            return ok_result(
                {
                    "layout": [
                        {
                            "type": "data_table",
                            "title": "LegacySearch",
                            "toolbar": {"search": True},
                            "columns": [{"key": "id", "label": "ID"}],
                            "rows": [{"id": {"label": "001"}}],
                        }
                    ]
                }
            )

    response = TestClient(create_beeui_app(adapter=LegacySearchAdapter())).get("/")

    assert response.status_code == 200
    assert "beeui-table-search" in response.text


def test_data_table_legacy_entries_renders_in_header() -> None:
    class LegacyEntriesAdapter(FakeProductConsoleAdapter):
        def get_dashboard(self) -> Any:
            return ok_result(
                {
                    "layout": [
                        {
                            "type": "data_table",
                            "title": "LegacyEntries",
                            "toolbar": {"entries": True},
                            "columns": [{"key": "id", "label": "ID"}],
                            "rows": [{"id": {"label": "001"}}],
                        }
                    ]
                }
            )

    response = TestClient(create_beeui_app(adapter=LegacyEntriesAdapter())).get("/")

    assert response.status_code == 200
    assert "beeui-table-entries" in response.text


def test_data_table_toolbar_inside_card_header_not_separate_body() -> None:
    class ToolbarHeaderAdapter(FakeProductConsoleAdapter):
        def get_dashboard(self) -> Any:
            return ok_result(
                {
                    "layout": [
                        {
                            "type": "data_table",
                            "title": "Queue",
                            "toolbar": {
                                "fields": [
                                    {
                                        "type": "date_range",
                                        "from_value": "2026-07-01",
                                        "to_value": "2026-07-31",
                                    },
                                    {"type": "text", "name": "q", "value": "hello"},
                                ],
                                "reset": {"label": "Reset", "href": "/?reset=1"},
                            },
                            "columns": [{"key": "id", "label": "ID"}],
                            "rows": [{"id": {"label": "001"}}],
                        }
                    ]
                }
            )

    response = TestClient(create_beeui_app(adapter=ToolbarHeaderAdapter())).get("/")

    assert response.status_code == 200
    assert "card-body border-bottom py-2" not in response.text
    assert "beeui-table-toolbar" in response.text
    assert "table card-table" in response.text


def test_data_table_date_range_has_single_trigger_and_hidden_inputs() -> None:
    class DateIconAdapter(FakeProductConsoleAdapter):
        def get_dashboard(self) -> Any:
            return ok_result(
                {
                    "layout": [
                        {
                            "type": "data_table",
                            "title": "Dates",
                            "toolbar": {
                                "fields": [
                                    {
                                        "type": "date_range",
                                        "from_value": "2026-07-01",
                                        "to_value": "2026-07-31",
                                    },
                                ],
                            },
                            "columns": [{"key": "id", "label": "ID"}],
                            "rows": [{"id": {"label": "001"}}],
                        }
                    ]
                }
            )

    response = TestClient(create_beeui_app(adapter=DateIconAdapter())).get("/")

    assert response.status_code == 200
    html = response.text
    assert "beeui-dr-trigger" in html
    assert "beeui-dr-input" in html
    assert "beeui-dr-from" in html
    assert "beeui-dr-to" in html
    assert 'type="hidden"' in html
    assert 'name="date_from"' in html
    assert 'name="date_to"' in html
    assert 'class="input-icon-addon"' in html
    assert (
        "M4 7a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2v-12z"
        in html
    )
    assert "2026-07-01" in html
    assert "2026-07-31" in html
    assert "beeui-date-from-wrapper" not in html
    assert "beeui-date-to-wrapper" not in html


def test_data_table_toolbar_search_submits_on_enter() -> None:
    class SearchEnterAdapter(FakeProductConsoleAdapter):
        def get_dashboard(self) -> Any:
            return ok_result(
                {
                    "layout": [
                        {
                            "type": "data_table",
                            "title": "Search",
                            "toolbar": {
                                "fields": [
                                    {
                                        "type": "text",
                                        "name": "q",
                                        "value": "find_me",
                                        "placeholder": "Search items...",
                                    },
                                ],
                            },
                            "columns": [{"key": "id", "label": "ID"}],
                            "rows": [{"id": {"label": "001"}}],
                        }
                    ]
                }
            )

    response = TestClient(create_beeui_app(adapter=SearchEnterAdapter())).get("/")

    assert response.status_code == 200
    html = response.text
    assert 'type="search"' in html
    assert 'name="q"' in html
    assert 'value="find_me"' in html
    assert "Search items..." in html
    assert 'onchange="this.form.submit()"' not in html


def test_data_table_toolbar_checkbox_dropdown_renders() -> None:
    class DropdownAdapter(FakeProductConsoleAdapter):
        def get_dashboard(self) -> Any:
            return ok_result(
                {
                    "layout": [
                        {
                            "type": "data_table",
                            "title": "Filters",
                            "toolbar": {
                                "fields": [
                                    {
                                        "type": "checkboxes",
                                        "label": "Status",
                                        "choices": [
                                            {
                                                "value": "ok",
                                                "label": "OK",
                                                "checked": True,
                                                "toggle_href": "/filter?status=ok",
                                            },
                                            {
                                                "value": "warn",
                                                "label": "Warning",
                                                "checked": False,
                                                "toggle_href": "/filter?status=warn",
                                            },
                                        ],
                                        "selected_count": 1,
                                    },
                                ],
                            },
                            "columns": [{"key": "id", "label": "ID"}],
                            "rows": [{"id": {"label": "001"}}],
                        }
                    ]
                }
            )

    response = TestClient(create_beeui_app(adapter=DropdownAdapter())).get("/")

    assert response.status_code == 200
    html = response.text
    assert "btn-outline-secondary dropdown-toggle" in html
    assert "btn-ghost-secondary dropdown-toggle" not in html
    assert "Status" in html
    assert "badge bg-primary ms-1" in html
    assert 'class="dropdown-item active"' in html
    assert "Warning" in html
    assert 'href="/filter?status=ok"' in html


def test_data_table_toolbar_search_has_icon_and_hint() -> None:
    class SearchIconAdapter(FakeProductConsoleAdapter):
        def get_dashboard(self) -> Any:
            return ok_result(
                {
                    "layout": [
                        {
                            "type": "data_table",
                            "title": "SearchIcon",
                            "toolbar": {
                                "fields": [
                                    {"type": "text", "name": "q", "value": "test"},
                                ],
                            },
                            "columns": [{"key": "id", "label": "ID"}],
                            "rows": [{"id": {"label": "001"}}],
                        }
                    ]
                }
            )

    response = TestClient(create_beeui_app(adapter=SearchIconAdapter())).get("/")

    assert response.status_code == 200
    html = response.text
    assert "input-group input-group-flat" in html
    assert "beeui-toolbar-search" in html
    assert "ctrl + K" not in html
    assert "M3 10a7" in html


def test_data_table_toolbar_no_apply_when_not_supplied() -> None:
    class NoApplyAdapter(FakeProductConsoleAdapter):
        def get_dashboard(self) -> Any:
            return ok_result(
                {
                    "layout": [
                        {
                            "type": "data_table",
                            "title": "No Apply",
                            "toolbar": {
                                "fields": [
                                    {"type": "text", "name": "q"},
                                ],
                            },
                            "columns": [{"key": "id", "label": "ID"}],
                            "rows": [{"id": {"label": "001"}}],
                        }
                    ]
                }
            )

    response = TestClient(create_beeui_app(adapter=NoApplyAdapter())).get("/")

    assert response.status_code == 200
    assert '<button type="submit"' not in response.text


def test_data_table_toolbar_apply_renders_when_supplied() -> None:
    class WithApplyAdapter(FakeProductConsoleAdapter):
        def get_dashboard(self) -> Any:
            return ok_result(
                {
                    "layout": [
                        {
                            "type": "data_table",
                            "title": "With Apply",
                            "toolbar": {
                                "fields": [
                                    {"type": "text", "name": "q"},
                                ],
                                "apply": {"label": "Apply Filters"},
                            },
                            "columns": [{"key": "id", "label": "ID"}],
                            "rows": [{"id": {"label": "001"}}],
                        }
                    ]
                }
            )

    response = TestClient(create_beeui_app(adapter=WithApplyAdapter())).get("/")

    assert response.status_code == 200
    assert '<button type="submit"' in response.text
    assert "Apply Filters" in response.text


def test_data_table_toolbar_reset_link_safe() -> None:
    class ResetSafeAdapter(FakeProductConsoleAdapter):
        def get_dashboard(self) -> Any:
            return ok_result(
                {
                    "layout": [
                        {
                            "type": "data_table",
                            "title": "Reset safe",
                            "toolbar": {
                                "reset": {"label": "Clear", "href": "/?clear=1"},
                            },
                            "columns": [{"key": "id", "label": "ID"}],
                            "rows": [{"id": {"label": "001"}}],
                        }
                    ]
                }
            )

    response = TestClient(create_beeui_app(adapter=ResetSafeAdapter())).get("/")

    assert response.status_code == 200
    assert 'href="/?clear=1"' in response.text
    assert "Clear" in response.text


def test_data_table_pagination_regression() -> None:
    class PaginationAdapter(FakeProductConsoleAdapter):
        def get_dashboard(self) -> Any:
            return ok_result(
                {
                    "layout": [
                        {
                            "type": "data_table",
                            "title": "Paginated",
                            "columns": [{"key": "id", "label": "ID"}],
                            "rows": [
                                {"id": {"label": "001"}},
                                {"id": {"label": "002"}},
                            ],
                            "pagination": {
                                "label": "Showing 1 to 2 of 2 entries",
                                "pages": [
                                    {
                                        "label": "1",
                                        "href": "/runs?page=1",
                                        "active": True,
                                    },
                                ],
                            },
                        }
                    ]
                }
            )

    response = TestClient(create_beeui_app(adapter=PaginationAdapter())).get("/")

    assert response.status_code == 200
    html = response.text
    assert "Showing 1 to 2 of 2 entries" in html
    assert 'class="pagination pagination-sm mb-0"' in html
    assert 'href="/runs?page=1"' in html
    assert 'class="page-item active"' in html
    assert 'class="card-footer' in html


def test_data_table_live_controls_render_without_shortcut_hint() -> None:
    class LiveTableAdapter(FakeProductConsoleAdapter):
        def get_dashboard(self) -> Any:
            return ok_result(
                {
                    "layout": [
                        {
                            "type": "data_table",
                            "id": "queue-table",
                            "title": "Queue",
                            "toolbar": {"fields": [{"type": "text", "name": "q"}]},
                            "columns": [{"key": "id", "label": "ID"}],
                            "rows": [{"id": {"label": "001"}}],
                            "pagination": {
                                "pages": [
                                    {"label": "1", "href": "/?page=1", "active": True},
                                    {"label": "2", "href": "/?page=2"},
                                ],
                                "page_size": {
                                    "current": "25",
                                    "options": [
                                        {
                                            "label": "25",
                                            "href": "/?size=25",
                                            "active": True,
                                        },
                                        {"label": "50", "href": "/?size=50"},
                                    ],
                                },
                            },
                        }
                    ]
                }
            )

    html = TestClient(create_beeui_app(adapter=LiveTableAdapter())).get("/").text

    assert 'data-beeui-table-id="queue-table"' in html
    assert '<form method="GET" action="/" autocomplete="off"' in html
    assert 'aria-label="q" data-beeui-table-search autocomplete="off"' in html
    assert "data-beeui-table-control" in html
    assert "data-beeui-page-size-select" in html
    assert 'href="/?size=25"' in html
    assert "ctrl + K" not in html


def test_data_table_non_live_get_controls_render_with_browser_fallback() -> None:
    class NonLiveTableAdapter(FakeProductConsoleAdapter):
        def get_dashboard(self) -> Any:
            return ok_result(
                {
                    "layout": [
                        {
                            "type": "data_table",
                            "title": "Queue",
                            "toolbar": {
                                "fields": [
                                    {
                                        "type": "select",
                                        "name": "state",
                                        "label": "State",
                                        "options": [
                                            {"label": "Open", "value": "open"},
                                        ],
                                    }
                                ]
                            },
                            "columns": [{"key": "id", "label": "ID"}],
                            "rows": [{"id": {"label": "001"}}],
                            "pagination": {
                                "page_size": {
                                    "options": [
                                        {"label": "25", "href": "/queue?size=25"},
                                    ]
                                }
                            },
                        }
                    ]
                }
            )

    html = TestClient(create_beeui_app(adapter=NonLiveTableAdapter())).get("/").text

    assert "data-beeui-table-id" not in html
    assert '<form method="GET" action="/"' in html
    assert 'name="state"' in html
    assert 'class="form-select form-select-sm w-auto" name="state"' in html
    assert "data-beeui-table-auto-submit" in html
    assert "data-beeui-page-size-select" in html
    assert 'href="/queue?size=25"' in html


def test_data_table_sortable_headers_regression() -> None:
    class SortAdapter(FakeProductConsoleAdapter):
        def get_dashboard(self) -> Any:
            return ok_result(
                {
                    "layout": [
                        {
                            "type": "data_table",
                            "title": "Sortable",
                            "columns": [
                                {
                                    "key": "id",
                                    "label": "ID",
                                    "sortable": True,
                                    "sort_href": "/runs?sort=id&dir=asc",
                                },
                                {"key": "name", "label": "Name", "sortable": False},
                            ],
                            "rows": [
                                {"id": {"label": "001"}, "name": {"label": "Alice"}},
                            ],
                        }
                    ]
                }
            )

    response = TestClient(create_beeui_app(adapter=SortAdapter())).get("/")

    assert response.status_code == 200
    html = response.text
    assert 'class="table-sort' in html
    assert 'href="/runs?sort=id&amp;dir=asc"' in html
    assert "Name" in html
    assert "\u2191" not in html
    assert "\u2193" not in html


def test_data_table_toolbar_multiple_checkbox_dropdowns() -> None:
    class MultiDropdownAdapter(FakeProductConsoleAdapter):
        def get_dashboard(self) -> Any:
            return ok_result(
                {
                    "layout": [
                        {
                            "type": "data_table",
                            "title": "Multi dropdown",
                            "toolbar": {
                                "fields": [
                                    {
                                        "type": "checkboxes",
                                        "label": "Status",
                                        "choices": [
                                            {
                                                "value": "ok",
                                                "label": "OK",
                                                "checked": True,
                                                "toggle_href": "/filter?ok",
                                            }
                                        ],
                                    },
                                    {
                                        "type": "checkboxes",
                                        "label": "Type",
                                        "choices": [
                                            {
                                                "value": "a",
                                                "label": "Type A",
                                                "toggle_href": "/filter?a",
                                            }
                                        ],
                                    },
                                ],
                            },
                            "columns": [{"key": "id", "label": "ID"}],
                            "rows": [{"id": {"label": "001"}}],
                        }
                    ]
                }
            )

    response = TestClient(create_beeui_app(adapter=MultiDropdownAdapter())).get("/")

    assert response.status_code == 200
    main = response.text.split("<main ", 1)[1].split("</main>", 1)[0]
    assert main.count("btn-outline-secondary dropdown-toggle") == 2
    assert "btn-ghost-secondary" not in main
    assert "Status" in response.text
    assert "Type" in response.text


def test_data_table_toolbar_empty_table() -> None:
    class EmptyToolbarAdapter(FakeProductConsoleAdapter):
        def get_dashboard(self) -> Any:
            return ok_result(
                {
                    "layout": [
                        {
                            "type": "data_table",
                            "title": "Empty",
                            "toolbar": {
                                "fields": [
                                    {"type": "text", "name": "q"},
                                ],
                            },
                            "columns": [{"key": "id", "label": "ID"}],
                            "rows": [],
                        }
                    ]
                }
            )

    response = TestClient(create_beeui_app(adapter=EmptyToolbarAdapter())).get("/")

    assert response.status_code == 200
    assert "Empty" in response.text
    assert "beeui-table-toolbar" in response.text
    assert "table card-table" in response.text


def test_data_table_toolbar_degraded_table() -> None:
    class DegradedToolbarAdapter(FakeProductConsoleAdapter):
        def get_dashboard(self) -> Any:
            return ok_result(
                {
                    "layout": [
                        {
                            "type": "data_table",
                            "title": "Degraded",
                            "toolbar": {
                                "fields": [],
                            },
                            "columns": None,
                            "rows": None,
                        }
                    ]
                }
            )

    response = TestClient(create_beeui_app(adapter=DegradedToolbarAdapter())).get("/")

    assert response.status_code == 200
    assert "beeui-canonical-table" in response.text
    assert "Degraded" in response.text
    assert "alert alert-warning" in response.text


def test_data_table_toolbar_degraded_preserves_toolbar() -> None:
    class DegradedToolbarPreserveAdapter(FakeProductConsoleAdapter):
        def get_dashboard(self) -> Any:
            return ok_result(
                {
                    "layout": [
                        {
                            "type": "data_table",
                            "title": "DegradedToolbar",
                            "toolbar": {
                                "fields": [
                                    {"type": "text", "name": "q", "value": "preserved"},
                                ],
                                "reset": {"label": "Reset", "href": "/?reset=1"},
                            },
                            "columns": None,
                            "rows": None,
                        }
                    ]
                }
            )

    response = TestClient(
        create_beeui_app(adapter=DegradedToolbarPreserveAdapter())
    ).get("/")

    assert response.status_code == 200
    assert "beeui-canonical-table" in response.text
    assert "DegradedToolbar" in response.text
    assert "beeui-table-toolbar" in response.text
    assert 'name="q"' in response.text
    assert 'value="preserved"' in response.text
    assert 'href="/?reset=1"' in response.text
    assert "alert alert-warning" in response.text
    assert "card-header" in response.text


def test_data_table_toolbar_responsive_date_range_wraps() -> None:
    class ResponsiveDateAdapter(FakeProductConsoleAdapter):
        def get_dashboard(self) -> Any:
            return ok_result(
                {
                    "layout": [
                        {
                            "type": "data_table",
                            "title": "Responsive",
                            "toolbar": {
                                "fields": [
                                    {
                                        "type": "date_range",
                                        "from_value": "2026-07-01",
                                        "to_value": "2026-07-31",
                                    },
                                    {"type": "text", "name": "q"},
                                ],
                            },
                            "columns": [{"key": "id", "label": "ID"}],
                            "rows": [{"id": {"label": "001"}}],
                        }
                    ]
                }
            )

    response = TestClient(create_beeui_app(adapter=ResponsiveDateAdapter())).get("/")

    assert response.status_code == 200
    assert "beeui-table-toolbar-date-group" in response.text
    assert "beeui-dr-trigger" in response.text
    assert "beeui-dr-input" in response.text


def test_data_table_toolbar_does_not_introduce_product_strings() -> None:
    class NeutralAdapter(FakeProductConsoleAdapter):
        def get_dashboard(self) -> Any:
            return ok_result(
                {
                    "layout": [
                        {
                            "type": "data_table",
                            "title": "Neutral",
                            "toolbar": {
                                "fields": [
                                    {
                                        "type": "date_range",
                                        "from_value": "2026-07-01",
                                        "to_value": "2026-07-31",
                                    },
                                    {"type": "text", "name": "q"},
                                    {
                                        "type": "checkboxes",
                                        "label": "Filter",
                                        "choices": [],
                                    },
                                ],
                            },
                            "columns": [{"key": "id", "label": "ID"}],
                            "rows": [{"id": {"label": "001"}}],
                        }
                    ]
                }
            )

    response = TestClient(create_beeui_app(adapter=NeutralAdapter())).get("/")

    assert response.status_code == 200
    html = response.text
    import re

    assert not re.search(r"\bROP\b", html, re.IGNORECASE)
    assert "binance" not in html.lower()
    assert "mrkt" not in html.lower()


def test_data_table_bounded_actions_render_only_valid_metadata() -> None:
    class BoundedActionAdapter(FakeProductConsoleAdapter):
        def get_dashboard(self) -> Any:
            return ok_result(
                {
                    "layout": [
                        {
                            "type": "data_table",
                            "title": "Actions",
                            "toolbar": {
                                "actions": [
                                    {
                                        "action_id": "add_email",
                                        "label": "Add <email>",
                                        "description": "The sender will be <blocked>.",
                                        "confirmation": "Confirm <email> blocking.",
                                        "fields": [
                                            {
                                                "name": "email",
                                                "type": "email",
                                                "label": "Email",
                                            }
                                        ],
                                    },
                                    {"action_id": "bad!", "label": "Invalid action"},
                                ]
                            },
                            "columns": [
                                {
                                    "key": "actions",
                                    "label": "",
                                    "cell": "actions",
                                    "actions_align": "start",
                                }
                            ],
                            "rows": [
                                {
                                    "actions": [
                                        {
                                            "action_id": "remove_email",
                                            "label": "Remove",
                                            "icon": "trash",
                                            "args": {"email": "safe@example.test"},
                                        }
                                    ]
                                }
                            ],
                        }
                    ]
                }
            )

    response = TestClient(create_beeui_app(adapter=BoundedActionAdapter())).get("/")

    assert response.status_code == 200
    assert response.text.count("data-beeui-bounded-action") == 2
    assert "Invalid action" not in response.text
    assert "The sender will be <blocked>." not in response.text
    assert "Confirm \\u003cemail\\u003e blocking." in response.text
    assert "Add &lt;email&gt;" in response.text
    assert "beeui-table-actions-cell" in response.text
    assert "justify-content-start" in response.text
    assert '"type": "email"' in response.text
    assert 'stroke="currentColor"' in response.text
    assert 'fill="none"' in response.text
    assert 'stroke-linecap="round"' in response.text


def test_bounded_action_browser_flow_requires_preview_and_confirmation() -> None:
    source = (
        Path(__file__).resolve().parents[1] / "src/beeui_module/web/static/js/beeui.js"
    ).read_text(encoding="utf-8")

    assert (
        'requestBoundedAction("preview", { action_id: action.action_id, payload: payload })'
        in source
    )
    assert (
        'return requestBoundedAction("execute", { action_id: action.action_id, payload: payload });'
        not in source
    )
    assert "confirmationInput.checked" in source
    assert "previewPayload !== JSON.stringify(payload)" in source
    assert 'execute.addEventListener("click"' in source
    assert "message.textContent = labels.previewed;" in source
    assert "JSON.stringify(value)" not in source


def test_direct_table_actions_use_strict_refresh_and_controlled_icons() -> None:
    source = (
        Path(__file__).resolve().parents[1] / "src/beeui_module/web/static/js/beeui.js"
    ).read_text(encoding="utf-8")

    assert "replaceLiveTable(table, new URL(window.location.href), true" in source
    assert "if (strict) {" in source
    assert 'window.history.replaceState(null, "", url.href);' in source
    assert "window.location.replace(url.href);" in source
    assert "refreshDirectActionTable(button);" in source
    assert "showTableActionError(button, boundedActionMessage(error" in source
    assert 'iconButton(labels.save, "device-floppy")' in source
    assert 'iconButton(labels.cancel, "x")' in source
    assert "button.textContent = symbol" not in source
    assert 'svg.setAttribute("stroke", "currentColor")' in source
    assert 'svg.setAttribute("fill", "none")' in source
    assert 'cancelButton.className = "btn"' in source
    assert 'preview.className = "btn btn-primary"' in source
    assert 'label.classList.add("required")' in source
    assert "label.htmlFor = inputId" in source


def test_runs_layout_wrapper_preserves_list_api_contract() -> None:
    class LayoutRunsAdapter(FakeProductConsoleAdapter):
        def list_runs(self) -> Any:
            return ok_result(
                {
                    "layout": [
                        {
                            "type": "metric_card",
                            "title": "Runs",
                            "value": 1,
                        }
                    ],
                    "runs": [{"id": "run_safe_001", "status": "completed"}],
                },
                meta={"count": 1},
            )

    client = TestClient(create_beeui_app(adapter=LayoutRunsAdapter()))

    html = client.get("/runs")
    api = client.get("/api/runs")

    assert html.status_code == 200
    assert "row row-deck row-cards" in html.text
    assert api.status_code == 200
    assert api.json()["data"] == [{"id": "run_safe_001", "status": "completed"}]
    assert api.json()["meta"]["count"] == 1


def test_operator_hero_block_renders_through_layout() -> None:
    class NewBlocksAdapter(FakeProductConsoleAdapter):
        def get_dashboard(self) -> Any:
            return ok_result(
                {
                    "layout": [
                        {
                            "type": "operator_hero",
                            "title": "System Snapshot",
                            "subtitle": "Runtime: stopped",
                            "status": "ok",
                            "width": 12,
                            "illustration": {
                                "asset": "tabler_email_dark",
                                "alt": "",
                            },
                            "items": [
                                {
                                    "label": "Latest run",
                                    "value": "run_001",
                                    "href": "/runs/run_001",
                                    "metric": True,
                                    "trend": {"percentage": 12, "direction": "up"},
                                    "progress": 50,
                                    "progress_tone": "bg-success",
                                },
                                {
                                    "label": "Runtime",
                                    "value": "stopped",
                                    "metric": True,
                                    "trend": {"percentage": 0, "direction": "neutral"},
                                    "progress": 50,
                                    "progress_tone": "bg-danger",
                                },
                            ],
                            "primary_links": [
                                {
                                    "label": "Open latest run",
                                    "href": "/runs/run_001",
                                }
                            ],
                        },
                        {
                            "type": "venue_card",
                            "title": "MRKT",
                            "subtitle": "Live monitoring",
                            "status": "degraded",
                            "width": 6,
                            "items": [
                                {"label": "Health", "value": "ok", "status": "ok"},
                            ],
                            "alerts": [
                                {
                                    "severity": "warning",
                                    "message": "Profit unavailable",
                                }
                            ],
                            "links": [
                                {"label": "Open venue", "href": "/venues/mrkt"},
                            ],
                        },
                        {
                            "type": "kpi_grid",
                            "title": "KPI",
                            "width": 12,
                            "items": [
                                {
                                    "label": "Health",
                                    "value": "ok",
                                    "status": "ok",
                                }
                            ],
                        },
                        {
                            "type": "state_grid",
                            "title": "Current State",
                            "width": 12,
                            "items": [
                                {"label": "Health", "value": "ok", "status": "ok"},
                                {"label": "Tick", "value": "5 / 5"},
                            ],
                        },
                        {
                            "type": "quick_links",
                            "title": "Quick Links",
                            "width": 12,
                            "items": [
                                {
                                    "label": "Latest Run Detail",
                                    "href": "/runs/run_001",
                                },
                                {"label": "All Runs", "href": "/runs"},
                            ],
                        },
                        {
                            "type": "run_table",
                            "title": "Recent Runs",
                            "width": 12,
                            "columns": [
                                "Run",
                                "Mode",
                                "Venue",
                                "Symbol",
                                "TF",
                                "Started UTC",
                                "Health",
                                "Event Time UTC",
                                "Event",
                                "Severity",
                                "Events",
                                "Artifact",
                            ],
                            "rows": [
                                {
                                    "run_id": "run_001",
                                    "run_href": "/runs/run_001",
                                    "mode": "live",
                                    "venue": "mrkt",
                                    "symbol": "TONNFT",
                                    "timeframe": "1m",
                                    "started_utc": "2026-06-05 04:34:54",
                                    "health": "ok",
                                    "event_time_utc": "2026-06-05 04:35:36",
                                    "event": "venues/mrkt/lifecycle",
                                    "severity": "info",
                                    "events": "9",
                                    "artifact": "lifecycle.jsonl",
                                    "artifact_href": "/runs/run_001/artifacts/lifecycle_jsonl",
                                }
                            ],
                            "filters": True,
                        },
                    ]
                }
            )

    client = TestClient(create_beeui_app(adapter=NewBlocksAdapter()))
    response = client.get("/")

    assert response.status_code == 200
    for marker in (
        "System Snapshot",
        "Runtime: stopped",
        "Open latest run",
        "MRKT",
        "Live monitoring",
        "degraded",
        "Profit unavailable",
        "Open venue",
        "KPI",
        "Health",
        "Current State",
        "Quick Links",
        "Latest Run Detail",
        "All Runs",
        "Recent Runs",
        "run_001",
        "lifecycle.jsonl",
    ):
        assert marker in response.text

    assert (
        'class="d-flex align-items-baseline justify-content-between gap-2 w-100"'
        in response.text
    )
    assert 'class="h3 mb-0"' in response.text
    assert "text-success ms-auto d-inline-flex align-items-center lh-1" in response.text
    assert "text-danger ms-auto d-inline-flex align-items-center lh-1" in response.text
    assert "beeui-progress-tone-success" in response.text
    assert "beeui-progress-tone-danger" in response.text
    assert 'src="/static/vendor/tabler/illustrations/dark/email.png"' in response.text
    assert 'alt=""' in response.text
    asset = client.get("/static/vendor/tabler/illustrations/dark/email.png")
    assert asset.status_code == 200
    assert asset.headers["content-type"] == "image/png"

    for forbidden in (
        "http://",
        "https://",
        "None",
        "&lt;None&gt;",
        "undefined",
    ):
        assert forbidden not in response.text


def test_operator_hero_groups_period_links_into_dropdown() -> None:
    class PeriodHeroAdapter(FakeProductConsoleAdapter):
        def get_dashboard(self) -> Any:
            return ok_result(
                {
                    "layout": [
                        {
                            "type": "operator_hero",
                            "title": "ROP Control Center",
                            "width": 12,
                            "items": [],
                            "primary_links": [
                                {
                                    "label": "Today",
                                    "href": "/rop?tab=overview&period=today",
                                    "period": "today",
                                    "active": False,
                                },
                                {
                                    "label": "Last 7 days",
                                    "href": "/rop?tab=overview&period=7d",
                                    "period": "7d",
                                    "active": True,
                                },
                                {
                                    "label": "Last 30 days",
                                    "href": "/rop?tab=overview&period=30d",
                                    "period": "30d",
                                    "active": False,
                                },
                                {
                                    "label": "Open Queue",
                                    "href": "/rop?tab=queue&period=7d",
                                },
                                {
                                    "label": "Open Bitrix",
                                    "href": "/rop?tab=bitrix&period=7d",
                                },
                            ],
                        }
                    ]
                }
            )

    response = TestClient(create_beeui_app(adapter=PeriodHeroAdapter())).get("/")

    assert response.status_code == 200
    assert 'class="dropdown ms-auto"' in response.text
    assert "dropdown-menu dropdown-menu-end" in response.text
    assert 'dropdown-item active"' in response.text
    assert "Today" in response.text
    assert "Last 7 days" in response.text
    assert "Last 30 days" in response.text
    assert (
        "btn btn-link btn-sm dropdown-toggle p-0 text-decoration-none" in response.text
    )
    assert 'btn btn-outline-primary btn-sm me-1">Today<' not in response.text


def test_new_blocks_escape_unsafe_adapter_values() -> None:
    class UnsafeNewBlocksAdapter(FakeProductConsoleAdapter):
        def get_dashboard(self) -> Any:
            return ok_result(
                {
                    "layout": [
                        {
                            "type": "operator_hero",
                            "title": "<script>bad</script>",
                            "width": 12,
                            "items": [
                                {
                                    "label": "<b>label</b>",
                                    "value": "<i>value</i>",
                                }
                            ],
                            "primary_links": [
                                {
                                    "label": "<script>link</script>",
                                    "href": "/runs/safe",
                                }
                            ],
                        },
                        {
                            "type": "venue_card",
                            "title": "Venue",
                            "width": 6,
                            "items": [
                                {
                                    "label": "Health",
                                    "value": "<script>alert(1)</script>",
                                }
                            ],
                            "alerts": [
                                {
                                    "severity": "error",
                                    "message": "<img src=x onerror=alert(1)>",
                                }
                            ],
                        },
                        {
                            "type": "kpi_grid",
                            "title": "KPI",
                            "width": 12,
                            "items": [
                                {
                                    "label": "<script>kpi</script>",
                                    "value": "42",
                                }
                            ],
                        },
                        {
                            "type": "quick_links",
                            "title": "Links",
                            "width": 12,
                            "items": [
                                {
                                    "label": "<script>link</script>",
                                    "href": "/runs/safe",
                                }
                            ],
                        },
                        {
                            "type": "run_table",
                            "title": "Runs",
                            "width": 12,
                            "columns": [
                                "Run",
                                "Mode",
                                "Venue",
                                "Symbol",
                                "TF",
                                "Started UTC",
                                "Health",
                                "Event Time UTC",
                                "Event",
                                "Severity",
                                "Events",
                                "Artifact",
                            ],
                            "rows": [
                                {
                                    "run_id": "<script>id</script>",
                                    "run_href": "/runs/safe",
                                    "mode": "<script>mode</script>",
                                    "venue": "",
                                    "symbol": "",
                                    "timeframe": "",
                                    "started_utc": "",
                                    "health": "",
                                    "event_time_utc": "",
                                    "event": "",
                                    "severity": "",
                                    "events": "",
                                    "artifact": "<script>artifact</script>",
                                    "artifact_href": "/runs/artifact",
                                }
                            ],
                        },
                    ]
                }
            )

    response = TestClient(create_beeui_app(adapter=UnsafeNewBlocksAdapter())).get("/")

    assert response.status_code == 200
    assert "<script>bad</script>" not in response.text
    assert "<b>label</b>" not in response.text
    assert "<i>value</i>" not in response.text
    assert "<script>link</script>" not in response.text
    assert "<script>alert(1)</script>" not in response.text
    assert "<img src=x onerror=alert(1)>" not in response.text
    assert "<script>kpi</script>" not in response.text
    assert "<script>id</script>" not in response.text
    assert "<script>mode</script>" not in response.text
    assert "<script>artifact</script>" not in response.text
    assert "&lt;script&gt;" in response.text
    assert "&lt;b&gt;label&lt;/b&gt;" in response.text
    assert "&lt;i&gt;value&lt;/i&gt;" in response.text


def test_new_blocks_have_no_external_links() -> None:
    class ExternalLinkAdapter(FakeProductConsoleAdapter):
        def get_dashboard(self) -> Any:
            return ok_result(
                {
                    "layout": [
                        {
                            "type": "operator_hero",
                            "title": "Test",
                            "width": 12,
                            "items": [
                                {
                                    "label": "Bad",
                                    "value": "ext",
                                    "href": "http://evil.com",
                                },
                                {"label": "Good", "value": "int", "href": "/runs/1"},
                            ],
                            "primary_links": [
                                {
                                    "label": "Bad link",
                                    "href": "https://evil.com",
                                },
                                {"label": "Good link", "href": "/runs/2"},
                            ],
                        },
                        {
                            "type": "venue_card",
                            "title": "Venue",
                            "width": 6,
                            "links": [
                                {
                                    "label": "Bad",
                                    "href": "//evil.com",
                                },
                                {"label": "Good", "href": "/venues/mrkt"},
                            ],
                        },
                        {
                            "type": "quick_links",
                            "title": "Links",
                            "width": 12,
                            "items": [
                                {"label": "Safe", "href": "/runs/1"},
                                {"label": "Evil", "href": "http://evil.com"},
                            ],
                        },
                    ]
                }
            )

    response = TestClient(create_beeui_app(adapter=ExternalLinkAdapter())).get("/")

    assert response.status_code == 200
    assert 'href="http://evil.com"' not in response.text
    assert 'href="https://evil.com"' not in response.text
    assert 'href="//evil.com"' not in response.text
    assert "/runs/1" in response.text
    assert "/runs/2" in response.text
    assert "/venues/mrkt" in response.text


def test_new_block_templates_no_external_refs() -> None:
    template_root = Path("src/beeui_module/web/templates/components/layout")
    for name in (
        "operator_hero.html",
        "venue_card.html",
        "kpi_grid.html",
        "state_grid.html",
        "quick_links.html",
        "run_table.html",
        "group.html",
    ):
        content = (template_root / name).read_text(encoding="utf-8").lower()
        assert "cdn.jsdelivr" not in content, f"{name} contains cdn.jsdelivr"
        assert "posthog" not in content, f"{name} contains posthog"
        assert "scripts.tabler.io" not in content, f"{name} contains scripts.tabler.io"
        assert "preview.tabler.io" not in content, f"{name} contains preview.tabler.io"
        assert "docs.tabler.io" not in content, f"{name} contains docs.tabler.io"
        assert "http://" not in content, f"{name} contains http://"
        assert "https://" not in content, f"{name} contains https://"
        assert "|safe" not in content, f"{name} contains |safe"


def test_accordion_renders_chevron_toggle_svg() -> None:
    app = create_beeui_app(adapter=FakeProductConsoleAdapter())
    client = TestClient(app)

    response = client.get("/")

    assert response.status_code == 200
    assert 'class="accordion-button-toggle"' in response.text
    assert 'aria-hidden="true"' in response.text
    assert '<path d="M6 9l6 6l6 -6" />' in response.text
    assert 'data-bs-toggle="collapse"' in response.text
    assert 'aria-expanded="false"' in response.text


def test_accordion_uses_tabler_div_header_markup() -> None:
    app = create_beeui_app(adapter=FakeProductConsoleAdapter())
    client = TestClient(app)

    response = client.get("/")

    assert response.status_code == 200
    assert '<div class="accordion-header"' in response.text
    assert '<h2 class="accordion-header"' not in response.text


def test_accordion_variant_tabs_renders_tabs_class(tmp_path: Path) -> None:
    from beeui_module.pages.config import load_beeui_config

    schema_path = tmp_path / "schema.yml"
    schema_path.write_text(
        Path("config/schema.yml")
        .read_text(encoding="utf-8")
        .replace(
            "data_sources:\n  demo_dashboard:\n    type: demo\n\n",
            "components:\n  accordion:\n    variant: tabs\n\ndata_sources:\n  demo_dashboard:\n    type: demo\n\n",
            1,
        ),
        encoding="utf-8",
    )
    settings = load_settings(settings_path())
    ui_config = load_beeui_config(schema_path)
    app = create_beeui_app(
        settings=settings, ui_config=ui_config, adapter=FakeProductConsoleAdapter()
    )
    client = TestClient(app)

    response = client.get("/")

    assert response.status_code == 200
    assert 'class="accordion accordion-tabs"' in response.text


def test_accordion_variant_inverted_plus_renders_plus_svg(tmp_path: Path) -> None:
    from beeui_module.pages.config import load_beeui_config

    schema_path = tmp_path / "schema.yml"
    schema_path.write_text(
        Path("config/schema.yml")
        .read_text(encoding="utf-8")
        .replace(
            "data_sources:\n  demo_dashboard:\n    type: demo\n\n",
            "components:\n  accordion:\n    variant: inverted_plus\n\ndata_sources:\n  demo_dashboard:\n    type: demo\n\n",
            1,
        ),
        encoding="utf-8",
    )
    settings = load_settings(settings_path())
    ui_config = load_beeui_config(schema_path)
    app = create_beeui_app(
        settings=settings, ui_config=ui_config, adapter=FakeProductConsoleAdapter()
    )
    client = TestClient(app)

    response = client.get("/")

    assert response.status_code == 200
    assert "accordion-plus" in response.text
    assert "accordion-button-toggle-plus" in response.text
    assert '<path d="M12 5l0 14" />' in response.text
    assert '<path d="M5 12l14 0" />' in response.text


def test_accordion_variant_icons_renders_icon_and_chevron(tmp_path: Path) -> None:
    from beeui_module.pages.config import load_beeui_config

    schema_path = tmp_path / "schema.yml"
    schema_path.write_text(
        Path("config/schema.yml")
        .read_text(encoding="utf-8")
        .replace(
            "data_sources:\n  demo_dashboard:\n    type: demo\n\n",
            "components:\n  accordion:\n    variant: icons\n\ndata_sources:\n  demo_dashboard:\n    type: demo\n\n",
            1,
        ),
        encoding="utf-8",
    )
    settings = load_settings(settings_path())
    ui_config = load_beeui_config(schema_path)
    app = create_beeui_app(
        settings=settings, ui_config=ui_config, adapter=FakeProductConsoleAdapter()
    )
    client = TestClient(app)

    response = client.get("/")

    assert response.status_code == 200
    assert 'class="accordion-button-icon"' in response.text
    assert 'class="accordion-button-toggle"' in response.text


def test_no_external_refs_in_affected_templates() -> None:
    template_root = Path("src/beeui_module/web/templates")
    affected = [
        "page.html",
        "product_dashboard.html",
        "components/primitives/catalog_primitives.html",
    ]
    for name in affected:
        content = (template_root / name).read_text(encoding="utf-8").lower()
        assert "cdn.jsdelivr" not in content, f"{name} contains cdn.jsdelivr"
        assert "posthog" not in content, f"{name} contains posthog"
        assert "scripts.tabler.io" not in content, f"{name} contains scripts.tabler.io"
        assert "preview.tabler.io" not in content, f"{name} contains preview.tabler.io"
        assert "docs.tabler.io" not in content, f"{name} contains docs.tabler.io"
        http_refs = re.findall(r"http://[^\s\"'>]+", content)
        svg_ns_only = all(ref == "http://www.w3.org/2000/svg" for ref in http_refs)
        if not svg_ns_only:
            assert False, f"{name} contains non-SVG http:// references: {http_refs}"
        assert "|safe" not in content, f"{name} contains |safe"


def test_layout_group_renders_through_adapter() -> None:
    class GroupLayoutAdapter(FakeProductConsoleAdapter):
        def get_dashboard(self) -> Any:
            return ok_result(
                {
                    "layout": [
                        {
                            "type": "group",
                            "width": 6,
                            "direction": "vertical",
                            "children": [
                                {
                                    "type": "metric_card",
                                    "title": "Storage",
                                    "value": "42",
                                    "width": 12,
                                },
                                {
                                    "type": "metric_card",
                                    "title": "Activity Feed",
                                    "value": "active",
                                    "width": 12,
                                },
                            ],
                        },
                        {
                            "type": "metric_card",
                            "title": "Development Activity",
                            "value": "high",
                            "width": 6,
                        },
                    ],
                    "latest_run": {"id": "run_001", "status": "ok"},
                }
            )

    response = TestClient(create_beeui_app(adapter=GroupLayoutAdapter())).get("/")

    assert response.status_code == 200
    assert "Storage" in response.text
    assert "Activity Feed" in response.text
    assert "Development Activity" in response.text
    assert "row row-cards" in response.text
    assert "http://" not in response.text
    assert "https://" not in response.text


def test_no_product_imports_in_affected_source() -> None:
    source_root = Path("src/beeui_module")
    affected = [
        "pages/router.py",
        "pages/product_console.py",
        "blocks/layout_renderer.py",
    ]
    for name in affected:
        content = (source_root / name).read_text(encoding="utf-8")
        for product_module in ("beecap_module", "beeagent_module"):
            assert product_module not in content, f"{name} contains {product_module}"


def test_adapter_dashboard_navigation_follows_locale() -> None:
    from beeui_module.pages.config import load_beeui_config
    from beeui_module.pages.models import LocaleConfig

    adapter = FakeProductConsoleAdapter()
    settings = load_settings(settings_path())
    settings["product"]["title"] = "Fake"
    ui_config = load_beeui_config(settings_path().parent / "schema.yml")

    from dataclasses import replace

    ui_config = replace(
        ui_config,
        locale=LocaleConfig(default="en", available=("en", "ru")),
        navigation=[
            replace(n, title={"en": "Dashboard", "ru": "Дашборд"})
            for n in ui_config.navigation
        ],
    )

    app = create_beeui_app(settings=settings, ui_config=ui_config, adapter=adapter)
    client = TestClient(app)

    ru = client.get("/?lang=ru")
    assert ru.status_code == 200
    assert "Дашборд" in ru.text
    assert "lang=ru" in ru.text

    # Language persists in cookie — subsequent request without ?lang= still shows RU
    ru2 = client.get("/")
    assert ru2.status_code == 200
    assert "Дашборд" in ru2.text

    # Explicit switch back to English
    en = client.get("/?lang=en")
    assert en.status_code == 200
    assert "Dashboard" in en.text
    assert "/runs?lang=" not in en.text
    assert "/?lang=ru" in en.text


def test_product_console_page_metadata_localizes_dashboard_and_runs() -> None:
    from beeui_module.pages.config import load_beeui_config
    from beeui_module.pages.models import LocaleConfig

    adapter = FakeProductConsoleAdapter()
    settings = load_settings(settings_path())
    settings["product"]["title"] = "Fake"
    ui_config = load_beeui_config(settings_path().parent / "schema.yml")

    from dataclasses import replace

    localized_pages = []
    for page in ui_config.pages:
        if page.path == "/":
            localized_pages.append(
                replace(
                    page,
                    title={"en": "Dashboard", "ru": "Дашборд BeeAgent"},
                    subtitle={
                        "en": "Adapter-backed product overview",
                        "ru": "Read-only дашборд оператора",
                    },
                )
            )
        elif page.path == "/runs":
            localized_pages.append(
                replace(
                    page,
                    title={"en": "Runs", "ru": "Запуски"},
                    subtitle={
                        "en": "Adapter-backed run list",
                        "ru": "История запусков",
                    },
                )
            )
        else:
            localized_pages.append(page)

    ui_config = replace(
        ui_config,
        locale=LocaleConfig(default="en", available=("en", "ru")),
        navigation=[
            replace(n, title={"en": "Dashboard", "ru": "Дашборд"})
            for n in ui_config.navigation
        ],
        pages=localized_pages,
    )

    client = TestClient(
        create_beeui_app(settings=settings, ui_config=ui_config, adapter=adapter)
    )

    dashboard = client.get("/?lang=ru")
    runs = client.get("/runs?lang=ru")

    assert dashboard.status_code == 200
    assert "Дашборд BeeAgent" in dashboard.text
    assert "Read-only дашборд оператора" in dashboard.text
    assert "Последний запуск" in dashboard.text
    assert "Сводка" in dashboard.text
    assert "Технические детали" in dashboard.text
    assert "Открыть запуск" in dashboard.text
    assert '<strong class="beeui-lang-active">RU</strong>' in dashboard.text

    assert runs.status_code == 200
    assert "Запуски" in runs.text
    assert "История запусков" in runs.text
    assert "Список запусков" in runs.text
    assert "ID запуска" in runs.text
    assert "Статус" in runs.text
    assert "Начат" in runs.text
    assert "Завершён" in runs.text
    assert '<strong class="beeui-lang-active">RU</strong>' in runs.text


def test_mounted_filter_and_beeagent_sort_layout_render_end_to_end() -> None:
    class LayoutAdapter(FakeProductConsoleAdapter):
        def get_dashboard(self) -> Any:
            return ok_result(
                {
                    "layout": [
                        {
                            "type": "filter_form",
                            "title": "Filters",
                            "actions": {
                                "apply": {"href": "/runs", "label": "Apply"},
                                "reset": {"href": "/runs?reset=1", "label": "Reset"},
                            },
                            "column_toggles": [
                                {
                                    "key": "status",
                                    "label": "Status",
                                    "visible": True,
                                    "toggle_href": "/runs?column=status",
                                }
                            ],
                            "columns_toggle_href": "/runs?columns=1",
                            "columns_open": True,
                            "fields": [
                                {
                                    "type": "checkboxes",
                                    "name": "state",
                                    "choices": [
                                        {
                                            "value": "open",
                                            "label": "Open",
                                            "toggle_href": "/runs?state=open",
                                        },
                                        {
                                            "value": "bad",
                                            "label": "Bad",
                                            "toggle_href": "https://invalid.example",
                                        },
                                    ],
                                }
                            ],
                        },
                        {
                            "type": "data_table",
                            "title": "BeeAgent runs",
                            "columns": [
                                {
                                    "key": "run",
                                    "label": "Run",
                                    "sortable": True,
                                    "sort_href": "/runs?sort=run",
                                    "sort_active": True,
                                    "sort_direction": "desc",
                                }
                            ],
                            "rows": [{"run": "run-1"}],
                        },
                    ]
                }
            )

    parent = FastAPI()
    mount_beeui(parent, path="/ui", adapter=LayoutAdapter())
    response = TestClient(parent).get("/ui/")

    assert response.status_code == 200
    assert 'action="/ui/runs"' in response.text
    assert 'href="/ui/runs?reset=1"' in response.text
    assert 'href="/ui/runs?column=status"' in response.text
    assert 'href="/ui/runs?state=open"' in response.text
    assert "/ui/ui/" not in response.text
    assert "invalid.example" not in response.text
    assert 'aria-sort="descending"' in response.text
    assert 'class="table-sort desc"' in response.text


def test_mounted_date_range_uses_local_litepicker_with_prefix_and_locale() -> None:
    class DateRangeAdapter(FakeProductConsoleAdapter):
        def get_dashboard(self) -> Any:
            return ok_result(
                {
                    "layout": [
                        {
                            "type": "filter_form",
                            "title": "<Filters>",
                            "fields": [
                                {
                                    "type": "date_range",
                                    "name": "date",
                                    "label": "<Date range>",
                                    "from_value": "2026-07-01",
                                    "to_value": "2026-07-31",
                                    "from_label": "<From>",
                                    "to_label": "<To>",
                                }
                            ],
                            "actions": {
                                "apply": {"label": "Применить", "href": "/ui/?apply=1"},
                                "reset": {"href": "/?reset=1", "label": "Reset"},
                            },
                        }
                    ]
                }
            )

    parent = FastAPI()
    mount_beeui(parent, path="/ui", adapter=DateRangeAdapter())

    response = TestClient(parent).get("/ui/?lang=ru")

    assert response.status_code == 200
    assert 'type="date"' not in response.text
    assert response.text.count('class="form-control beeui-datepicker"') == 2
    assert response.text.count('class="input-icon"') == 2
    assert response.text.count('class="input-icon-addon"') == 2
    assert 'name="date_from"' in response.text
    assert 'name="date_to"' in response.text
    assert 'method="GET"' in response.text
    assert (
        '<button type="submit" class="btn btn-sm btn-primary">Применить</button>'
        in response.text
    )
    assert 'href="/ui/?reset=1"' in response.text
    assert 'value="2026-07-01"' in response.text
    assert 'value="2026-07-31"' in response.text
    assert "&lt;Filters&gt;" in response.text
    assert "&lt;Date range&gt;" in response.text
    assert "&lt;From&gt;" in response.text
    assert "&lt;To&gt;" in response.text
    assert response.text.count("/ui/static/vendor/litepicker/litepicker.min.css") == 1
    assert response.text.count("/ui/static/vendor/litepicker/litepicker.min.js") == 1
    assert response.text.index(
        "/ui/static/vendor/litepicker/litepicker.min.css"
    ) < response.text.index("/ui/static/css/beeui.css")
    assert response.text.index(
        "window.disableLitepickerStyles = true;"
    ) < response.text.index("/ui/static/vendor/litepicker/litepicker.min.js")
    javascript = Path("src/beeui_module/web/static/js/beeui.js").read_text(
        encoding="utf-8"
    )
    assert "singleMode: false" in javascript
    assert "numberOfMonths: dateColumns()" in javascript
    assert "numberOfColumns: dateColumns()" in javascript
    assert "function dateLocale()" in javascript
    assert "beeui-dr-trigger" in javascript
    assert "beeui-dr-presets" in javascript
    assert "suppressSubmit" in javascript
    assert 'window.addEventListener("resize", resizeHandler)' in javascript
    assert "window.Litepicker.Litepicker || window.Litepicker.default" in javascript
    assert 'return document.documentElement.lang === "ru" ? "ru-RU"' in javascript
    assert "parentEl:" not in javascript


def test_product_console_navigation_uses_visibility_resolver() -> None:
    def resolver(request, path):
        return path != "/runs"

    app = create_beeui_app(
        adapter=FakeProductConsoleAdapter(),
        navigation_visibility_resolver=resolver,
    )
    client = TestClient(app)

    response = client.get("/")
    assert response.status_code == 200
    assert 'href="/runs"' not in response.text
    assert 'href="/"' in response.text


def test_managed_terminal_validates_links_context_and_actions():
    from beeui_module.blocks.layout_renderer import render_layout, resolve_layout_links

    block = {
        "type": "managed_terminal",
        "context": {"case_id": "case-1", "revision": "1", "nonce": "token"},
        "actions": {
            "create": "terminal_create",
            "execute": "terminal_execute",
            "close": "terminal_close",
        },
        "tabs": [
            {
                "id": "tab-1",
                "label": "Shell 1",
                "href": "/research?tab=1",
                "closed": False,
            }
        ],
        "selected": "tab-1",
        "history": [
            {
                "id": "exec-1",
                "command": "pwd",
                "status": "completed",
                "exit_code": 0,
                "stdout": "/workspace\n",
                "stderr": "",
                "inspector_id": "execution-1",
                "inspector_href": "/api/inspection?id=1",
            }
        ],
    }
    rendered = render_layout([block])
    assert rendered[0]["type"] == "managed_terminal"
    resolve_layout_links(rendered, "/embedded", "/research")
    assert rendered[0]["sessions"][0]["href"] == "/embedded/research?tab=1"
    assert (
        rendered[0]["history"][0]["inspector_href"] == "/embedded/api/inspection?id=1"
    )
    bad = {**block, "tabs": [{**block["tabs"][0], "href": "https://attacker.example"}]}
    assert render_layout([bad])[0]["type"] == "degraded"
    bad = {**block, "actions": {**block["actions"], "execute": "../unsafe"}}
    assert render_layout([bad])[0]["type"] == "degraded"


def test_inspector_links_reject_foreign_destinations():
    from beeui_module.blocks.layout_renderer import render_layout

    block = render_layout(
        [
            {
                "type": "quick_links",
                "title": "Links",
                "items": [
                    {
                        "label": "Safe",
                        "href": "/api/inspection",
                        "inspector_id": "execution-1",
                    },
                    {
                        "label": "Foreign",
                        "href": "https://foreign.example/",
                        "inspector_id": "execution-2",
                    },
                    {
                        "label": "Invalid",
                        "href": "/api/inspection",
                        "inspector_id": "bad id",
                    },
                ],
            }
        ]
    )[0]
    assert block["items"][0]["inspector_id"] == "execution-1"
    assert block["items"][1]["href"] is None
    assert block["items"][1]["inspector_id"] is None
    assert block["items"][2]["inspector_id"] is None
