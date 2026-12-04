import re

from beeui_module.pages.links import prefix_internal_href, validate_internal_href

_ID = re.compile(r"[A-Za-z0-9][A-Za-z0-9_.-]{0,127}")
_ACTION = re.compile(r"[a-z][a-z0-9_]{0,63}")


def _string(value, limit):
    if type(value) is not str or len(value) > limit:
        raise ValueError("invalid_terminal_value")
    return value


def render_managed_terminal(raw, width_class):
    context = raw.get("context")
    actions = raw.get("actions")
    sessions = raw.get("tabs")
    history = raw.get("history")
    selected = _string(raw.get("selected", ""), 128)
    if (
        type(context) is not dict
        or len(context) > 8
        or type(actions) is not dict
        or set(actions) != {"create", "execute", "close"}
        or type(sessions) is not list
        or len(sessions) > 8
        or type(history) is not list
        or len(history) > 32
    ):
        raise ValueError("invalid_terminal")
    for key, value in context.items():
        if type(key) is not str or _ACTION.fullmatch(key) is None:
            raise ValueError("invalid_terminal_context")
        _string(value, 512)
    if any(
        type(value) is not str or _ACTION.fullmatch(value) is None
        for value in actions.values()
    ):
        raise ValueError("invalid_terminal_action")
    normalized = []
    for session in sessions:
        identity = _string(session.get("id"), 128)
        href = validate_internal_href(session.get("href"))
        if (
            _ID.fullmatch(identity) is None
            or href is None
            or type(session.get("closed")) is not bool
        ):
            raise ValueError("invalid_terminal_session")
        normalized.append(
            {
                "id": identity,
                "label": _string(session.get("label"), 80),
                "href": href,
                "closed": session["closed"],
            }
        )
    if len({item["id"] for item in normalized}) != len(normalized):
        raise ValueError("invalid_terminal_session")
    if selected and selected not in {item["id"] for item in normalized}:
        raise ValueError("invalid_terminal_session")
    entries = []
    for item in history:
        identity = _string(item.get("id"), 128)
        inspector_id = _string(item.get("inspector_id"), 128)
        href = validate_internal_href(item.get("inspector_href"))
        if (
            _ID.fullmatch(identity) is None
            or _ID.fullmatch(inspector_id) is None
            or href is None
            or item.get("status")
            not in {"interrupted", "running", "completed", "failed", "timeout", "error"}
        ):
            raise ValueError("invalid_terminal_execution")
        exit_code = item.get("exit_code")
        if exit_code is not None and (
            type(exit_code) is not int or not -255 <= exit_code <= 255
        ):
            raise ValueError("invalid_terminal_execution")
        entries.append(
            {
                "id": identity,
                "command": _string(item.get("command"), 1024),
                "status": item["status"],
                "exit_code": exit_code,
                "stdout": _string(item.get("stdout", ""), 8192),
                "stderr": _string(item.get("stderr", ""), 8192),
                "inspector_id": inspector_id,
                "inspector_href": href,
            }
        )
    return {
        "type": "managed_terminal",
        "width_class": width_class,
        "context": context,
        "actions": actions,
        "sessions": normalized,
        "selected": selected,
        "history": entries,
    }


def resolve_terminal_links(block, route_prefix):
    for item in block["sessions"]:
        item["href"] = prefix_internal_href(route_prefix, item["href"])
    for item in block["history"]:
        item["inspector_href"] = prefix_internal_href(
            route_prefix, item["inspector_href"]
        )
