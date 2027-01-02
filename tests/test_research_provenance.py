from pathlib import Path

from beeui_module.pages.research import normalize_research_section


def _graph(edge):
    return {
        "kind": "investigation_graph",
        "nodes": [
            {"id": "resource:one", "kind": "group", "label": "Resource"},
            {"id": "resource:two", "kind": "group", "label": "Target"},
        ],
        "edges": [
            {
                "id": "edge:one",
                "source": "resource:one",
                "target": "resource:two",
                "relation": "links_to",
                "label": "Author",
                **edge,
            }
        ],
    }


def test_graph_edge_preserves_bounded_evidence_provenance():
    edge = {
        "evidence_refs": ["evidence:one", "evidence:two"],
        "evidence_count": 2,
        "evidence_count_truncated": False,
    }

    normalized = normalize_research_section(_graph(edge))

    assert normalized["state"] == "ready"
    assert normalized["edges"][0]["label"] == "Author"
    assert normalized["edges"][0]["evidence_refs"] == edge["evidence_refs"]
    assert normalized["edges"][0]["evidence_count"] == 2


def test_graph_rejects_invalid_or_unbounded_edge_provenance():
    for edge in (
        {"evidence_refs": ["evidence:one", "evidence:one"], "evidence_count": 1},
        {"evidence_refs": ["evidence:one"], "evidence_count": 0},
        {"evidence_refs": ["bad ref"], "evidence_count": 1},
        {
            "evidence_refs": [f"evidence:{i}" for i in range(129)],
            "evidence_count": 128,
            "evidence_count_truncated": True,
        },
    ):
        assert normalize_research_section(_graph(edge))["state"] == "rejected"


def test_graph_preserves_safe_resource_presentation_state():
    resource = {
        "id": "resource:known",
        "kind": "entity",
        "entity_type": "resource",
        "label": "/post · ?postId",
        "evidence_count": 1,
        "resource_state": "discovered-only",
        "presentation_group_key": "a" * 64,
        "presentation_group_label": "/post",
    }
    section = _graph({})
    section["nodes"] = [resource]
    section["edges"] = []

    normalized = normalize_research_section(section)

    assert normalized["state"] == "ready"
    assert normalized["nodes"][0]["resource_state"] == "discovered-only"
    assert normalized["nodes"][0]["presentation_group_key"] == "a" * 64
    assert normalized["nodes"][0]["presentation_group_label"] == "/post"


def test_graph_execution_error_nodes_are_red_without_adding_error_nodes():
    javascript = Path("src/beeui_module/web/static/js/research.js").read_text(
        encoding="utf-8"
    )

    assert "node[kind = 'execution'][status = 'error']" in javascript
    assert "node[kind = 'execution'][status = 'refused']" in javascript
    assert "node[kind = 'execution'][status = 'cancelled']" in javascript
    assert "node[kind = 'execution'][status = 'timeout']" in javascript
    assert "node[kind = 'execution'][status = 'partial']" in javascript
    assert "node[kind = 'execution'][status = 'inconclusive']" in javascript
    assert (
        """.selector("node[kind = 'execution'][status = 'error']").style({ "border-color": "#d63939"""
        in javascript
    )


def test_graph_allows_multiple_observed_resources_in_one_path_group():
    section = _graph({})
    section["nodes"] = [
        {
            "id": "resource:author-one",
            "kind": "entity",
            "entity_type": "resource",
            "label": "/blogs · ?userId",
            "evidence_count": 1,
            "resource_state": "discovered-only",
            "presentation_group_key": "a" * 64,
            "presentation_group_label": "/blogs",
        },
        {
            "id": "resource:author-two",
            "kind": "entity",
            "entity_type": "resource",
            "label": "/blogs · ?userId",
            "evidence_count": 1,
            "resource_state": "discovered-only",
            "presentation_group_key": "a" * 64,
            "presentation_group_label": "/blogs",
        },
    ]
    section["edges"] = []
    section["counts"] = {
        "node_count": 2,
        "visible_node_count": 2,
        "resource_observation_count": 2,
        "resource_group_count": 1,
        "visible_resource_count": 2,
        "static_resource_count": 0,
        "grouped_resource_count": 1,
        "hidden_resource_count": 0,
        "finding_count": 0,
        "visible_finding_count": 0,
        "observation_count": 2,
        "resource_href": "/beescan?run_id=case",
    }

    normalized = normalize_research_section(section)

    assert normalized["state"] == "ready"
    assert normalized["counts"]["visible_resource_count"] == 2
    assert normalized["counts"]["resource_group_count"] == 1


def test_graph_rejection_reports_only_a_bounded_diagnostic_code():
    section = _graph({})
    section["counts"] = {
        "node_count": 2,
        "visible_node_count": 1,
        "resource_observation_count": 0,
        "resource_group_count": 0,
        "visible_resource_count": 0,
        "static_resource_count": 0,
        "grouped_resource_count": 0,
        "hidden_resource_count": 0,
        "finding_count": 0,
        "visible_finding_count": 0,
        "observation_count": 0,
        "resource_href": "/beescan?run_id=private-case-id",
    }

    normalized = normalize_research_section(section)

    assert normalized["state"] == "rejected"
    assert normalized["diagnostic_code"] == "research_graph_counts_inconsistent"
    assert "private-case-id" not in str(normalized)


def test_graph_rejects_unsafe_or_inconsistent_resource_presentation_state():
    for changes in (
        {"resource_state": "owner-guessed"},
        {"presentation_group_key": "x" * 64, "presentation_group_label": "/post"},
        {"presentation_group_label": "/post"},
        {"resource_state": "HTTP-observed", "presentation_group_key": "a" * 64},
    ):
        resource = {
            "id": "resource:known",
            "kind": "entity",
            "entity_type": "resource",
            "label": "/post · ?postId",
            "evidence_count": 1,
            **changes,
        }
        section = _graph({})
        section["nodes"] = [resource]
        section["edges"] = []
        assert normalize_research_section(section)["state"] == "rejected"


def test_graph_passes_only_valid_finding_severity_to_findings():
    finding = {
        "id": "finding:one",
        "kind": "entity",
        "entity_type": "finding",
        "label": "Candidate",
        "severity": "high",
        "evidence_count": 1,
    }
    section = _graph({})
    section["nodes"] = [finding]
    section["edges"] = []

    normalized = normalize_research_section(section)

    assert normalized["state"] == "ready"
    assert normalized["nodes"][0]["severity"] == "high"
    without_severity = dict(finding)
    without_severity.pop("severity")
    section["nodes"] = [without_severity]
    normalized = normalize_research_section(section)
    assert normalized["state"] == "ready"
    assert "severity" not in normalized["nodes"][0]
    for invalid in (
        finding | {"severity": "critical"},
        finding | {"severity": ["high"]},
        finding | {"entity_type": "resource", "severity": "high"},
    ):
        section["nodes"] = [invalid]
        assert normalize_research_section(section)["state"] == "rejected"
