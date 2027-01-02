from __future__ import annotations

import json
import re
from datetime import datetime
from typing import Any

from beeui_module.pages.links import prefix_internal_href, validate_internal_href

_ID = re.compile(r"[A-Za-z][A-Za-z0-9_-]{0,63}")
_EXECUTION_TIME = re.compile(
    r"[0-9]{4}-[0-9]{2}-[0-9]{2}(?:[T ](?:[01][0-9]|2[0-3]):[0-5][0-9]"
    r"(?::[0-5][0-9](?:\.[0-9]{1,6})?)?"
    r"(?:Z|[+-](?:[01][0-9]|2[0-3]):[0-5][0-9])?)?"
)


def _text(value: Any, limit: int = 256) -> str:
    if not isinstance(value, str) or len(value) > limit:
        raise ValueError("Invalid workspace text")
    return value


def _id(value: Any) -> str:
    if not isinstance(value, str) or not _ID.fullmatch(value):
        raise ValueError("Invalid workspace identity")
    return value


def _reference(value: Any) -> str:
    if not isinstance(value, str) or not (
        _ID.fullmatch(value) or re.fullmatch(r"[0-9a-f]{32}", value)
    ):
        raise ValueError("Invalid workspace reference")
    return value


def _items(value: Any, limit: int) -> list[dict]:
    if not isinstance(value, list) or len(value) > limit:
        raise ValueError("Invalid workspace collection")
    if any(not isinstance(item, dict) for item in value):
        raise ValueError("Invalid workspace entry")
    return value


def _link(value: Any) -> str:
    href = validate_internal_href(value)
    if href is None or len(href) > 2048:
        raise ValueError("Invalid workspace link")
    return href


def _execution(value: Any) -> dict:
    if not isinstance(value, dict):
        raise ValueError("Invalid execution")
    tone = value.get("tone", "secondary")
    if tone not in ("secondary", "blue", "green", "yellow", "red"):
        raise ValueError("Invalid execution tone")
    duration = value.get("duration_ms")
    if duration is not None and (
        type(duration) is not int or not 0 <= duration <= 10**12
    ):
        raise ValueError("Invalid execution duration")
    progress = value.get("progress")
    if progress is not None:
        if not isinstance(progress, dict):
            raise ValueError("Invalid execution progress")
        done, total = progress.get("completed"), progress.get("total")
        if (
            done is not None
            and (type(done) is not int or not 0 <= done <= 10**9)
            or total is not None
            and (
                type(total) is not int
                or done is None
                or not 0 <= done <= total <= 10**9
                or total == 0
            )
        ):
            raise ValueError("Invalid execution progress")
        progress_tone = progress.get("tone", "blue")
        if progress_tone not in ("blue", "green", "yellow", "red"):
            raise ValueError("Invalid execution progress tone")
        indeterminate = progress.get("indeterminate", False)
        if type(indeterminate) is not bool or indeterminate and total is not None:
            raise ValueError("Invalid execution progress mode")
        progress = {
            "completed": done,
            "total": total,
            "tone": progress_tone,
            "indeterminate": indeterminate,
        }
    metrics = [
        {"label": _text(row.get("label"), 80), "value": _text(row.get("value"), 80)}
        for row in _items(value.get("metrics", []), 8)
    ]
    href = value.get("inspector_href")
    return {
        **({"kind": _id(value["kind"])} if value.get("kind") else {}),
        **({"run_id": _id(value["run_id"])} if value.get("run_id") else {}),
        **({"profile": _id(value["profile"])} if value.get("profile") else {}),
        "tone": tone,
        "outcome": _text(value.get("outcome", ""), 160),
        "duration_ms": duration,
        "progress": progress,
        "metrics": metrics,
        "inspector_href": _link(href) if href is not None else None,
    }


