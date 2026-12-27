from __future__ import annotations

from collections.abc import Callable
from typing import Any

from fastapi import FastAPI, Request
from fastapi.responses import HTMLResponse
from fastapi.templating import Jinja2Templates

from beeui_module.artifacts.redaction import redact_adapter_message, redact_value
from beeui_module.blocks.layout_renderer import (
    layout_has_charts,
    layout_has_date_ranges,
    render_layout,
    resolve_layout_links,
)
from beeui_module.blocks.registry import resolve_page_blocks
from beeui_module.pages.config import is_custom_route_reserved_path
from beeui_module.pages.links import (
    ALLOWED_PRESERVED_PARAMS,
    add_preserved_params_to_href,
    effective_external_prefix,
    prefix_internal_href,
)
from beeui_module.pages.locale import (
    build_lang_switch_href,
    resolve_localized_text,
)
from beeui_module.pages.locale import (
    resolve_locale as _resolve_locale,
)
from beeui_module.pages.models import (
    BeeUiConfig,
    BeeUiNavigationItem,
    BeeUiPage,
    ComponentConfig,
    LocaleConfig,
)

TABS_VARIANT_CLASSES: dict[str, str] = {
    "default": "nav nav-tabs card-header-tabs",
    "reverse": "nav nav-tabs card-header-tabs flex-row-reverse",
    "fill": "nav nav-tabs card-header-tabs nav-fill",
    "icons": "nav nav-tabs card-header-tabs",
    "fill_icons": "nav nav-tabs card-header-tabs nav-fill",
    "compact_fill_icons": "nav nav-tabs card-header-tabs nav-fill beeui-tabs-compact",
    "dropdown": "nav nav-tabs card-header-tabs",
}
ACCORDION_VARIANT_CLASSES: dict[str, str] = {
    "default": "accordion",
    "flush": "accordion accordion-flush",
    "tabs": "accordion accordion-tabs",
    "inverted": "accordion accordion-inverted",
    "inverted_plus": "accordion accordion-inverted accordion-plus",
    "icons": "accordion",
}
RESERVED_CUSTOM_PAGE_PATHS: frozenset[str] = frozenset(
    {
        "/",
        "/health",
        "/static",
        "/api",
        "/auth",
        "/components",
        "/login",
        "/logout",
    }
)


def resolve_locale(
    request: Request,
    locale_cfg: LocaleConfig,
) -> str:
    return _resolve_locale(request, locale_cfg.default, locale_cfg.available)


def build_console_account(
    request: Request, route_prefix: str, locale: str, *, workspace: bool = False
) -> dict[str, str | None] | None:
    if not isinstance(request, Request):
        return None
    auth = getattr(request.app.state, "beeui_auth_service", None)
    if not (auth and auth.enabled and (auth.profile_enabled or workspace)):
        return None
    session = auth.verify_session(request.cookies.get(auth.cookie_name()))
    if session is None:
        return None
    return {
        "name": auth.display_name(session),
        "role": session.role.value,
        "href": f"{route_prefix}/profile?lang={locale}"
        if auth.profile_enabled
        else None,
    }


def _build_language_switcher(
    request: Request,
    locale_cfg: LocaleConfig,
    route_prefix: str,
    *,
    preserve: frozenset[str] | None = None,
) -> list[dict[str, object]] | None:
    if len(locale_cfg.available) <= 1:
        return None
    current = resolve_locale(request, locale_cfg)
    items: list[dict[str, object]] = []
    for lang in locale_cfg.available:
        items.append(
            {
                "lang": lang,
                "label": lang.upper(),
                "href": build_lang_switch_href(
                    request, lang, route_prefix, preserve=preserve
                ),
                "active": lang == current,
            }
        )
    return items


