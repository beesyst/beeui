import re
from datetime import datetime
from hashlib import sha256
from urllib.parse import unquote

from beeui_module.pages.links import validate_internal_href

_ID = re.compile(r"[A-Za-z0-9][A-Za-z0-9_.:-]{0,159}")
_TIMESTAMP = re.compile(
    r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}"
    r"(?:\.[0-9]{1,6})?(?:Z|[+-](?:[01][0-9]|2[0-3]):[0-5][0-9])"
)
_KINDS = {"group", "execution", "action", "observation", "finding", "evidence"}
_STATES = {"ready", "incomplete", "unavailable"}
_LEVELS = {"INFO": "blue", "WARNING": "yellow", "ERROR": "red"}


def _text(value, limit, *, multiline=False):
    if type(value) is not str or len(value) > limit or not value.strip():
        raise ValueError
    for char in value:
        if (ord(char) < 32 and not (multiline and char in "\n\t")) or (
            127 <= ord(char) <= 159 or 0xD800 <= ord(char) <= 0xDFFF
        ):
            raise ValueError
    return value


def _id(value):
    if type(value) is not str or _ID.fullmatch(value) is None:
        raise ValueError
    return value


def _href(value):
    if value is None:
        return None
    href = validate_internal_href(_text(value, 2048))
    if href is None or re.search(r"%(?![0-9a-fA-F]{2})", href):
        raise ValueError
    unquote(href, errors="strict")
    return href


def _rows(value, limit):
    if not isinstance(value, list) or len(value) > limit:
        raise ValueError
    for row in value:
        if not isinstance(row, dict):
            raise ValueError
        yield row


def _graph(section):
    canvas_key = section.get("canvas_key")
    if canvas_key is not None and (
        type(canvas_key) is not str or re.fullmatch(r"[0-9a-f]{64}", canvas_key) is None
    ):
        raise ValueError
    nodes = {}
    for node in _rows(section.get("nodes", []), 150):
        identity = _id(node.get("id"))
        kind = node.get("kind")
        if identity in nodes or type(kind) is not str or kind not in _KINDS:
            raise ValueError
        href = _href(node.get("href"))
        inspector_href = _href(node.get("inspector_href"))
        inspector_id = node.get("inspector_id")
        if inspector_href is not None:
            if kind != "execution":
                raise ValueError
            inspector_id = _id(inspector_id)
        elif inspector_id is not None:
            raise ValueError
        nodes[identity] = {
            "id": identity,
            "kind": kind,
            "label": _text(node.get("label"), 160),
            **{
                field: _text(node[field], 80)
                for field in ("status", "outcome")
                if node.get(field) is not None
            },
            "href": href,
            "inspector_href": inspector_href,
            "inspector_id": inspector_id,
        }
        if canvas_key:
            nodes[identity]["position_key"] = sha256(
                f"{canvas_key}:{identity}".encode("ascii")
            ).hexdigest()

    edges = {}
    for edge in _rows(section.get("edges", []), 300):
        identity = _id(edge.get("id"))
        source = _id(edge.get("source"))
        target = _id(edge.get("target"))
        if (
            identity in edges
            or identity in nodes
            or source not in nodes
            or target not in nodes
        ):
            raise ValueError
        edges[identity] = {
            "id": identity,
            "source": source,
            "target": target,
            "label": _text(edge.get("label"), 128),
        }
    return {
        "nodes": list(nodes.values()),
        "edges": list(edges.values()),
        **({"canvas_key": canvas_key} if canvas_key is not None else {}),
    }


def _logs(section):
    entries = []
    for entry in _rows(section.get("entries", []), 64):
        timestamp = _text(entry.get("timestamp"), 40)
        if _TIMESTAMP.fullmatch(timestamp) is None:
            raise ValueError
        datetime.fromisoformat(timestamp)
        level = entry.get("level")
        if type(level) is not str or level not in _LEVELS:
            raise ValueError
        inspector_href = _href(entry.get("inspector_href"))
        inspector_id = entry.get("inspector_id")
        if inspector_href is not None:
            inspector_id = _id(inspector_id)
        elif inspector_id is not None:
            raise ValueError
        entries.append(
            {
                "inspector_href": inspector_href,
                "inspector_id": inspector_id,
                "timestamp": timestamp,
                "level": level,
                "tone": _LEVELS[level],
                "source": _text(entry.get("source"), 128),
                "message": _text(entry.get("message"), 1024, multiline=True),
                "copy": entry.get("copy") is True,
            }
        )
    return {"entries": entries}


def normalize_research_section(section):
    kind = section["kind"]
    result = {"kind": kind, "title": ""}
    try:
        if section.get("title") is not None:
            result["title"] = _text(section["title"], 160)
        state = section.get("state", "ready")
        if type(state) is not str or state not in _STATES:
            raise ValueError
        payload = _graph(section) if kind == "investigation_graph" else _logs(section)
        if state == "unavailable" and any(
            value for key, value in payload.items() if key != "canvas_key"
        ):
            raise ValueError
        return {**result, "state": state, **payload}
    except ValueError:
        return {**result, "state": "rejected"}
