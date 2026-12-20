from __future__ import annotations

import re

from fastapi import Request
from fastapi.testclient import TestClient

from beeui_module.core.paths import settings_path
from beeui_module.pages.config import load_beeui_config
from beeui_module.pages.locale import translate
from beeui_module.web.app import create_beeui_app


def _response_body_text(response) -> str:
    return bytes(response.body).decode("utf-8")


def test_detail_page_renders_title_subtitle_back_href() -> None:
    from unittest.mock import MagicMock

    from fastapi.templating import Jinja2Templates

    from beeui_module.pages.detail import render_beeui_detail_page
    from beeui_module.web.app import _resolve_templates_dir

    ui_config = load_beeui_config(settings_path().parent / "schema.yml")

    templates = Jinja2Templates(directory=str(_resolve_templates_dir()))
    templates.env.autoescape = True

    detail_data = {
        "page_id": "event_detail",
        "title": "Event Detail",
        "subtitle": "Read-only event details",
        "back_href": "/events",
        "warnings": [],
        "sections": [],
    }

    request = MagicMock()
    request.query_params = {}

    response = render_beeui_detail_page(
        request=request,
        page=detail_data,
        templates=templates,
        route_prefix="",
        ui_config=ui_config,
        product_title="BeeUI Demo",
        product_id="demo",
    )
    body = _response_body_text(response)
    assert "Event Detail" in body
    assert "Read-only event details" in body
    assert 'href="/events"' in body


def test_detail_page_key_value_section_renders() -> None:
    from unittest.mock import MagicMock

    from fastapi.templating import Jinja2Templates

    from beeui_module.pages.detail import render_beeui_detail_page
    from beeui_module.web.app import _resolve_templates_dir

    ui_config = load_beeui_config(settings_path().parent / "schema.yml")

    templates = Jinja2Templates(directory=str(_resolve_templates_dir()))
    templates.env.autoescape = True

    detail_data = {
        "page_id": "test",
        "title": "Test",
        "sections": [
            {
                "title": "Summary",
                "kind": "key_value",
                "items": [
                    {"label": "Subject", "value": "Test subject"},
                    {"label": "Sender", "value": "test@example.com"},
                    {
                        "label": "Entity ID",
                        "value": "199324",
                        "href": "/entities/199324",
                    },
                    {
                        "label": "Unsafe entity",
                        "value": "199325",
                        "href": "https://unsafe.example/199325",
                    },
                ],
            }
        ],
    }

    request = MagicMock()
    request.query_params = {}

    response = render_beeui_detail_page(
        request=request,
        page=detail_data,
        templates=templates,
        route_prefix="",
        ui_config=ui_config,
        product_title="BeeUI Demo",
        product_id="demo",
    )
    body = _response_body_text(response)
    assert "Summary" in body
    assert "Subject" in body
    assert "Test subject" in body
    assert "Sender" in body
    assert "test@example.com" in body
    assert 'href="/entities/199324"' in body
    assert 'href="https://unsafe.example/199325"' not in body


def test_detail_page_text_section_renders() -> None:
    from unittest.mock import MagicMock

    from fastapi.templating import Jinja2Templates

    from beeui_module.pages.detail import render_beeui_detail_page
    from beeui_module.web.app import _resolve_templates_dir

    ui_config = load_beeui_config(settings_path().parent / "schema.yml")

    templates = Jinja2Templates(directory=str(_resolve_templates_dir()))
    templates.env.autoescape = True

    detail_data = {
        "page_id": "test",
        "title": "Test",
        "sections": [
            {
                "title": "Preview",
                "kind": "text",
                "body": "This is a text body with multiple\nlines.",
            }
        ],
    }

    request = MagicMock()
    request.query_params = {}

    response = render_beeui_detail_page(
        request=request,
        page=detail_data,
        templates=templates,
        route_prefix="",
        ui_config=ui_config,
        product_title="BeeUI Demo",
        product_id="demo",
    )
    body = _response_body_text(response)
    assert "Preview" in body
    assert "This is a text body with multiple" in body


def test_detail_page_table_section_renders() -> None:
    from unittest.mock import MagicMock

    from fastapi.templating import Jinja2Templates

    from beeui_module.pages.detail import render_beeui_detail_page
    from beeui_module.web.app import _resolve_templates_dir

    ui_config = load_beeui_config(settings_path().parent / "schema.yml")

    templates = Jinja2Templates(directory=str(_resolve_templates_dir()))
    templates.env.autoescape = True

    detail_data = {
        "page_id": "test",
        "title": "Test",
        "sections": [
            {
                "title": "Rows",
                "kind": "table",
                "columns": [
                    {"key": "name", "label": "Name", "cell": "link"},
                    {"key": "value", "label": "Value"},
                ],
                "rows": [
                    {
                        "name": {"label": "Status", "href": "/events/evt_001"},
                        "value": "ok",
                    },
                    {
                        "name": {"label": "Unsafe", "href": "javascript:alert(1)"},
                        "value": "42",
                    },
                ],
            }
        ],
    }

    request = MagicMock()
    request.query_params = {}

    response = render_beeui_detail_page(
        request=request,
        page=detail_data,
        templates=templates,
        route_prefix="",
        ui_config=ui_config,
        product_title="BeeUI Demo",
        product_id="demo",
    )
    body = _response_body_text(response)
    assert "Rows" in body
    assert "Name" in body
    assert "Value" in body
    assert "Status" in body
    assert 'href="/events/evt_001"' in body
    assert "javascript:alert" not in body
    assert "ok" in body
    assert "42" in body