def normalize_messages(value: Any) -> list[dict]:
    messages = []
    seen = set()
    for item in _items(value, 100):
        identity = _text(item.get("id"), 128)
        if not identity or identity in seen:
            raise ValueError("Invalid message identity")
        seen.add(identity)
        sender = item.get("sender")
        if sender not in ("operator", "host", "assistant"):
            raise ValueError("Invalid message sender")
        timestamp = _text(item.get("timestamp", ""), 40)
        if timestamp:
            datetime.fromisoformat(_text(timestamp, 40))
        messages.append(
            {
                "id": identity,
                "sender": sender,
                "name": _text(item.get("name", "")),
                "text": _text(item.get("text", ""), 4096),
                "timestamp": timestamp,
                "type": _text(item.get("type", ""), 80),
                "details": _text(item.get("details", ""), 4096),
                "details_label": _text(item.get("details_label", "")),
                **({"details_open": True} if item.get("details_open") is True else {}),
                "links": [
                    {"label": _text(link.get("label")), "href": _link(link.get("href"))}
                    for link in _items(item.get("links", []), 8)
                ],
                "status": _text(item.get("status", ""), 80),
                **(
                    {"menu_action": _id(item["menu_action"])}
                    if "menu_action" in item
                    else {}
                ),
                "actions": [
                    _composer(action, controls=False)
                    for action in _items(item.get("actions", []), 3)
                ],
                **(
                    {"source_message_id": _text(item["source_message_id"], 128)}
                    if "source_message_id" in item
                    else {}
                ),
            }
        )
        source = item.get("source")
        if source:
            messages[-1]["source"] = _reference(source)
        if item.get("run_id"):
            messages[-1]["run_id"] = _reference(item["run_id"])
        sequence_revision = item.get("sequence_revision")
        if sequence_revision is not None:
            if (
                type(sequence_revision) is not int
                or not 1 <= sequence_revision <= 10**9
            ):
                raise ValueError("Invalid message sequence revision")
            messages[-1]["sequence_revision"] = sequence_revision
        kind = item.get("kind")
        if kind in ("execution", "result"):
            if not messages[-1]["name"] or not messages[-1]["status"]:
                raise ValueError("Missing execution label")
            if timestamp and not _EXECUTION_TIME.fullmatch(timestamp):
                raise ValueError("Invalid execution timestamp")
            card = _execution(item.get(kind))
            terminal = item.get("terminal", kind == "result")
            if (
                type(terminal) is not bool
                or terminal
                and card["progress"]
                and card["progress"]["indeterminate"]
            ):
                raise ValueError("Invalid execution terminal progress")
            if kind == "result":
                if card["progress"] is None or card["inspector_href"] is not None:
                    raise ValueError("Result cards require a details link")
                card["href"] = _link(item["result"].get("href"))
            messages[-1].update({"kind": kind, kind: card})
            messages[-1]["terminal"] = terminal
        elif item.get("kind") not in (None, "text"):
            raise ValueError("Invalid message kind")
    if sum(len(item["text"]) + len(item["details"]) for item in messages) > 32768:
        raise ValueError("Workspace message limit")
    return messages


def normalize_context(value: Any) -> dict | None:
    if value is None:
        return None
    if not isinstance(value, dict):
        raise ValueError("Invalid workspace context")
    sections = []
    identities = set()
    total = 0
    count = 0
    for section in _items(value.get("sections"), 8):
        identity = _id(section.get("id"))
        if identity in identities:
            raise ValueError("Duplicate context section")
        identities.add(identity)
        items = []
        seen = set()
        title = _text(section.get("title"))
        inline = section.get("inline", False)
        if type(inline) is not bool:
            raise ValueError("Invalid context layout")
        total += len(title)
        for item in _items(section.get("items"), 64):
            key = _text(item.get("id"), 128)
            if not key or key in seen:
                raise ValueError("Invalid context identity")
            seen.add(key)
            entry: dict[str, Any] = {
                "id": key,
                "label": _text(item.get("label", "")),
                "value": _text(item.get("value", ""), 4096),
                "detail": _text(item.get("detail", ""), 4096),
            }
            if item.get("href") is not None:
                entry["href"] = _link(item["href"])
            if item.get("tone") is not None:
                if item["tone"] not in ("red", "yellow", "blue", "green", "secondary"):
                    raise ValueError("Invalid context tone")
                entry["tone"] = item["tone"]
            focus_primary = item.get("focus_primary", False)
            if type(focus_primary) is not bool or (
                focus_primary and ("href" in entry or entry["detail"])
            ):
                raise ValueError("Invalid context composer focus")
            if focus_primary:
                entry["focus_primary"] = True
            total += sum(len(entry[k]) for k in ("label", "value", "detail"))
            count += 1
            items.append(entry)
        section_data = {"id": identity, "title": title, "items": items}
        if inline:
            section_data["inline"] = True
        sections.append(section_data)
    if total > 32768 or count > 128:
        raise ValueError("Workspace context limit")
    return {"title": _text(value.get("title", "")), "sections": sections}