def register_configured_pages(
    *,
    app: FastAPI,
    templates: Jinja2Templates,
    route_prefix: str,
    ui_config: BeeUiConfig,
    product_title: str,
    product_id: str,
    route_modes: dict[str, str] | None = None,
    excluded_paths: set[str] | None = None,
) -> list[str]:
    registered_routes: list[str] = []
    skipped_paths = excluded_paths or set()

    for page in ui_config.pages:
        if route_modes is not None and route_modes.get(page.path) != "configured":
            continue
        if is_custom_route_reserved_path(page.path):
            continue
        if page.path in skipped_paths:
            continue
        route_path = prefixed_path(route_prefix, page.path)
        registered_routes.append(route_path)

        async def render_page(
            request: Request, _page: BeeUiPage = page
        ) -> HTMLResponse:
            external_prefix = effective_external_prefix(request, route_prefix)
            visibility_resolver = _resolve_navigation_visibility(request)
            theme = build_theme_context(ui_config)
            layout = build_layout_context(ui_config)
            rendered_blocks = resolve_page_blocks(
                placements=_page.blocks,
                registry=ui_config.blocks,
                data_sources=ui_config.data_sources,
            )
            locale = resolve_locale(request, ui_config.locale)

            page_tabs_data = _resolve_page_tabs_data(
                _page,
                request,
                route_prefix=external_prefix,
                locale=locale,
                default_locale=ui_config.locale.default,
            )

            has_charts = any(
                getattr(b, "block_type", None) == "chart" for b in rendered_blocks
            )
            resolved_title = resolve_localized_text(
                _page.title, locale, ui_config.locale.default
            )
            resolved_subtitle = (
                resolve_localized_text(_page.subtitle, locale, ui_config.locale.default)
                if _page.subtitle is not None
                else None
            )

            return templates.TemplateResponse(
                request=request,
                name="page.html",
                context={
                    "route_prefix": external_prefix,
                    "product_title": product_title,
                    "product_id": product_id,
                    "app_title": resolve_localized_text(
                        ui_config.app_title, locale, ui_config.locale.default
                    ),
                    "logo_text": resolve_localized_text(
                        ui_config.logo_text, locale, ui_config.locale.default
                    ),
                    "locale": locale,
                    "available_locales": list(ui_config.locale.available),
                    "locale_cfg": ui_config.locale,
                    "theme": theme,
                    "layout": layout,
                    "page": _page,
                    "page_title": resolved_title,
                    "page_subtitle": resolved_subtitle,
                    "components": build_components_context(ui_config.components),
                    "page_tabs": page_tabs_data,
                    "navigation": build_navigation(
                        route_prefix=external_prefix,
                        navigation=ui_config.navigation,
                        active_path=_page.path,
                        locale=locale,
                        default_locale=ui_config.locale.default,
                        request=request,
                        visibility_resolver=visibility_resolver,
                    ),
                    "shell_classes": build_shell_classes(theme, layout),
                    "rendered_blocks": rendered_blocks,
                    "has_blocks": bool(rendered_blocks),
                    "has_layout": False,
                    "layout_blocks": [],
                    "has_charts": has_charts,
                    "language_switcher": _build_language_switcher(
                        request, ui_config.locale, external_prefix
                    ),
                    "error": None,
                    "status": "ok",
                },
            )

        app.add_api_route(
            route_path, render_page, methods=["GET"], response_class=HTMLResponse
        )

    return registered_routes


NavigationVisibilityResolver = Callable[[Request, str], bool]


def _resolve_navigation_visibility(
    request: Request,
) -> NavigationVisibilityResolver | None:
    return getattr(request.app.state, "beeui_navigation_visibility", None)


def _navigation_item_visible(
    item: BeeUiNavigationItem,
    *,
    request: Request | None,
    visibility_resolver: NavigationVisibilityResolver | None,
) -> bool:
    if visibility_resolver is None:
        return True
    if item.path is None:
        return True
    if request is None:
        return False
    try:
        return bool(visibility_resolver(request, item.path))
    except Exception:
        return False