def test_detail_page_links_section_renders_internal_links() -> None:
    from unittest.mock import MagicMock

    from fastapi.templating import Jinja2Templates

    from beeui_module.pages.detail import render_beeui_detail_page
    from beeui_module.web.app import _resolve_templates_dir

    ui_config = load_beeui_config(settings_path().parent / "schema.yml")

    templates = Jinja2Templates(directory=str(_resolve_templates_dir()))
    templates.env.autoescape = True

    detail_data = {
        "page_id": "test",
        "title": "Test",
        "sections": [
            {
                "title": "Links",
                "kind": "links",
                "items": [
                    {"label": "Open source", "href": "/runs/run_001"},
                    {"label": "View details", "href": "/events/evt_001"},
                ],
            }
        ],
    }

    request = MagicMock()
    request.query_params = {}

    response = render_beeui_detail_page(
        request=request,
        page=detail_data,
        templates=templates,
        route_prefix="",
        ui_config=ui_config,
        product_title="BeeUI Demo",
        product_id="demo",
    )
    body = _response_body_text(response)
    assert "Links" in body
    assert 'href="/runs/run_001"' in body
    assert 'href="/events/evt_001"' in body
    assert "Open source" in body
    assert "View details" in body


def test_detail_page_hrefs_preserve_allowlisted_query_params_and_route_prefix() -> None:
    from unittest.mock import MagicMock

    from fastapi.templating import Jinja2Templates

    from beeui_module.pages.detail import render_beeui_detail_page
    from beeui_module.web.app import _resolve_templates_dir

    ui_config = load_beeui_config(settings_path().parent / "schema.yml")

    templates = Jinja2Templates(directory=str(_resolve_templates_dir()))
    templates.env.autoescape = True

    detail_data = {
        "page_id": "test",
        "title": "Test",
        "back_href": "/events",
        "sections": [
            {
                "title": "Links",
                "kind": "links",
                "items": [
                    {"label": "Safe", "href": "/events/evt_001"},
                ],
            }
        ],
    }

    request = MagicMock()
    request.query_params = {
        "lang": "ru",
        "period": "24h",
        "run_id": "run_001",
        "secret": "leak-me",
    }

    response = render_beeui_detail_page(
        request=request,
        page=detail_data,
        templates=templates,
        route_prefix="/ui",
        ui_config=ui_config,
        product_title="BeeUI Demo",
        product_id="demo",
    )
    body = _response_body_text(response)
    assert 'href="/ui/events?lang=ru&amp;period=24h&amp;run_id=run_001"' in body
    assert 'href="/ui/events/evt_001?lang=ru&amp;period=24h&amp;run_id=run_001"' in body
    assert "secret=leak-me" not in body


def test_detail_page_unsafe_internal_looking_hrefs_are_inert() -> None:
    from unittest.mock import MagicMock

    from fastapi.templating import Jinja2Templates

    from beeui_module.pages.detail import render_beeui_detail_page
    from beeui_module.web.app import _resolve_templates_dir

    ui_config = load_beeui_config(settings_path().parent / "schema.yml")

    templates = Jinja2Templates(directory=str(_resolve_templates_dir()))
    templates.env.autoescape = True

    detail_data = {
        "page_id": "test",
        "title": "Test",
        "back_href": "/events\\evt_002",
        "sections": [
            {
                "title": "Links",
                "kind": "links",
                "items": [
                    {"label": "Safe", "href": "/events/evt_001"},
                    {"label": "Backslash", "href": "/events\\evt_002"},
                    {"label": "Traversal", "href": "/events/../admin"},
                    {"label": "Double slash", "href": "/events//evt_003"},
                    {"label": "Encoded traversal", "href": "/events/%2e%2e/admin"},
                ],
            }
        ],
    }

    request = MagicMock()
    request.query_params = {
        "lang": "bad",
        "period": "24h",
        "run_id": "run_001",
        "secret": "leak-me",
    }

    response = render_beeui_detail_page(
        request=request,
        page=detail_data,
        templates=templates,
        route_prefix="",
        ui_config=ui_config,
        product_title="BeeUI Demo",
        product_id="demo",
    )
    body = _response_body_text(response)
    assert 'href="/events?period=24h&amp;run_id=run_001"' not in body
    assert 'href="/events/evt_001?period=24h&amp;run_id=run_001"' in body
    assert 'href="/events\\\\evt_002' not in body
    assert 'href="/events/../admin' not in body
    assert 'href="/events//evt_003' not in body
    assert 'href="/events/%2e%2e/admin' not in body
    assert '<span class="list-group-item text-secondary">Backslash</span>' in body
    assert '<span class="list-group-item text-secondary">Traversal</span>' in body
    assert '<span class="list-group-item text-secondary">Double slash</span>' in body
    assert (
        '<span class="list-group-item text-secondary">Encoded traversal</span>' in body
    )
    assert "secret=leak-me" not in body


