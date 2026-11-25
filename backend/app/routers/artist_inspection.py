from __future__ import annotations

from collections import Counter, defaultdict
from dataclasses import dataclass
import re
from typing import Any, Literal

from fastapi import APIRouter, HTTPException, Query
from neo4j import Query as Neo4jQuery

from app.db import get_driver
from app.ml.utils import json_safe
from app.schemas.artist import ArtistInspectionResponse, RelationshipPage
from app.services.relationship_browser import fetch_relationship_page
from app.services.artist_context import (
    fetch_artist_exhibitions,
    fetch_created_items,
    fetch_exhibited_artworks,
)


router = APIRouter(
    prefix="/artist-inspection",
    tags=["Artist Inspection"],
)


YEAR_PATTERN = re.compile(r"(?<!\d)(1[5-9]\d{2}|20\d{2})(?!\d)")

DATE_PROPERTY_KEYS = (
    "year",
    "start_year",
    "startYear",
    "date",
    "startdate",
    "startDate",
    "opening_date",
    "openingDate",
    "begin",
    "from",
)


@dataclass(frozen=True)
class GraphNode:
    key: str
    entity_id: str
    node_type: str
    label: str
    depth: int
    properties: dict[str, Any]

    def as_dict(self) -> dict[str, Any]:
        return {
            "key": self.key,
            "entity_id": self.entity_id,
            "type": self.node_type,
            "label": self.label,
            "depth": self.depth,
            "properties": json_safe(self.properties),
        }


def _clean_text(value: Any) -> str:
    if value is None:
        return ""

    text = str(value).strip()
    if text.lower() in {"", "none", "null", "nan", "undefined"}:
        return ""

    return text


def _entity_id(
        element_id: str,
        properties: dict[str, Any],
) -> str:
    return _clean_text(properties.get("id")) or element_id


def _node_type(labels: list[str] | None) -> str:
    if not labels:
        return "Entity"

    return labels[0]


def _node_label(
        node_type: str,
        properties: dict[str, Any],
        fallback: str,
) -> str:
    preferred_keys_by_type = {
        "Artist": (
            "sortname",
            "display_name",
            "name",
            "fullname",
            "firstname",
        ),
        "Exhibition": (
            "title",
            "name",
        ),
        "Group": (
            "name",
            "title",
        ),
        "Location": (
            "name",
            "label",
        ),
        "Venue": (
            "name",
            "title",
        ),
        "Organizer": (
            "name",
            "title",
        ),
    }

    candidate_keys = preferred_keys_by_type.get(
        node_type,
        (
            "name",
            "title",
            "sortname",
            "label",
        ),
    )

    for key in candidate_keys:
        value = _clean_text(properties.get(key))
        if value:
            return value

    first_name = _clean_text(properties.get("firstname"))
    last_name = _clean_text(properties.get("lastname"))
    full_name = " ".join(
        part
        for part in (first_name, last_name)
        if part
    ).strip()

    return full_name or fallback


def _graph_node(
        element_id: str,
        labels: list[str] | None,
        properties: dict[str, Any] | None,
        depth: int,
) -> GraphNode:
    safe_properties = dict(properties or {})
    node_type = _node_type(labels)
    entity_id = _entity_id(
        element_id,
        safe_properties,
    )

    return GraphNode(
        key=element_id,
        entity_id=entity_id,
        node_type=node_type,
        label=_node_label(
            node_type,
            safe_properties,
            f"Unnamed {node_type}",
        ),
        depth=depth,
        properties=safe_properties,
    )


def _extract_year(properties: dict[str, Any]) -> int | None:
    for key in DATE_PROPERTY_KEYS:
        value = properties.get(key)
        if value is None:
            continue

        if isinstance(value, (int, float)):
            year = int(value)
            if 1500 <= year <= 2099:
                return year

        match = YEAR_PATTERN.search(str(value))
        if match:
            return int(match.group(1))

    return None


def _fetch_artist(
        artist_id: str,
) -> tuple[GraphNode, dict[str, Any]]:
    query = """
    MATCH (artist:Artist)
    WHERE toString(artist.id) = $artist_id
    RETURN
        elementId(artist) AS element_id,
        labels(artist) AS labels,
        properties(artist) AS properties
    """

    with get_driver().session() as session:
        record = session.run(
            query,
            artist_id=artist_id,
        ).single()

    if record is None:
        raise HTTPException(
            status_code=404,
            detail="Artist not found",
        )

    properties = dict(record["properties"] or {})
    node = _graph_node(
        str(record["element_id"]),
        list(record["labels"] or []),
        properties,
        0,
    )

    return node, properties