def build_navigation(
    *,
    route_prefix: str,
    navigation: list[BeeUiNavigationItem],
    active_path: str,
    locale: str = "en",
    default_locale: str = "en",
    request: Request | None = None,
    visibility_resolver: NavigationVisibilityResolver | None = None,
) -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    for item in navigation:
        children = build_navigation(
            route_prefix=route_prefix,
            navigation=item.children,
            active_path=active_path,
            locale=locale,
            default_locale=default_locale,
            request=request,
            visibility_resolver=visibility_resolver,
        )
        if item.children:
            if not children:
                continue
        elif not _navigation_item_visible(
            item,
            request=request,
            visibility_resolver=visibility_resolver,
        ):
            continue
        active = item.path == active_path if item.path is not None else False
        descendant_active = any(
            child["active"] or child["descendant_active"] for child in children
        )
        resolved_title = resolve_localized_text(item.title, locale, default_locale)
        item_path = item.path
        item_href: str | None = None
        if item_path is not None and not item.disabled:
            item_href = prefixed_path(route_prefix, item_path)
            if locale != default_locale:
                item_href = add_preserved_params_to_href(item_href, {"lang": locale})
        items.append(
            {
                "title": resolved_title,
                "path": item_path,
                "href": item_href
                if item_path is not None and not item.disabled
                else None,
                "icon": item.icon,
                "active": active,
                "descendant_active": descendant_active,
                "disabled": item.disabled,
                "children": children,
                "is_group": bool(item.children),
            }
        )
    return items


def build_theme_context(ui_config: BeeUiConfig) -> dict[str, Any]:
    mode = ui_config.theme.mode
    resolved_mode = "light" if mode == "system" else mode
    return {
        "mode": resolved_mode,
        "selection": mode,
        "primary": ui_config.theme.primary,
        "base": ui_config.theme.base,
        "font": ui_config.theme.font,
        "radius": ui_config.theme.radius,
        "density": ui_config.theme.density,
        "mode_class": f"beeui-theme-mode-{resolved_mode}",
        "primary_class": f"beeui-theme-primary-{ui_config.theme.primary}",
        "base_class": f"beeui-theme-base-{ui_config.theme.base}",
        "font_class": f"beeui-theme-font-{ui_config.theme.font}",
        "radius_class": f"beeui-radius-{ui_config.theme.radius}",
        "density_class": f"beeui-density-{ui_config.theme.density}",
    }


def build_layout_context(ui_config: BeeUiConfig) -> dict[str, Any]:
    layout = ui_config.layout
    return {
        "type": layout.type,
        "container": layout.container,
        "container_class": "container-fluid"
        if layout.container == "fluid"
        else "container-xl",
        "type_class": f"beeui-layout-{layout.type}",
        "sidebar_variant": layout.sidebar.variant,
        "sidebar_variant_class": f"beeui-sidebar-variant-{layout.sidebar.variant}",
        "sidebar_collapsed": layout.sidebar.collapsed,
        "sidebar_collapsed_class": "beeui-sidebar-collapsed"
        if layout.sidebar.collapsed
        else "",
        "navbar_enabled": layout.navbar.enabled,
        "navbar_variant": layout.navbar.variant,
        "navbar_variant_class": f"beeui-navbar-variant-{layout.navbar.variant}",
        "navbar_sticky": layout.navbar.sticky,
        "navbar_sticky_class": "beeui-navbar-sticky" if layout.navbar.sticky else "",
    }


def build_shell_classes(theme: dict[str, Any], layout: dict[str, Any]) -> str:
    classes = [
        "layout-vertical",
        layout["type_class"],
        layout["sidebar_variant_class"],
        layout["sidebar_collapsed_class"],
        theme["mode_class"],
        theme["primary_class"],
        theme["base_class"],
        theme["font_class"],
        theme["radius_class"],
        theme["density_class"],
    ]
    if layout["navbar_enabled"]:
        classes.extend(
            [
                layout["navbar_variant_class"],
                layout["navbar_sticky_class"],
            ]
        )
    return " ".join(class_name for class_name in classes if class_name)