def test_detail_page_unsafe_external_links_omitted() -> None:
    from unittest.mock import MagicMock

    from fastapi.templating import Jinja2Templates

    from beeui_module.pages.detail import render_beeui_detail_page
    from beeui_module.web.app import _resolve_templates_dir

    ui_config = load_beeui_config(settings_path().parent / "schema.yml")

    templates = Jinja2Templates(directory=str(_resolve_templates_dir()))
    templates.env.autoescape = True

    detail_data = {
        "page_id": "test",
        "title": "Test",
        "sections": [
            {
                "title": "Links",
                "kind": "links",
                "items": [
                    {"label": "Safe", "href": "/events/evt_001"},
                    {"label": "External", "href": "https://evil.com/steal"},
                    {"label": "Protocol relative", "href": "//evil.com/steal"},
                    {"label": "JavaScript", "href": "javascript:alert(1)"},
                ],
            }
        ],
    }

    request = MagicMock()
    request.query_params = {}

    response = render_beeui_detail_page(
        request=request,
        page=detail_data,
        templates=templates,
        route_prefix="",
        ui_config=ui_config,
        product_title="BeeUI Demo",
        product_id="demo",
    )
    body = _response_body_text(response)
    assert 'href="/events/evt_001"' in body
    assert "https://evil.com" not in body
    assert "//evil.com" not in body
    assert "javascript:alert" not in body


def test_detail_page_unsafe_text_is_escaped() -> None:
    from unittest.mock import MagicMock

    from fastapi.templating import Jinja2Templates

    from beeui_module.pages.detail import render_beeui_detail_page
    from beeui_module.web.app import _resolve_templates_dir

    ui_config = load_beeui_config(settings_path().parent / "schema.yml")

    templates = Jinja2Templates(directory=str(_resolve_templates_dir()))
    templates.env.autoescape = True

    detail_data = {
        "page_id": "test",
        "title": "Test",
        "sections": [
            {
                "title": "Unsafe",
                "kind": "key_value",
                "items": [
                    {
                        "label": '<script>alert("x")</script>',
                        "value": '<img src=x onerror="alert(1)">',
                    }
                ],
            },
            {
                "title": "Text",
                "kind": "text",
                "body": "<script>alert(2)</script>",
            },
        ],
    }

    request = MagicMock()
    request.query_params = {}

    response = render_beeui_detail_page(
        request=request,
        page=detail_data,
        templates=templates,
        route_prefix="",
        ui_config=ui_config,
        product_title="BeeUI Demo",
        product_id="demo",
    )
    body = _response_body_text(response)
    assert "<script>alert" not in body
    assert "<img src=x" not in body
    assert "&lt;script&gt;alert" in body
    assert "&lt;img src=x" in body


def test_detail_page_unsupported_section_does_not_crash() -> None:
    from unittest.mock import MagicMock

    from fastapi.templating import Jinja2Templates

    from beeui_module.pages.detail import render_beeui_detail_page
    from beeui_module.web.app import _resolve_templates_dir

    ui_config = load_beeui_config(settings_path().parent / "schema.yml")

    templates = Jinja2Templates(directory=str(_resolve_templates_dir()))
    templates.env.autoescape = True

    detail_data = {
        "page_id": "test",
        "title": "Test",
        "sections": [
            {
                "title": "Unknown",
                "kind": "unknown_kind",
                "items": [{"label": "X", "value": "Y"}],
            },
            {
                "title": "Malformed",
                "kind": "key_value",
            },
            {"title": "Not a dict"},
            "string section",
            42,
        ],
    }

    request = MagicMock()
    request.query_params = {}

    response = render_beeui_detail_page(
        request=request,
        page=detail_data,
        templates=templates,
        route_prefix="",
        ui_config=ui_config,
        product_title="BeeUI Demo",
        product_id="demo",
    )
    body = _response_body_text(response)
    assert response.status_code == 200
    assert "Unknown" not in body
    assert "Malformed" not in body
    assert "No content" in body
    assert "Test" in body