def _composer(value: Any, *, controls: bool = True) -> dict:
    if not isinstance(value, dict):
        raise ValueError("Invalid composer")
    args = value.get("args", {})
    if not isinstance(args, dict) or len(args) > 10:
        raise ValueError("Invalid composer arguments")
    args = {_id(key): _text(item, 4096) for key, item in args.items()}
    fields = []
    names = set()
    for item in _items(value.get("fields", []), 8):
        name = _id(item.get("name"))
        kind = item.get("type")
        if (
            name in names
            or name in args
            or kind
            not in {
                "text",
                "url",
                "textarea",
                "select",
                "target",
                "segmented",
                "secret",
            }
        ):
            raise ValueError("Invalid composer field")
        names.add(name)
        maximum = item.get("max_length", 256)
        if type(maximum) is not int or not 1 <= maximum <= 4096:
            raise ValueError("Invalid composer field bound")
        field = {
            "name": name,
            "type": kind,
            "label": _text(item.get("label", name)),
            "value": "" if kind == "secret" else _text(item.get("value", ""), maximum),
            "max_length": maximum,
            "required": item.get("required") is True,
            "readonly": item.get("readonly") is True,
            "placement": item.get("placement", "inline"),
        }
        widget = item.get("widget", "native")
        if (
            widget not in {"native", "dropdown"}
            or widget == "dropdown"
            and kind != "select"
        ):
            raise ValueError("Invalid composer widget")
        field["widget"] = widget
        if "inherit" in item:
            if (
                type(item["inherit"]) is not bool
                or item["inherit"]
                and kind == "secret"
            ):
                raise ValueError("Invalid inherited field")
            if item["inherit"]:
                field["inherit"] = True
        if field["placement"] not in {"inline", "settings"}:
            raise ValueError("Invalid field placement")
        if kind in {"select", "segmented"}:
            field["options"] = [
                {
                    "value": _text(option.get("value")),
                    "label": _text(option.get("label")),
                }
                for option in _items(item.get("options"), 20)
            ]
            if not field["options"] or field["value"] not in {
                o["value"] for o in field["options"]
            }:
                raise ValueError("Invalid composer selection")
        protocols = item.get("protocols", [])
        if (
            not isinstance(protocols, list)
            or len(protocols) > 4
            or any(
                not isinstance(protocol, str)
                or re.fullmatch(r"[a-z][a-z0-9+.-]{0,15}", protocol) is None
                for protocol in protocols
            )
            or type(item.get("origin_only", False)) is not bool
        ):
            raise ValueError("Invalid target presentation constraint")
        field.update(
            protocols=protocols,
            origin_only=item.get("origin_only", False),
            invalid_message=_text(item.get("invalid_message", "")),
        )
        visible_when = item.get("visible_when")
        if visible_when is not None:
            if (
                not isinstance(visible_when, dict)
                or not visible_when
                or len(visible_when) > 4
                or any(
                    _id(key) not in names
                    or not isinstance(options, list)
                    or not 1 <= len(options) <= 8
                    or any(type(option) is not str or not option for option in options)
                    for key, options in visible_when.items()
                )
            ):
                raise ValueError("Invalid field visibility")
            field["visible_when"] = {
                _id(key): list(options) for key, options in visible_when.items()
            }
        fields.append(field)
    navigate = value.get("navigate")
    if navigate is not None:
        if not isinstance(navigate, dict):
            raise ValueError("Invalid result navigation")
        navigate = {
            "href": _link(navigate.get("href")),
            "param": _id(navigate.get("param")),
            "result_key": _id(navigate.get("result_key")),
        }
    variant = value.get("variant", "form")
    if variant not in {"form", "compact"}:
        raise ValueError("Invalid composer variant")
    if type(value.get("sensitive", False)) is not bool:
        raise ValueError("Invalid composer sensitivity")
    result_field = value.get("result_field")
    canvas_safe = value.get("canvas_safe")
    action_id = value.get("action_id")
    if action_id == "beescan_sqli_approval" and (
        set(args) != {"case_id", "run_id", "decision", "revision", "nonce"}
        or value.get("fields", []) != []
        or args["decision"] not in {"approve", "reject"}
        or _ID.fullmatch(args["case_id"]) is None
        or _ID.fullmatch(args["run_id"]) is None
        or re.fullmatch(r"[0-9]{1,20}", args["revision"]) is None
        or not args["nonce"]
        or canvas_safe is not True
        or result_field is not None
        or navigate is not None
    ):
        raise ValueError("Invalid SQLi approval action")
    if result_field is not None and (
        action_id != "beescan_idor_result_reveal"
        or result_field != "api_key"
        or canvas_safe is not True
    ):
        raise ValueError("Invalid one-time result action")
    if canvas_safe is not None and (
        type(canvas_safe) is not bool
        or canvas_safe is not True
        or action_id
        not in {
            "beescan_idor_result_reveal",
            "beescan_investigate",
            "beescan_sqli_approval",
        }
    ):
        raise ValueError("Invalid canvas-safe action")
    menu = value.get("menu") if controls else None
    if menu is not None:
        if not isinstance(menu, dict):
            raise ValueError("Invalid composer menu")
        items = menu.get("items")
        if not isinstance(items, list) or not 1 <= len(items) <= 6:
            raise ValueError("Invalid menu items")
        normalized = []
        identities = set()
        for item in items:
            if isinstance(item, str):
                normalized.append(_text(item))
                continue
            if not isinstance(item, dict):
                raise ValueError("Invalid menu entry")
            identity = _id(item.get("id"))
            if identity in identities or item.get("kind") not in {
                "form",
                "action",
                "file",
            }:
                raise ValueError("Invalid menu action")
            identities.add(identity)
            action = _composer(item.get("action"), controls=False)
            if any(
                field["type"] not in {"text", "url", "textarea", "select", "secret"}
                for field in action["fields"]
            ):
                raise ValueError("Unsupported contextual field")
            if item["kind"] in {"action", "file"} and action["fields"]:
                raise ValueError("Unexpected menu fields")
            normalized.append(
                {
                    "id": identity,
                    "label": _text(item.get("label")),
                    "kind": item["kind"],
                    "action": action,
                }
            )
        menu = {"label": _text(menu.get("label")), "items": normalized}
    chips = []
    seen = set()
    for item in _items(value.get("chips", []) if controls else [], 32):
        identity = _id(item.get("id"))
        if identity in seen:
            raise ValueError("Duplicate context chip")
        seen.add(identity)
        chips.append(
            {
                "id": identity,
                "label": _text(item.get("label")),
                "edit": _composer(item["edit"], controls=False)
                if item.get("edit")
                else None,
                "remove": _composer(item["remove"], controls=False)
                if item.get("remove")
                else None,
            }
        )
    primary = value.get("primary") if controls else None
    if primary is not None:
        primary = _composer(primary, controls=False)
    hints = None
    hint_state = value.get("hint_state")
    if controls and "hints" in value:
        if hint_state not in {
            "empty",
            "discovery",
            "login_required",
            "login_refused",
            "authenticated",
            "partial",
            "finding_available",
        }:
            raise ValueError("Invalid canvas hint state")
        hints = []
        for item in _items(value.get("hints"), 3):
            kind = item.get("kind")
            label = _text(item.get("label"), 80)
            if not label.strip():
                raise ValueError("Invalid canvas hint")
            if kind == "chat":
                message = _text(item.get("message"), 256)
                hints.append({"kind": kind, "label": label, "message": message})
            elif kind == "panel" and item.get("panel") in {
                "overview",
                "network",
                "results",
                "terminal",
            }:
                hints.append({"kind": kind, "label": label, "panel": item["panel"]})
            else:
                raise ValueError("Invalid canvas hint action")
    return {
        "variant": variant,
        "submit_on_enter": value.get("submit_on_enter") is True,
        "sensitive": value.get("sensitive", False),
        "redact_pending": value.get("redact_pending") is True,
        "menu": menu,
        "chips": chips,
        "primary": primary,
        "action_id": _id(value.get("action_id")),
        "args": args,
        "fields": fields,
        "disabled": value.get("disabled") is not False,
        "label": _text(value.get("label", "")),
        "hint": _text(value.get("hint", ""), 1024),
        "navigate": navigate,
        "redirect": _link(value["redirect"])
        if value.get("redirect") is not None
        else None,
        "confirmation": _text(value.get("confirmation", ""), 1024),
        "settings_label": _text(value.get("settings_label", "")),
        **(
            {"sync_href": _link(value["sync_href"])}
            if controls and value.get("sync_href") is not None
            else {}
        ),
        **({"hint_state": hint_state, "hints": hints} if hints is not None else {}),
        **(
            {"result_field": result_field, "canvas_safe": True}
            if result_field is not None
            else {"canvas_safe": True}
            if canvas_safe is True
            else {}
        ),
    }