def _resolve_page_tabs_data(
    page: BeeUiPage,
    request: Request,
    *,
    route_prefix: str,
    locale: str = "en",
    default_locale: str = "en",
) -> dict[str, Any] | None:
    if page.tabs is None or not page.tabs.items:
        return None

    qp = dict(request.query_params)
    preserved: dict[str, str] = {}

    if locale != default_locale:
        preserved["lang"] = locale

    period = qp.get("period")
    if period:
        preserved["period"] = period

    run_id = qp.get("run_id")
    if run_id:
        preserved["run_id"] = run_id

    search = qp.get("q")
    if search and len(search) <= 128:
        preserved["q"] = search

    items_list = []
    for item in page.tabs.items:
        resolved_title = resolve_localized_text(item.title, locale, default_locale)
        href = prefix_internal_href(route_prefix, item.href)
        if href is not None:
            href = add_preserved_params_to_href(
                href, preserved, allowlist=frozenset({"lang", "period", "run_id", "q"})
            )
        items_list.append(
            {
                "id": item.tab_id,
                "title": resolved_title,
                "href": href,
                "icon": item.icon,
                "disabled": item.disabled,
            }
        )
    enabled_items = [item for item in page.tabs.items if not item.disabled]
    requested_active_id = request.query_params.get(page.tabs.active_param)
    enabled_item_ids = {item.tab_id for item in enabled_items}
    active_id = (
        requested_active_id
        if requested_active_id in enabled_item_ids
        else (enabled_items[0].tab_id if enabled_items else page.tabs.items[0].tab_id)
    )
    return {
        "tab_items": items_list,
        "active_id": active_id,
        "tabs_class": tabs_class_for_variant(page.tabs.variant),
        "active_param": page.tabs.active_param,
        "progressive": page.tabs.progressive,
        "surface": page.tabs.surface,
        "surface_id": page.page_id,
        "show_icons": page.tabs.variant
        in {
            "icons",
            "fill_icons",
            "compact_fill_icons",
        },
        "compact_icons": page.tabs.variant == "compact_fill_icons",
        "locale": locale,
        "default_locale": default_locale,
    }


def tabs_class_for_variant(variant: str) -> str:
    return TABS_VARIANT_CLASSES.get(variant, TABS_VARIANT_CLASSES["default"])


def accordion_class_for_variant(variant: str) -> str:
    return ACCORDION_VARIANT_CLASSES.get(
        variant,
        ACCORDION_VARIANT_CLASSES["default"],
    )


def build_components_context(components: ComponentConfig) -> dict[str, Any]:
    tabs_variant = components.tabs.variant
    accordion_variant = components.accordion.variant
    return {
        "tabs_variant": tabs_variant,
        "tabs_class": tabs_class_for_variant(tabs_variant),
        "accordion_variant": accordion_variant,
        "accordion_class": accordion_class_for_variant(accordion_variant),
        "tabs_variants": TABS_VARIANT_CLASSES,
        "accordion_variants": ACCORDION_VARIANT_CLASSES,
    }