def test_detail_page_missing_values_render_as_n_a() -> None:
    from unittest.mock import MagicMock

    from fastapi.templating import Jinja2Templates

    from beeui_module.pages.detail import render_beeui_detail_page
    from beeui_module.web.app import _resolve_templates_dir

    ui_config = load_beeui_config(settings_path().parent / "schema.yml")

    templates = Jinja2Templates(directory=str(_resolve_templates_dir()))
    templates.env.autoescape = True

    detail_data = {
        "page_id": "test",
        "title": "Test",
        "sections": [
            {
                "title": "KV",
                "kind": "key_value",
                "items": [
                    {"label": "Missing value"},
                    {"label": "Null value", "value": None},
                    {"label": "Normal", "value": "works"},
                ],
            }
        ],
    }

    request = MagicMock()
    request.query_params = {}

    response = render_beeui_detail_page(
        request=request,
        page=detail_data,
        templates=templates,
        route_prefix="",
        ui_config=ui_config,
        product_title="BeeUI Demo",
        product_id="demo",
    )
    body = _response_body_text(response)
    assert "n/a" in body
    assert "works" in body


def test_detail_display_is_used_for_long_and_automatic_collapsible_content() -> None:
    from unittest.mock import MagicMock

    from fastapi.templating import Jinja2Templates

    from beeui_module.pages.detail import render_beeui_detail_page
    from beeui_module.web.app import _resolve_templates_dir

    ui_config = load_beeui_config(settings_path().parent / "schema.yml")
    templates = Jinja2Templates(directory=str(_resolve_templates_dir()))
    templates.env.autoescape = True
    request = MagicMock()
    request.query_params = {}

    response = render_beeui_detail_page(
        request=request,
        page={
            "page_id": "detail",
            "title": "Detail",
            "sections": [
                {
                    "kind": "key_value",
                    "items": [
                        {
                            "label": "Long",
                            "value": "RAW_LONG_MARKER",
                            "display": "<b>Safe long text</b>",
                            "variant": "long_text",
                            "collapsible": True,
                        },
                        {
                            "label": "Automatic",
                            "value": "RAW_AUTO_MARKER",
                            "display": "<i>" + ("safe" * 80) + "</i>",
                        },
                        {
                            "label": "Message text",
                            "value": "RAW_MODAL_MARKER",
                            "display": "<script>unsafe()</script>",
                            "variant": "modal_text",
                            "modal_trigger_label": "<b>Trigger</b>",
                            "modal_title": "<i>Title</i>",
                            "modal_fields": [
                                {
                                    "label": "<em>Field</em>",
                                    "value": "<script>field()</script>",
                                    "multiline": True,
                                }
                            ],
                        },
                    ],
                }
            ],
        },
        templates=templates,
        route_prefix="",
        ui_config=ui_config,
        product_title="BeeUI",
        product_id="beeui",
    )
    body = _response_body_text(response)

    assert "RAW_LONG_MARKER" not in body
    assert "RAW_AUTO_MARKER" not in body
    assert "RAW_MODAL_MARKER" not in body
    assert "&lt;b&gt;Safe long text&lt;/b&gt;" in body
    assert 'data-bs-toggle="modal"' in body
    assert "modal-dialog modal-dialog-centered modal-dialog-scrollable" in body
    assert 'class="btn btn-sm"' in body
    assert 'class="btn btn-primary btn-sm"' not in body
    assert 'class="btn btn-outline-' not in body
    assert 'class="btn btn-ghost-' not in body
    assert 'class="modal-content beeui-detail-modal"' in body
    assert 'class="btn me-auto"' in body
    assert "Save changes" not in body
    css = (_resolve_templates_dir().parent / "static" / "css" / "beeui.css").read_text(
        encoding="utf-8"
    )
    assert ".modal-content > .modal-header" in css
    assert "border-bottom: 1px solid var(--beeui-border-light);" in css
    assert ".modal-content > .modal-footer" in css
    assert "border-top: 1px solid var(--beeui-border-light);" in css
    assert "unsafe()" not in body
    assert "&lt;b&gt;Trigger&lt;/b&gt;" in body
    assert "&lt;i&gt;Title&lt;/i&gt;" in body
    assert "&lt;em&gt;Field&lt;/em&gt;" in body
    assert "&lt;script&gt;field()&lt;/script&gt;" in body
    assert "&lt;i&gt;" in body


def test_detail_modal_text_normalizes_optional_metadata() -> None:
    from beeui_module.pages.detail import normalize_detail_page

    page = normalize_detail_page(
        {
            "page_id": "detail",
            "title": "Detail",
            "sections": [
                {
                    "kind": "key_value",
                    "items": [
                        {
                            "label": "Text",
                            "value": "value",
                            "variant": "modal_text",
                            "modal_trigger_label": "Show",
                            "modal_title": "Title",
                            "modal_fields": [
                                {"label": "Field", "value": "Value"},
                                {"label": "Body", "value": "Text", "multiline": True},
                                {"label": "", "value": "ignored"},
                                "ignored",
                            ],
                        }
                    ],
                }
            ],
        }
    )

    item = page["sections"][0]["items"][0]
    assert item["modal_trigger_label"] == "Show"
    assert item["modal_title"] == "Title"
    assert item["modal_fields"] == [
        {"label": "Field", "value": "Value", "multiline": False},
        {"label": "Body", "value": "Text", "multiline": True},
    ]