def render_chat_workspace(raw: dict, width_class: str) -> dict:
    history = []
    seen = set()
    for item in _items(raw.get("history", []), 25):
        identity = _text(item.get("id"), 128)
        if not identity or identity in seen:
            raise ValueError("Invalid conversation identity")
        seen.add(identity)
        history.append(
            {
                "id": identity,
                "title": _text(item.get("title"), 4096),
                "href": _link(item.get("href")),
                "active": item.get("active") is True,
                "status": _text(item.get("status", ""), 80),
                "actions": [
                    _composer(action, controls=False)
                    for action in _items(item.get("actions", []), 2)
                ],
            }
        )
    refresh = raw.get("refresh")
    if refresh is not None:
        if not isinstance(refresh, dict):
            raise ValueError("Invalid workspace refresh")
        interval = refresh.get("interval_ms", 3000)
        attempts = refresh.get("max_attempts", 300)
        if type(interval) is not int or not 1000 <= interval <= 30000:
            raise ValueError("Invalid refresh interval")
        if type(attempts) is not int or not 1 <= attempts <= 300:
            raise ValueError("Invalid refresh bound")
        refresh = {
            "href": _link(refresh.get("href")),
            "interval_ms": interval,
            "max_attempts": attempts,
        }
    message_pagination = raw.get("message_pagination")
    if message_pagination is not None:
        if not isinstance(message_pagination, dict):
            raise ValueError("Invalid message pagination")
        links = []
        for item in _items(message_pagination.get("links", []), 4):
            links.append(
                {"label": _text(item.get("label"), 80), "href": _link(item.get("href"))}
            )
        message_pagination = {
            "label": _text(message_pagination.get("label"), 128),
            "load_label": _text(message_pagination.get("load_label"), 80),
            "status": _text(message_pagination.get("status"), 80),
            "links": links,
        }
    message_pagination_bootstrap = (
        {
            "label": message_pagination["label"],
            "load_label": message_pagination["load_label"],
            "status": "",
            "links": [
                {"label": "", "href": item["href"]}
                for item in message_pagination["links"]
            ],
        }
        if message_pagination is not None
        else None
    )
    labels = raw.get("labels", {})
    if not isinstance(labels, dict):
        raise ValueError("Invalid workspace labels")
    search = raw.get("search")
    if search is not None:
        if not isinstance(search, dict):
            raise ValueError("Invalid workspace search")
        hidden = search.get("hidden", {})
        if not isinstance(hidden, dict) or len(hidden) > 4:
            raise ValueError("Invalid search arguments")
        search = {
            "href": _link(search.get("href")),
            "name": _id(search.get("name")),
            "value": _text(search.get("value", ""), 128),
            "hidden": {_id(k): _text(v, 128) for k, v in hidden.items()},
        }
    message_style = raw.get("message_style", "standard")
    if message_style not in {"standard", "conversation"}:
        raise ValueError("Invalid message presentation")
    message_count = raw.get("message_count", len(raw.get("messages", [])))
    if type(message_count) is not int or not 0 <= message_count <= 1000000:
        raise ValueError("Invalid message count")
    errors = raw.get("errors", {})
    if not isinstance(errors, dict) or len(errors) > 17:
        raise ValueError("Invalid workspace errors")
    errors = {_id(key): _text(value, 512) for key, value in errors.items()}
    result = {
        "type": "chat_workspace",
        "width_class": width_class,
        "id": _id(raw.get("id")),
        "title": _text(raw.get("title", "")),
        "state": _text(raw.get("state", ""), 80),
        "message_style": message_style,
        "errors": errors,
        "history": history,
        "messages": normalize_messages(raw.get("messages", [])),
        "message_count": message_count,
        "empty_message": _text(raw.get("empty_message", ""), 1024),
        "history_notice": _text(raw.get("history_notice", ""), 1024),
        "labels": {
            key: _text(labels.get(key, ""))
            for key in (
                "history",
                "new",
                "search",
                "failed",
                "read_failed",
                "pending",
                "result_failed",
                "open_full_page",
                "conversation",
                "context",
                "close",
            )
        },
        "new_href": _link(raw.get("new_href")),
        "search": search,
        "context": normalize_context(raw.get("context")),
        "composer": _composer(raw.get("composer")),
        "refresh": refresh,
        "message_pagination": message_pagination,
        "message_pagination_bootstrap": message_pagination_bootstrap,
    }

    if len(json.dumps(result).encode()) > 131072:
        raise ValueError("Workspace payload limit")
    return result