def register_adapter_custom_pages(
    *,
    app: FastAPI,
    templates: Jinja2Templates,
    route_prefix: str,
    ui_config: BeeUiConfig,
    product_title: str,
    product_id: str,
    route_modes: dict[str, str] | None = None,
    excluded_paths: set[str] | None = None,
) -> list[str]:
    registered_routes: list[str] = []
    skipped_paths = excluded_paths or set()

    theme = build_theme_context(ui_config)
    layout = build_layout_context(ui_config)
    shell_classes = build_shell_classes(theme, layout)

    for page in ui_config.pages:
        if route_modes is not None and route_modes.get(page.path) != "adapter":
            continue
        if page.path in skipped_paths:
            continue
        if page.path in RESERVED_CUSTOM_PAGE_PATHS:
            continue
        if is_custom_route_reserved_path(page.path):
            continue
        route_path = prefixed_path(route_prefix, page.path)
        registered_routes.append(route_path)

        async def render_adapter_page(
            request: Request, _page: BeeUiPage = page
        ) -> HTMLResponse:
            adapter = getattr(request.app.state, "beeui_adapter", None)
            visibility_resolver = _resolve_navigation_visibility(request)
            if adapter is None:
                return _render_page_unavailable(
                    request,
                    templates,
                    route_prefix,
                    ui_config,
                    product_title,
                    product_id,
                    _page,
                    error="Adapter is not available",
                    status_code=503,
                )

            method = getattr(adapter, "get_page", None)
            if not callable(method):
                return _render_page_unavailable(
                    request,
                    templates,
                    route_prefix,
                    ui_config,
                    product_title,
                    product_id,
                    _page,
                    error=f"Page {_page.page_id} is unavailable",
                    status_code=503,
                )

            try:
                query = dict(request.query_params)
                if "lang" not in query and len(ui_config.locale.available) > 1:
                    query["lang"] = resolve_locale(request, ui_config.locale)
                from beeui_module.api.envelopes import async_safe_adapter_call

                result = await async_safe_adapter_call(method, _page.page_id, query)
            except Exception:
                return _render_page_unavailable(
                    request,
                    templates,
                    route_prefix,
                    ui_config,
                    product_title,
                    product_id,
                    _page,
                    error=f"Failed to load page {_page.page_id}",
                    status_code=502,
                )

            from beeui_module.adapters.envelopes import (
                AdapterErrorResult,
                AdapterResult,
            )
            from beeui_module.api.envelopes import error_status_code

            if isinstance(result, AdapterErrorResult):
                return _render_page_unavailable(
                    request,
                    templates,
                    route_prefix,
                    ui_config,
                    product_title,
                    product_id,
                    _page,
                    error=redact_adapter_message(
                        result.error.get("message", "Page unavailable")
                    ),
                    status_code=error_status_code(
                        result.error.get("code", "adapter_error")
                    ),
                )

            if not isinstance(result, AdapterResult) or not isinstance(
                result.data, dict
            ):
                return _render_page_unavailable(
                    request,
                    templates,
                    route_prefix,
                    ui_config,
                    product_title,
                    product_id,
                    _page,
                    error=f"Adapter returned malformed payload for page {_page.page_id}",
                    status_code=502,
                )

            payload = redact_value(result.data)
            if not isinstance(payload, dict):
                return _render_page_unavailable(
                    request,
                    templates,
                    route_prefix,
                    ui_config,
                    product_title,
                    product_id,
                    _page,
                    error=f"Adapter returned malformed payload for page {_page.page_id}",
                    status_code=502,
                )

            layout_blocks = render_layout(payload.get("layout"))
            effective_prefix = effective_external_prefix(request, route_prefix)
            resolve_layout_links(
                layout_blocks,
                effective_prefix,
                str(request.url.path),
            )
            has_layout = bool(layout_blocks)
            locale = resolve_locale(request, ui_config.locale)
            workspace_full_bleed = (
                len(layout_blocks) == 1
                and layout_blocks[0]["type"] == "canvas_workspace"
            )
            page_tabs_data = _resolve_page_tabs_data(
                _page,
                request,
                route_prefix=effective_prefix,
                locale=locale,
                default_locale=ui_config.locale.default,
            )

            has_charts = layout_has_charts(layout_blocks)
            has_date_ranges = layout_has_date_ranges(layout_blocks)

            context = {
                "route_prefix": effective_prefix,
                "url_prefix": effective_prefix,
                "product_title": product_title,
                "product_id": product_id,
                "app_title": resolve_localized_text(
                    ui_config.app_title, locale, ui_config.locale.default
                ),
                "logo_text": resolve_localized_text(
                    ui_config.logo_text, locale, ui_config.locale.default
                ),
                "locale": locale,
                "available_locales": list(ui_config.locale.available),
                "locale_cfg": ui_config.locale,
                "theme": theme,
                "layout": layout,
                "page": _page,
                "components": build_components_context(ui_config.components),
                "page_tabs": page_tabs_data,
                "navigation": build_navigation(
                    route_prefix=effective_prefix,
                    navigation=ui_config.navigation,
                    active_path=_page.path,
                    locale=locale,
                    default_locale=ui_config.locale.default,
                    request=request,
                    visibility_resolver=visibility_resolver,
                ),
                "shell_classes": shell_classes,
                "has_layout": has_layout,
                "layout_blocks": layout_blocks,
                "workspace_full_bleed": workspace_full_bleed,
                "has_charts": has_charts,
                "has_date_ranges": has_date_ranges,
                "has_blocks": False,
                "rendered_blocks": [],
                "page_title": resolve_localized_text(
                    _page.title, locale, ui_config.locale.default
                ),
                "page_subtitle": (
                    resolve_localized_text(
                        _page.subtitle, locale, ui_config.locale.default
                    )
                    if _page.subtitle is not None
                    else None
                ),
                "language_switcher": _build_language_switcher(
                    request,
                    ui_config.locale,
                    effective_prefix,
                    preserve=ALLOWED_PRESERVED_PARAMS | {"panel"}
                    if workspace_full_bleed
                    and request.query_params.get("panel")
                    == layout_blocks[0]["active_panel"]
                    else None,
                ),
                "error": None,
                "warnings": [],
                "meta": {},
                "status": "ok",
            }
            return templates.TemplateResponse(
                request=request,
                name="page.html",
                context=context,
                status_code=200,
            )

        app.add_api_route(
            route_path,
            render_adapter_page,
            methods=["GET"],
            response_class=HTMLResponse,
        )

    return registered_routes