def test_detail_page_raw_extra_fields_not_rendered() -> None:
    from beeui_module.pages.detail import normalize_detail_page

    raw = {
        "page_id": "test",
        "title": "Test",
        "raw_eml": "RAW EMAIL CONTENT",
        "attachment_content": b"BINARY DATA",
        "payload_bytes": b"\x00\x01\x02",
        "content_bytes": b"SECRET CONTENT",
        "sections": [
            {
                "title": "Summary",
                "kind": "key_value",
                "items": [{"label": "Status", "value": "ok"}],
            }
        ],
    }

    normalized = normalize_detail_page(raw)

    assert "raw_eml" not in normalized
    assert "attachment_content" not in normalized
    assert "payload_bytes" not in normalized
    assert "content_bytes" not in normalized
    assert normalized["title"] == "Test"


def test_detail_page_ghost_section_omitted() -> None:
    from beeui_module.pages.detail import normalize_detail_page

    raw = {
        "page_id": "test",
        "title": "Test",
        "sections": [
            {"title": "Empty KV", "kind": "key_value", "items": []},
            {"title": "Empty table", "kind": "table", "columns": [], "rows": []},
            {"title": "Empty links", "kind": "links", "items": []},
        ],
    }

    normalized = normalize_detail_page(raw)

    assert len(normalized["sections"]) == 0


def test_detail_type_hint_legacy_aliases_are_neutral() -> None:
    from beeui_module.pages.detail import normalize_detail_page

    normalized = normalize_detail_page(
        {
            "page_id": "event",
            "title": "Event",
            "sections": [
                {
                    "kind": "key_value",
                    "items": [
                        {"label": "Body", "value": "text", "type_hint": "long_text"},
                        {"label": "Enabled", "value": True, "type_hint": "boolean"},
                        {"label": "Score", "value": 0.8, "type_hint": "confidence"},
                        {
                            "label": "Priority",
                            "value": "high",
                            "type_hint": "priority",
                            "tone": "danger",
                        },
                        {
                            "label": "Other",
                            "value": "x",
                            "type_hint": "unknown",
                            "tone": "warning",
                        },
                    ],
                }
            ],
        }
    )

    items = normalized["sections"][0]["items"]
    assert [item["variant"] for item in items] == [
        "long_text",
        "boolean",
        "confidence",
        "text",
        "text",
    ]
    assert items[3]["tone"] == "default"
    assert items[4]["tone"] == "default"


def test_detail_explicit_variant_takes_priority_over_type_hint() -> None:
    from beeui_module.pages.detail import normalize_detail_page

    normalized = normalize_detail_page(
        {
            "page_id": "event",
            "title": "Event",
            "sections": [
                {
                    "kind": "key_value",
                    "items": [
                        {
                            "label": "Value",
                            "value": "x",
                            "variant": "badge",
                            "type_hint": "long_text",
                            "tone": "success",
                        }
                    ],
                }
            ],
        }
    )

    item = normalized["sections"][0]["items"][0]
    assert item["variant"] == "badge"
    assert item["tone"] == "success"


def test_mounted_detail_links_use_effective_prefix_once() -> None:
    from fastapi import FastAPI
    from fastapi.templating import Jinja2Templates

    from beeui_module.pages.detail import render_beeui_detail_page
    from beeui_module.web.app import _resolve_templates_dir, create_beeui_app

    ui_config = load_beeui_config(settings_path().parent / "schema.yml")
    child = create_beeui_app(ui_config=ui_config)
    templates = Jinja2Templates(directory=str(_resolve_templates_dir()))
    templates.env.autoescape = True
    templates.env.globals["translate"] = translate

    @child.get("/detail", include_in_schema=False)
    async def detail(request: Request):
        return render_beeui_detail_page(
            request=request,
            page={
                "page_id": "detail",
                "title": "Detail",
                "back_href": "/runs",
                "sections": [
                    {
                        "kind": "links",
                        "items": [
                            {"label": "Safe", "href": "/runs/one"},
                            {"label": "Unsafe", "href": "https://invalid.example"},
                        ],
                    }
                ],
            },
            templates=templates,
            route_prefix="",
            ui_config=ui_config,
            product_title="Test",
            product_id="test",
        )

    parent = FastAPI()
    parent.mount("/ui", child)
    response = TestClient(parent).get("/ui/detail")

    assert response.status_code == 200
    assert 'href="/ui/runs"' in response.text
    assert 'href="/ui/runs/one"' in response.text
    assert "invalid.example" not in response.text
    assert not re.search(r'<a[^>]+href="[^"]+"[^>]*>\s*Unsafe\s*</a>', response.text)
    assert "/ui/ui/" not in response.text


