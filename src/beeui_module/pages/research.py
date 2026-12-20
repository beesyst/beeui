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
_KINDS = {
    "group",
    "execution",
    "action",
    "observation",
    "finding",
    "evidence",
    "entity",
}
_ENTITY_TYPES = {
    "domain",
    "host",
    "service",
    "resource",
    "account",
    "profile",
    "finding",
}
_RELATIONS = {
    "service",
    "links_to",
    "authentication",
    "resource",
    "comment",
    "metadata",
    "form",
    "robots",
    "sitemap",
    "supports",
}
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
    for node in _rows(section.get("nodes", []), 25):
        identity = _id(node.get("id"))
        kind = node.get("kind")
        if identity in nodes or type(kind) is not str or kind not in _KINDS:
            raise ValueError
        entity_type = node.get("entity_type")
        severity = node.get("severity")
        evidence_count = node.get("evidence_count")
        evidence_count_truncated = node.get("evidence_count_truncated", False)
        if kind == "entity":
            if (
                type(entity_type) is not str
                or entity_type not in _ENTITY_TYPES
                or type(evidence_count) is not int
                or not 1 <= evidence_count <= 128
                or type(evidence_count_truncated) is not bool
            ):
                raise ValueError
        elif (
            entity_type is not None
            or evidence_count is not None
            or evidence_count_truncated is not False
        ):
            raise ValueError
        if entity_type == "finding":
            if severity is not None and (
                type(severity) is not str or severity not in {"high", "medium", "low"}
            ):
                raise ValueError
        elif severity is not None:
            raise ValueError
        href = _href(node.get("href"))
        resource_state = node.get("resource_state")
        presentation_group_key = node.get("presentation_group_key")
        presentation_group_label = node.get("presentation_group_label")
        if resource_state is not None and (
            kind != "entity"
            or entity_type != "resource"
            or resource_state
            not in {"discovered-only", "HTTP-observed", "owner-confirmed"}
        ):
            raise ValueError
        if presentation_group_key is not None and (
            kind != "entity"
            or entity_type != "resource"
            or type(presentation_group_key) is not str
            or re.fullmatch(r"[0-9a-f]{64}", presentation_group_key) is None
            or type(presentation_group_label) is not str
        ):
            raise ValueError
        if presentation_group_label is not None and presentation_group_key is None:
            raise ValueError
        inspector_href = _href(node.get("inspector_href"))
        inspector_id = node.get("inspector_id")
        if inspector_href is not None:
            if kind != "execution" and not (
                kind == "entity" and entity_type == "finding"
            ):
                raise ValueError
            inspector_id = _id(inspector_id)
        elif inspector_id is not None:
            raise ValueError
        nodes[identity] = {
            "id": identity,
            "kind": kind,
            "label": _text(node.get("label"), 160),
            **(
                {"entity_type": entity_type, "evidence_count": evidence_count}
                | {"evidence_count_truncated": evidence_count_truncated}
                if kind == "entity"
                else {}
            ),
            **{
                field: _text(node[field], 80)
                for field in ("status", "outcome")
                if node.get(field) is not None
            },
            **({"severity": severity} if severity is not None else {}),
            **(
                {"resource_state": resource_state} if resource_state is not None else {}
            ),
            **(
                {
                    "presentation_group_key": presentation_group_key,
                    "presentation_group_label": _text(presentation_group_label, 120),
                }
                if presentation_group_key is not None
                else {}
            ),
            **(
                {"provenance_note": _text(node.get("provenance_note"), 180)}
                if node.get("provenance_note") is not None
                else {}
            ),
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
        evidence_refs = edge.get("evidence_refs")
        evidence_count = edge.get("evidence_count")
        evidence_count_truncated = edge.get("evidence_count_truncated", False)
        if evidence_refs is not None:
            if (
                not isinstance(evidence_refs, list)
                or len(evidence_refs) > 128
                or any(type(ref) is not str for ref in evidence_refs)
                or len(evidence_refs) != len(set(evidence_refs))
            ):
                raise ValueError
            evidence_refs = [_id(ref) for ref in evidence_refs]
            if (
                type(evidence_count) is not int
                or not len(evidence_refs) <= evidence_count <= 128
                or type(evidence_count_truncated) is not bool
                or evidence_count_truncated
                and (evidence_count != 128 or len(evidence_refs) != 128)
                or not evidence_count_truncated
                and evidence_count != len(evidence_refs)
            ):
                raise ValueError
        elif evidence_count is not None or evidence_count_truncated is not False:
            raise ValueError
        if (
            identity in edges
            or identity in nodes
            or source not in nodes
            or target not in nodes
            or edge.get("relation") is not None
            and (
                type(edge.get("relation")) is not str
                or edge["relation"] not in _RELATIONS
            )
        ):
            raise ValueError
        edges[identity] = {
            "id": identity,
            "source": source,
            "target": target,
            "label": _text(edge.get("label"), 128),
            **(
                {"relation": edge["relation"]}
                if edge.get("relation") is not None
                else {}
            ),
            **({"secondary": True} if edge.get("secondary") is True else {}),
            **(
                {
                    "evidence_refs": evidence_refs,
                    "evidence_count": evidence_count,
                    "evidence_count_truncated": evidence_count_truncated,
                }
                if evidence_refs is not None
                else {}
            ),
        }
    result = {
        "nodes": list(nodes.values()),
        "edges": list(edges.values()),
        **({"canvas_key": canvas_key} if canvas_key is not None else {}),
    }
    counts = section.get("counts")
    if counts is not None:
        fields = (
            "node_count",
            "visible_node_count",
            "resource_observation_count",
            "resource_group_count",
            "visible_resource_count",
            "static_resource_count",
            "grouped_resource_count",
            "hidden_resource_count",
            "finding_count",
            "visible_finding_count",
            "observation_count",
        )
        if (
            type(counts) is not dict
            or any(
                type(counts.get(field)) is not int or counts[field] < 0
                for field in fields
            )
            or counts["visible_node_count"] != len(nodes)
            or counts["node_count"] < counts["visible_node_count"]
            or counts["visible_resource_count"]
            != sum(node.get("entity_type") == "resource" for node in nodes.values())
            or counts["visible_finding_count"]
            != sum(node.get("entity_type") == "finding" for node in nodes.values())
            or counts["visible_finding_count"] > counts["finding_count"]
        ):
            raise ValueError("research_graph_counts_inconsistent")
        result["counts"] = {
            **{field: counts[field] for field in fields},
            "resource_href": _href(counts.get("resource_href")),
        }
    return result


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
    except ValueError as error:
        diagnostic_code = (
            str(error)
            if str(error) == "research_graph_counts_inconsistent"
            else "research_section_invalid"
        )
        return {
            **result,
            "state": "rejected",
            "diagnostic_code": diagnostic_code,
        }