def _fetch_first_hop(artist_element_id: str, limit: int) -> list[dict[str, Any]]:
    # Budget distinct neighbours per type so parallel edges do not exhaust a category.
    query = """
    MATCH (artist) WHERE elementId(artist) = $artist_element_id
    MATCH (artist)--(neighbor) WHERE neighbor <> artist
    WITH DISTINCT artist, neighbor
    ORDER BY labels(neighbor)[0],
        coalesce(neighbor.sortname, neighbor.name, neighbor.title, toString(neighbor.id), elementId(neighbor)), elementId(neighbor)
    WITH artist, labels(neighbor)[0] AS node_type, collect(neighbor)[0..$limit] AS neighbors
    UNWIND neighbors AS neighbor
    RETURN elementId(artist) AS source_key, elementId(neighbor) AS target_key,
        labels(neighbor) AS target_labels, properties(neighbor) AS target_properties
    ORDER BY node_type, coalesce(neighbor.sortname, neighbor.name, neighbor.title, toString(neighbor.id)), target_key
    """
    with get_driver().session(default_access_mode="READ") as session:
        return [dict(row) for row in session.run(Neo4jQuery(query, timeout=30), artist_element_id=artist_element_id, limit=limit)]


def _fetch_second_hop(artist_element_id: str, middle_element_ids: list[str], limit: int) -> list[dict[str, Any]]:
    if not middle_element_ids or limit <= 0:
        return []
    query = """
    UNWIND $middle_element_ids AS middle_element_id
    MATCH (middle) WHERE elementId(middle) = middle_element_id
    CALL {
        WITH middle
        MATCH (middle)--(neighbor)
        WITH DISTINCT neighbor
        WHERE elementId(neighbor) <> $artist_element_id AND NOT elementId(neighbor) IN $direct_keys
        WITH neighbor
        ORDER BY labels(neighbor)[0],
            coalesce(neighbor.sortname, neighbor.name, neighbor.title, toString(neighbor.id), elementId(neighbor)), elementId(neighbor)
        WITH labels(neighbor)[0] AS node_type, collect(neighbor)[0..$per_type_limit] AS neighbors
        UNWIND neighbors AS neighbor
        RETURN neighbor
    }
    RETURN elementId(middle) AS source_key, elementId(neighbor) AS target_key,
        labels(neighbor) AS target_labels, properties(neighbor) AS target_properties
    ORDER BY source_key, labels(neighbor)[0],
        coalesce(neighbor.sortname, neighbor.name, neighbor.title, toString(neighbor.id)), target_key
    """
    with get_driver().session(default_access_mode="READ") as session:
        direct_keys = session.run(Neo4jQuery("""
            MATCH (root)--(neighbor) WHERE elementId(root) = $key
            RETURN collect(DISTINCT elementId(neighbor)) AS keys
            """, timeout=30), key=artist_element_id).single()["keys"]
        return [dict(row) for row in session.run(Neo4jQuery(query, timeout=45),
            artist_element_id=artist_element_id, middle_element_ids=middle_element_ids, direct_keys=direct_keys,
            per_type_limit=max(2, min(12, 2 * (limit // len(middle_element_ids) + 1))))]


def _fetch_timeline(
        artist_id: str,
) -> dict[str, Any]:
    query = """
    MATCH (artist:Artist)-[:EXHIBITED_AT]-(exhibition:Exhibition)
    WHERE toString(artist.id) = $artist_id
    OPTIONAL MATCH (exhibition)-[:TOOK_PLACE_AT]-(location:Location)
    RETURN
        elementId(exhibition) AS exhibition_key,
        properties(exhibition) AS exhibition_properties,
        [
            location_item IN collect(DISTINCT CASE
                WHEN location IS NULL THEN null
                ELSE {
                    id: coalesce(toString(location.id), elementId(location)),
                    name: coalesce(
                        location.name,
                        location.label,
                        "Unknown location"
                    )
                }
            END)
            WHERE location_item IS NOT NULL
        ][0..5] AS locations
    LIMIT 3000
    """

    with get_driver().session() as session:
        records = list(
            session.run(
                query,
                artist_id=artist_id,
            )
        )

    activities_by_year: dict[int, list[dict[str, Any]]] = defaultdict(list)
    undated_count = 0

    for record in records:
        properties = dict(
            record["exhibition_properties"]
            or {}
        )
        year = _extract_year(properties)
        exhibition_key = str(record["exhibition_key"])
        exhibition_id = _entity_id(
            exhibition_key,
            properties,
        )
        label = _node_label(
            "Exhibition",
            properties,
            "Untitled exhibition",
        )

        activity = {
            "id": exhibition_id,
            "label": label,
            "type": "Exhibition",
            "locations": json_safe(
                record["locations"]
                or []
            ),
        }

        if year is None:
            undated_count += 1
            continue

        activities_by_year[year].append(activity)

    years = [
        {
            "year": year,
            "count": len(activities),
            "activities": activities[:12],
        }
        for year, activities in sorted(
            activities_by_year.items()
        )
    ]

    return {
        "years": years,
        "undated_count": undated_count,
        "year_min": years[0]["year"] if years else None,
        "year_max": years[-1]["year"] if years else None,
        "activity_type": "Exhibition",
    }


def _fetch_items(
        artist_element_id: str,
) -> tuple[list[dict[str, Any]], str | None]:
    with get_driver().session() as session:
        items, _, note = fetch_created_items(
            session,
            artist_element_id,
        )

    return items, note


def _fetch_exhibited_artworks(
        artist_element_id: str,
) -> tuple[list[dict[str, Any]], str | None]:
    with get_driver().session() as session:
        return fetch_exhibited_artworks(
            session,
            artist_element_id,
        )


def _balanced_rows(rows: list[dict[str, Any]], limit: int) -> list[dict[str, Any]]:
    if limit <= 0 or not rows:
        return []
    buckets = defaultdict(list)
    for row in rows:
        labels = row.get("target_labels") or ["Entity"]
        buckets[(str(row.get("source_key", "")), labels[0])].append(row)
    selected, seen = [], set()
    ordered = sorted(buckets)
    for position in range(max(len(bucket) for bucket in buckets.values())):
        for key in ordered:
            if position >= len(buckets[key]):
                continue
            row = buckets[key][position]
            target = str(row["target_key"])
            if target not in seen:
                seen.add(target)
                selected.append(row)
                if len(selected) >= limit:
                    return selected
    return selected


def _build_ego_graph(root: GraphNode, depth: int, limit: int) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    first_budget = limit - 1 if depth == 1 else min(160, max(20, (limit - 1) // 2))
    first = _balanced_rows(_fetch_first_hop(root.key, first_budget), first_budget)
    second_budget = limit - 1 - len(first)
    second = _balanced_rows(_fetch_second_hop(root.key, [str(row["target_key"]) for row in first], second_budget), second_budget) if depth == 2 else []
    nodes = {root.key: root}
    for node_depth, rows in ((1, first), (2, second)):
        for row in rows:
            key = str(row["target_key"])
            if key not in nodes:
                nodes[key] = _graph_node(key, row["target_labels"], row["target_properties"], node_depth)
    # Merge only parallel edges with the same type and direction.
    query = """
    UNWIND $keys AS source_key
    MATCH (source) WHERE elementId(source) = source_key
    MATCH (source)-[relationship]->(target) WHERE elementId(target) IN $keys
    RETURN elementId(source) AS source, elementId(target) AS target,
        type(relationship) AS relation, count(*) AS count
    ORDER BY source, target, relation
    """
    with get_driver().session(default_access_mode="READ") as session:
        links = [dict(row) for row in session.run(Neo4jQuery(query, timeout=45), keys=list(nodes))]
    for link in links:
        link["depth"] = max(nodes[link["source"]].depth, nodes[link["target"]].depth)
    return [node.as_dict() for node in sorted(nodes.values(), key=lambda n: (n.depth, n.node_type, n.label.casefold()))], links


def _ego_coverage(root_key: str, limit: int) -> dict[str, Any]:
    query = """
    MATCH (root) WHERE elementId(root) = $key
    MATCH (root)-[relationship]-(neighbor) WHERE neighbor <> root
    RETURN labels(neighbor)[0] AS type, count(DISTINCT neighbor) AS count,
        count(relationship) AS relationship_count ORDER BY type
    """
    with get_driver().session(default_access_mode="READ") as session:
        rows = [dict(row) for row in session.run(Neo4jQuery(query, timeout=30), key=root_key)]
    return {"node_limit": limit, "direct_neighbor_count": sum(row["count"] for row in rows),
        "direct_relationship_count": sum(row["relationship_count"] for row in rows),
        "direct_neighbor_type_counts": [{"type":row["type"], "count":row["count"]} for row in rows]}


def _top_connections(
        nodes: list[dict[str, Any]],
        links: list[dict[str, Any]],
        root_key: str,
) -> list[dict[str, Any]]:
    degree = Counter()
    relation_sets: dict[str, set[str]] = defaultdict(set)

    for link in links:
        source = str(link["source"])
        target = str(link["target"])
        relation = str(link["relation"])

        degree[source] += int(link.get("count", 1))
        degree[target] += int(link.get("count", 1))
        relation_sets[source].add(relation)
        relation_sets[target].add(relation)

    candidates = []

    for node in nodes:
        key = str(node["key"])
        if key == root_key:
            continue

        candidates.append({
            "key": key,
            "entity_id": str(node["entity_id"]),
            "type": str(node["type"]),
            "label": str(node["label"]),
            "depth": int(node["depth"]),
            "connection_count": int(degree[key]),
            "relations": sorted(relation_sets[key]),
        })

    candidates.sort(
        key=lambda item: (
            -item["connection_count"],
            item["depth"],
            item["type"],
            item["label"].lower(),
        )
    )

    return candidates[:15]


@router.get(
    "/{artist_id}",
    response_model=ArtistInspectionResponse,
)
def get_artist_inspection(
        artist_id: str,
        depth: int = Query(default=2, ge=1, le=2),
        limit: int = Query(default=350, ge=40, le=800),
        include_graph: bool = Query(default=True),
):
    root, artist_properties = _fetch_artist(
        artist_id,
    )

    nodes, links = _build_ego_graph(
        root,
        depth,
        limit,
    ) if include_graph else ([], [])

    node_type_counts = Counter(
        str(node["type"])
        for node in nodes
        if str(node["key"]) != root.key
    )

    relationship_type_counts = Counter()
    for link in links:
        relationship_type_counts[str(link["relation"])] += int(link.get("count", 1))

    items, items_note = _fetch_items(
        root.key,
    )

    exhibited_artworks, exhibited_artworks_note = _fetch_exhibited_artworks(
        root.key,
    )

    with get_driver().session() as session:
        exhibitions = fetch_artist_exhibitions(session, root.key)

    return {
        "artist_id": artist_id,
        "artist": {
            "key": root.key,
            "entity_id": root.entity_id,
            "display_name": root.label,
            "properties": json_safe(
                artist_properties
            ),
        },
        "ego": {
            "depth": depth,
            "coverage": _ego_coverage(root.key, limit) if include_graph else None,
            "nodes": nodes,
            "links": links,
            "node_type_counts": [
                {
                    "type": node_type,
                    "count": count,
                }
                for node_type, count in sorted(
                    node_type_counts.items(),
                    key=lambda item: (
                        -item[1],
                        item[0],
                    ),
                )
            ],
            "relationship_type_counts": [
                {
                    "type": relationship_type,
                    "count": count,
                }
                for relationship_type, count in sorted(
                    relationship_type_counts.items(),
                    key=lambda item: (
                        -item[1],
                        item[0],
                    ),
                )
            ],
        },
        "top_connections": _top_connections(
            nodes,
            links,
            root.key,
        ),
        "items": items,
        "items_note": items_note,
        "exhibited_artworks": exhibited_artworks,
        "exhibited_artworks_note": exhibited_artworks_note,
        "exhibitions": exhibitions,
        "timeline": _fetch_timeline(
            artist_id,
        ),
        "note": (
            "Graph relationships describe recorded context, not historical causation. "
            "The timeline currently represents dated exhibition activity."
        ),
    }


@router.get("/{artist_id}/relationships", response_model=RelationshipPage)
def get_artist_relationships(
    artist_id: str,
    source_key: str | None = Query(default=None, max_length=200),
    entity_type: str = Query(default="", max_length=100),
    relation_type: str = Query(default="", max_length=100),
    direction: Literal["all", "incoming", "outgoing", "self"] = "all",
    search: str = Query(default="", max_length=200),
    sort: Literal["name", "relationships"] = "name",
    page: int = Query(default=1, ge=1, le=2147483647),
    page_size: int = Query(default=40, ge=1, le=100),
):
    root, _ = _fetch_artist(artist_id)
    source = root
    with get_driver().session(default_access_mode="READ") as session:
        if source_key and source_key != root.key:
            row = session.run(Neo4jQuery("""
                MATCH (root) WHERE elementId(root) = $root_key
                MATCH (source) WHERE elementId(source) = $source_key
                    AND EXISTS { MATCH (root)--(source) }
                RETURN elementId(source) AS key, labels(source) AS labels,
                    properties(source) AS properties
                """, timeout=20), root_key=root.key, source_key=source_key).single()
            if row is None:
                raise HTTPException(status_code=404, detail="Related entity not found for this Artist")
            source = _graph_node(row["key"], row["labels"], row["properties"], 1)
        result = fetch_relationship_page(session, source.key, entity_type=entity_type,
            relation_type=relation_type, direction=direction, search=search,
            sort=sort, page=page, page_size=page_size)
    rows = result.pop("rows")
    return {"artist_id": artist_id, "source": source.as_dict(), **result,
        "entries": [{"node": _graph_node(row["key"], row["labels"], row["properties"],
                                        source.depth + 1).as_dict(),
                     "relationship_count": row["relationship_count"],
                     "relationships": row["relationships"]} for row in rows]}