def test_mounted_research_sections_render_graph_and_copy_only_approved_logs():
    from fastapi import FastAPI
    from fastapi.templating import Jinja2Templates

    from beeui_module.pages.detail import render_beeui_detail_page
    from beeui_module.web.app import _resolve_templates_dir

    ui_config = load_beeui_config(settings_path().parent / "schema.yml")
    child = create_beeui_app(ui_config=ui_config)
    templates = Jinja2Templates(directory=str(_resolve_templates_dir()))

    @child.get("/research")
    async def research(request: Request):
        return render_beeui_detail_page(
            request,
            {
                "title": "Research",
                "sections": [
                    {
                        "kind": "investigation_graph",
                        "canvas_key": "a" * 64,
                        "nodes": [
                            {"id": "run:one", "kind": "group", "label": "<saved>"},
                            {
                                "id": "execution:one",
                                "kind": "execution",
                                "label": "Check",
                                "href": "/evidence",
                                "inspector_href": "/inspect?q=one%3Atwo&lang=ru",
                                "inspector_id": "execution-one",
                                "status": "Completed",
                                "outcome": "<Review>",
                            },
                            {
                                "id": "execution:two",
                                "kind": "execution",
                                "label": "Check",
                            },
                            {"id": "action:one", "kind": "action", "label": "Task"},
                        ],
                        "edges": [
                            {
                                "id": "edge:one",
                                "source": "run:one",
                                "target": "execution:one",
                                "label": "Recorded",
                                "evidence_refs": [
                                    "evidence:one",
                                    "evidence:two",
                                ],
                                "evidence_count": 2,
                                "evidence_count_truncated": False,
                            },
                        ],
                    },
                    {
                        "kind": "technical_logs",
                        "entries": [
                            {
                                "timestamp": "2026-11-20T01:02:03Z",
                                "level": "WARNING",
                                "source": "<host>",
                                "message": "<checked>",
                                "copy": True,
                                "raw": "private adapter metadata",
                            },
                            {
                                "timestamp": "2026-11-20T01:02:04Z",
                                "level": "INFO",
                                "source": "host",
                                "message": "Display only",
                            },
                        ],
                    },
                    {"kind": "technical_logs"},
                    {"kind": "technical_logs", "state": "unavailable"},
                ],
            },
            templates=templates,
            route_prefix="",
            ui_config=ui_config,
            product_title="Test",
            product_id="test",
        )

    parent = FastAPI()
    parent.mount("/ui", child)
    client = TestClient(parent)
    response = client.get("/ui/research?lang=ru")
    assert response.status_code == 200
    assert 'data-beeui-static-prefix="/ui/static"' in response.text
    assert 'data-graph-node="execution:one"' in response.text
    assert f'data-graph-workspace="{"a" * 64}"' in response.text
    assert len(re.findall(r'data-node-position-key="[0-9a-f]{64}"', response.text)) == 4
    assert "data-graph-search" in response.text
    assert 'data-graph-category="domains"' in response.text
    assert "data-graph-entity-type" not in response.text
    assert 'value="execution"' not in response.text
    assert 'data-graph-node="execution:two"' in response.text
    assert 'href="/ui/evidence"' in response.text
    assert 'data-node-inspect="/ui/inspect?q=one%3Atwo&amp;lang=ru"' in response.text
    assert 'data-node-kind="action"' in response.text
    assert "data-node-status>Статус · Completed" in response.text
    assert "data-node-outcome>Результат проверки · &lt;Review&gt;" in response.text
    assert 'data-inspection-id="execution-one"' in response.text
    assert "Связи" in response.text
    assert "Источники · 2" in response.text
    assert "evidence:one" in response.text
    assert "&lt;saved&gt;" in response.text
    assert "&lt;host&gt;" in response.text
    assert "&lt;checked&gt;" in response.text
    assert len(re.findall(r"<button [^>]*data-log-copy ", response.text)) == 1
    assert "private adapter metadata" not in response.text
    assert "Записи журнала отсутствуют" in response.text
    assert "Недоступно" in response.text
    assert client.get("/ui/static/vendor/cytoscape/cytoscape.min.js").status_code == 200