def _render_page_unavailable(
    request: Request,
    templates: Jinja2Templates,
    route_prefix: str,
    ui_config: BeeUiConfig,
    product_title: str,
    product_id: str,
    page: BeeUiPage,
    *,
    error: str,
    status_code: int = 503,
) -> HTMLResponse:
    external_prefix = effective_external_prefix(request, route_prefix)
    visibility_resolver = _resolve_navigation_visibility(request)
    theme = build_theme_context(ui_config)
    layout = build_layout_context(ui_config)
    locale = resolve_locale(request, ui_config.locale)
    page_tabs_data = _resolve_page_tabs_data(
        page,
        request,
        route_prefix=external_prefix,
        locale=locale,
        default_locale=ui_config.locale.default,
    )
    context = {
        "route_prefix": external_prefix,
        "product_title": product_title,
        "product_id": product_id,
        "app_title": resolve_localized_text(
            ui_config.app_title, locale, ui_config.locale.default
        ),
        "logo_text": resolve_localized_text(
            ui_config.logo_text, locale, ui_config.locale.default
        ),
        "locale": locale,
        "available_locales": list(ui_config.locale.available),
        "locale_cfg": ui_config.locale,
        "theme": theme,
        "layout": layout,
        "page": page,
        "components": build_components_context(ui_config.components),
        "page_tabs": page_tabs_data,
        "navigation": build_navigation(
            route_prefix=external_prefix,
            navigation=ui_config.navigation,
            active_path=page.path,
            locale=locale,
            default_locale=ui_config.locale.default,
            request=request,
            visibility_resolver=visibility_resolver,
        ),
        "shell_classes": build_shell_classes(theme, layout),
        "has_layout": False,
        "layout_blocks": [],
        "has_charts": False,
        "has_blocks": False,
        "rendered_blocks": [],
        "page_title": resolve_localized_text(
            page.title, locale, ui_config.locale.default
        ),
        "page_subtitle": (
            resolve_localized_text(page.subtitle, locale, ui_config.locale.default)
            if page.subtitle is not None
            else None
        ),
        "language_switcher": _build_language_switcher(
            request, ui_config.locale, external_prefix
        ),
        "error": _translate_adapter_error(error, locale),
        "warnings": [],
        "meta": {},
        "status": "unavailable",
    }
    return templates.TemplateResponse(
        request=request,
        name="page.html",
        context=context,
        status_code=status_code,
    )


def _translate_adapter_error(error: str, locale: str) -> str:
    if locale != "ru":
        return error
    translations = {
        "Adapter is not available": "Адаптер недоступен",
        "Page unavailable": "Страница недоступна",
    }
    for eng, rus in translations.items():
        if error == eng:
            return rus
        if error.startswith("Page ") and error.endswith(" is unavailable"):
            page_id = error[5:-15]
            return f"Страница {page_id} недоступна"
        if error.startswith("Failed to load page "):
            page_id = error[20:]
            return f"Не удалось загрузить страницу {page_id}"
        if error.startswith("Adapter returned malformed payload for page "):
            page_id = error[46:]
            return f"Адаптер вернул повреждённые данные для страницы {page_id}"
    return error


def prefixed_path(route_prefix: str, path: str) -> str:
    if path == "/":
        return route_prefix or "/"
    if route_prefix:
        return f"{route_prefix}{path}"
    return path