def resolve_chat_links(block: dict, prefix: str) -> None:
    for item in block["history"]:
        item["href"] = prefix_internal_href(prefix, item["href"])
    block["new_href"] = prefix_internal_href(prefix, block["new_href"])
    if block["message_pagination"]:
        for link in block["message_pagination"]["links"]:
            link["href"] = prefix_internal_href(prefix, link["href"])
    for value in (block["refresh"], block["search"], block["composer"]["navigate"]):
        if value:
            value["href"] = prefix_internal_href(prefix, value["href"])

    def resolve_action(action):
        if action and action["redirect"]:
            action["redirect"] = prefix_internal_href(prefix, action["redirect"])
        if action and action["navigate"]:
            action["navigate"]["href"] = prefix_internal_href(
                prefix, action["navigate"]["href"]
            )

    for item in block["history"]:
        for action in item["actions"]:
            resolve_action(action)
    for message in block["messages"]:
        if message.get("result"):
            result = message["result"]
            result["href"] = prefix_internal_href(prefix, result["href"])
        execution = message.get("execution")
        if execution and execution["inspector_href"]:
            execution["inspector_href"] = prefix_internal_href(
                prefix, execution["inspector_href"]
            )
        for action in message["actions"]:
            resolve_action(action)
        for link in message["links"]:
            link["href"] = prefix_internal_href(prefix, link["href"])
    resolve_action(block["composer"])
    if block["context"]:
        for section in block["context"]["sections"]:
            for item in section["items"]:
                if item.get("href"):
                    item["href"] = prefix_internal_href(prefix, item["href"])
    composer = block["composer"]
    resolve_action(composer["primary"])
    if composer["menu"]:
        for item in composer["menu"]["items"]:
            if isinstance(item, dict):
                resolve_action(item["action"])
    for chip in composer["chips"]:
        resolve_action(chip["edit"])
        resolve_action(chip["remove"])