def test_research_sections_reject_unsafe_inconsistent_and_oversized_payloads():
    from beeui_module.pages.detail import normalize_sections

    node = {"id": "one", "kind": "group", "label": "Group"}
    edge = {"id": "edge", "source": "one", "target": "missing", "label": "Recorded"}
    graph = {"kind": "investigation_graph", "nodes": [node]}
    entity = {
        "id": "entity:one",
        "kind": "entity",
        "entity_type": "resource",
        "evidence_count": 2,
        "label": "/account",
        "href": "/beescan?tab=network",
    }
    entity_graph = {
        "kind": "investigation_graph",
        "nodes": [node, entity],
        "edges": [
            {
                "id": "relation:one",
                "source": "one",
                "target": "entity:one",
                "relation": "links_to",
                "label": "Links to",
            }
        ],
    }
    entry = {
        "timestamp": "2026-11-20T01:02:03Z",
        "level": "INFO",
        "source": "Host",
        "message": "Ready",
    }
    logs = {"kind": "technical_logs", "entries": [entry]}
    invalid = [
        graph | {"canvas_key": "case:unscoped"},
        graph | {"edges": [edge]},
        graph | {"nodes": [node, node]},
        graph | {"nodes": [node] * 26},
        graph | {"edges": [edge | {"id": "one", "target": "one"}]},
        *(
            graph | {"nodes": [node | {"href": href}]}
            for href in (
                "//outside.example",
                "/%2e%2e/protected",
                "/%0a",
                "https://outside.example",
                "/%invalid",
                "/%FF",
            )
        ),
        graph | {"nodes": [node | {"kind": {"bad": 1}}]},
        graph | {"nodes": [node | {"label": "a\x00b"}]},
        graph
        | {"nodes": [node | {"inspector_href": "/inspect", "inspector_id": "one"}]},
        graph
        | {"nodes": [entity | {"inspector_href": "/inspect", "inspector_id": "one"}]},
        graph
        | {
            "nodes": [
                node
                | {
                    "kind": "execution",
                    "inspector_href": "/inspect?q=%C0%AF",
                    "inspector_id": "execution-one",
                }
            ]
        },
        logs | {"entries": [entry | {"timestamp": "2026-02-31T01:02:03Z"}]},
        logs | {"entries": [entry | {"timestamp": "2026-11-20T01:02:03"}]},
        logs | {"entries": [entry | {"message": "x" * 1025}]},
        logs | {"entries": [entry | {"level": ["INFO"]}]},
        logs | {"entries": [entry] * 65},
    ]
    for section in invalid:
        assert normalize_sections([section]) == [
            {
                "kind": section["kind"],
                "title": "",
                "state": "rejected",
                "diagnostic_code": "research_section_invalid",
            }
        ]
    assert normalize_sections([{"kind": []}]) == []
    assert len(normalize_sections([logs] * 10)) == 8
    normalized = normalize_sections([entity_graph])[0]

    finding = entity | {
        "entity_type": "finding",
        "severity": "high",
        "inspector_href": "/api/beescan/execution?run=one",
        "inspector_id": "execution-one",
        "provenance_note": "Evidence link to a resource is unconfirmed.",
    }
    finding_graph = normalize_sections([graph | {"nodes": [finding], "edges": []}])[0]
    assert finding_graph["nodes"][0]["inspector_href"] == finding["inspector_href"]
    assert finding_graph["nodes"][0]["provenance_note"] == finding["provenance_note"]
    assert normalized["state"] == "ready"
    assert normalized["nodes"][1]["entity_type"] == "resource"
    assert normalized["nodes"][1]["evidence_count"] == 2
    assert normalized["edges"][0]["relation"] == "links_to"
    for invalid_entity in (
        entity | {"evidence_count": 0},
        entity | {"evidence_count": True},
        entity | {"entity_type": "made_up"},
        entity | {"href": "//outside.example"},
    ):
        assert (
            normalize_sections(
                [{"kind": "investigation_graph", "nodes": [invalid_entity]}]
            )[0]["state"]
            == "rejected"
        )
    assert (
        normalize_sections(
            [
                entity_graph
                | {"edges": [entity_graph["edges"][0] | {"relation": "invented"}]}
            ]
        )[0]["state"]
        == "rejected"
    )


def test_security_graph_counts_host_service_and_secondary_evidence_edges():
    from beeui_module.pages.detail import normalize_sections

    graph = {
        "kind": "investigation_graph",
        "nodes": [
            {
                "id": "entity:host",
                "kind": "entity",
                "entity_type": "host",
                "label": "fixture.test",
                "evidence_count": 1,
            },
            {
                "id": "entity:service",
                "kind": "entity",
                "entity_type": "service",
                "label": "https://fixture.test",
                "evidence_count": 1,
            },
            {
                "id": "entity:finding",
                "kind": "entity",
                "entity_type": "finding",
                "label": "Candidate",
                "status": "candidate",
                "severity": "medium",
                "evidence_count": 1,
                "evidence_count_truncated": True,
            },
        ],
        "edges": [
            {
                "id": "relation:service",
                "source": "entity:host",
                "target": "entity:service",
                "relation": "service",
                "label": "Service",
            },
            {
                "id": "relation:secondary",
                "source": "entity:service",
                "target": "entity:finding",
                "relation": "supports",
                "label": "Observed relation",
                "secondary": True,
            },
        ],
        "counts": {
            "node_count": 40,
            "visible_node_count": 3,
            "resource_observation_count": 1000,
            "resource_group_count": 10,
            "visible_resource_count": 0,
            "static_resource_count": 5,
            "grouped_resource_count": 990,
            "hidden_resource_count": 10,
            "finding_count": 1,
            "visible_finding_count": 1,
            "observation_count": 1000,
            "resource_href": "/beescan?tab=network",
        },
    }

    normalized = normalize_sections([graph])[0]
    assert normalized["state"] == "ready"
    assert normalized["nodes"][0]["entity_type"] == "host"
    assert normalized["nodes"][2]["evidence_count_truncated"] is True
    assert normalized["edges"][1]["secondary"] is True
    assert normalized["counts"]["node_count"] == 40
    assert normalized["counts"]["resource_href"] == "/beescan?tab=network"

    invalid_nodes = [
        {
            "id": f"entity:{index}",
            "kind": "entity",
            "entity_type": "resource",
            "label": f"/{index}",
            "evidence_count": 1,
        }
        for index in range(26)
    ]
    invalid = graph | {"nodes": invalid_nodes, "edges": []}
    assert normalize_sections([invalid])[0]["state"] == "rejected"


def test_log_inspector_links_are_bound_and_respect_embedded_prefix():
    from beeui_module.blocks.layout_renderer import render_layout, resolve_layout_links
    from beeui_module.pages.detail import normalize_sections

    entry = {
        "timestamp": "2026-11-20T01:02:03Z",
        "level": "INFO",
        "source": "Discovery",
        "message": "Completed",
        "inspector_href": "/api/inspect?run=1",
        "inspector_id": "execution-one",
    }
    blocks = render_layout([{"type": "technical_logs", "entries": [entry]}])
    resolve_layout_links(blocks, "/embedded", "/research")
    assert (
        blocks[0]["section"]["entries"][0]["inspector_href"]
        == "/embedded/api/inspect?run=1"
    )
    for bad in (
        entry | {"inspector_href": "https://outside.example/"},
        entry | {"inspector_id": "invalid/id"},
        entry | {"inspector_href": None},
    ):
        assert (
            normalize_sections([{"kind": "technical_logs", "entries": [bad]}])[0][
                "state"
            ]
            == "rejected"
        )


def test_full_bleed_empty_graph_suppresses_empty_label_and_keeps_errors():
    from pathlib import Path

    from jinja2 import Environment, FileSystemLoader, select_autoescape

    templates = Environment(
        loader=FileSystemLoader(
            str(Path(__file__).resolve().parents[1] / "src/beeui_module/web/templates")
        ),
        autoescape=select_autoescape(),
    )
    template = templates.get_template("components/research_section.html")
    context = {
        "locale": "ru",
        "section_index": 0,
        "canvas_view": False,
        "workspace_full_bleed": True,
    }
    ready = {
        "kind": "investigation_graph",
        "state": "ready",
        "canvas_key": "case-a",
        "nodes": [],
        "edges": [],
        "entries": [],
    }
    rendered = template.render(**(context | {"canvas_view": True}), section=ready)
    assert "Наблюдений пока нет" not in rendered
    assert "No observations yet" not in rendered

    incomplete = template.render(
        **(context | {"canvas_view": True}),
        section=ready | {"state": "incomplete"},
    )
    assert "Доступна только часть данных" not in incomplete
    assert 'class="visually-hidden" data-graph-empty' in rendered
    non_canvas_incomplete = template.render(
        **(context | {"workspace_full_bleed": False}),
        section=ready | {"state": "incomplete"},
    )
    assert "Доступна только часть данных" in non_canvas_incomplete
    unavailable = template.render(**context, section=ready | {"state": "unavailable"})
    assert "Недоступно" in unavailable


def test_http_evidence_template_iterates_mapping_items():
    from pathlib import Path

    from jinja2 import Environment, FileSystemLoader, select_autoescape

    templates = Environment(
        loader=FileSystemLoader(
            str(Path(__file__).resolve().parents[1] / "src/beeui_module/web/templates")
        ),
        autoescape=select_autoescape(),
    )
    rendered = templates.get_template("components/layout/http_evidence.html").render(
        block={
            "id": "beescan-http-evidence",
            "title": "HTTP evidence",
            "tabs": [
                {
                    "id": "request",
                    "label": "Request",
                    "items": [{"label": "Method", "value": "GET"}],
                },
                {
                    "id": "response",
                    "label": "Response",
                    "items": [{"label": "HTTP Status", "value": "200"}],
                },
                {
                    "id": "evidence",
                    "label": "Evidence",
                    "items": [{"label": "Run", "value": "run-1"}],
                },
            ],
        }
    )
    assert all(label in rendered for label in ("Request", "Response", "Evidence"))
    assert all(value in rendered for value in ("GET", "200", "run-1"))
