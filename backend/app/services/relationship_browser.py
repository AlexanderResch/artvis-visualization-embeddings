from __future__ import annotations

from typing import Any

from neo4j import Query


# Count self-loops once; directions are relative to the current source.
INCIDENT_ROWS = """
MATCH (source) WHERE elementId(source) = $source_key
CALL {
    WITH source
    MATCH (source)-[relationship]->(neighbor)
    RETURN neighbor, type(relationship) AS relation,
        CASE WHEN neighbor = source THEN 'self' ELSE 'outgoing' END AS direction
    UNION ALL
    WITH source
    MATCH (source)<-[relationship]-(neighbor) WHERE neighbor <> source
    RETURN neighbor, type(relationship) AS relation, 'incoming' AS direction
}
"""

LABEL = """CASE WHEN 'Artist' IN labels(neighbor) THEN
        coalesce(neighbor.sortname, properties(neighbor)['display_name'], neighbor.name,
            properties(neighbor)['fullname'], properties(neighbor)['firstname'], toString(neighbor.id), elementId(neighbor))
    WHEN 'Exhibition' IN labels(neighbor) THEN coalesce(neighbor.title, neighbor.name, toString(neighbor.id), elementId(neighbor))
    ELSE coalesce(neighbor.name, neighbor.title, neighbor.sortname, properties(neighbor)['label'],
        toString(neighbor.id), elementId(neighbor)) END"""

FILTER = """
WITH neighbor, relation, direction
WHERE ($entity_type = '' OR $entity_type IN labels(neighbor)
       OR ($entity_type = 'Entity' AND size(labels(neighbor)) = 0))
  AND ($relation_type = '' OR relation = $relation_type)
  AND ($direction = 'all' OR direction = $direction)
  AND ($search = '' OR any(value IN [neighbor.sortname, properties(neighbor)['display_name'],
       neighbor.name, neighbor.title, properties(neighbor)['label'], properties(neighbor)['fullname'],
       coalesce(properties(neighbor)['firstname'], '') + ' ' + coalesce(properties(neighbor)['lastname'], ''),
       toString(neighbor.id), elementId(neighbor)]
       WHERE toLower(coalesce(toString(value), '')) CONTAINS $search))
"""


def fetch_relationship_page(
    session: Any,
    source_key: str,
    *,
    entity_type: str = "",
    relation_type: str = "",
    direction: str = "all",
    search: str = "",
    sort: str = "name",
    page: int = 1,
    page_size: int = 40,
) -> dict[str, Any]:
    parameters = dict(source_key=source_key, entity_type=entity_type,
                      relation_type=relation_type, direction=direction,
                      search=search.strip().lower(), offset=(page - 1) * page_size,
                      page_size=page_size)
    # Facets describe the entire unfiltered neighbourhood, not the current page.
    facets = [dict(row) for row in session.run(Query(INCIDENT_ROWS + """
        RETURN coalesce(labels(neighbor)[0], 'Entity') AS type, count(DISTINCT neighbor) AS count,
            count(*) AS relationship_count, collect(DISTINCT relation) AS relations
        ORDER BY type
        """, timeout=30), source_key=source_key)]
    entity_total = sum(row["count"] for row in facets)
    relationship_total = sum(row["relationship_count"] for row in facets)

    if entity_type or relation_type or direction != "all" or parameters["search"]:
        matching_facets = [dict(row) for row in session.run(Query(INCIDENT_ROWS + FILTER + """
            RETURN coalesce(labels(neighbor)[0], 'Entity') AS type,
                count(DISTINCT neighbor) AS count, count(*) AS relationship_count
            ORDER BY type
            """, timeout=30), **parameters)]
    else:
        matching_facets = facets
    matching_entities = sum(row["count"] for row in matching_facets)
    matching_relationships = sum(row["relationship_count"] for row in matching_facets)
    summaries = [dict(row) for row in session.run(Query(INCIDENT_ROWS + FILTER + """
        RETURN coalesce(labels(neighbor)[0], 'Entity') AS entity_type,
            relation AS type, direction, count(*) AS count
        ORDER BY entity_type, type, direction
        """, timeout=30), **parameters)]
    groups = [{"type": row["type"], "count": row["count"],
               "relationship_count": row["relationship_count"],
               "relationships": [{key: edge[key] for key in ("type", "direction", "count")}
                                 for edge in summaries if edge["entity_type"] == row["type"]]}
              for row in matching_facets]

    order = "relationship_count DESC, " if sort == "relationships" else ""
    rows = [dict(row) for row in session.run(Query(INCIDENT_ROWS + FILTER + f"""
        WITH neighbor, relation, direction, count(*) AS multiplicity
        ORDER BY relation, direction
        WITH neighbor, sum(multiplicity) AS relationship_count,
            collect({{type: relation, direction: direction, count: multiplicity}}) AS relationships
        ORDER BY {order}toLower({LABEL}), elementId(neighbor)
        SKIP $offset LIMIT $page_size
        RETURN elementId(neighbor) AS key, labels(neighbor) AS labels,
            properties(neighbor) AS properties, relationship_count, relationships
        """, timeout=30), **parameters)]
    return {
        "entity_total": entity_total,
        "relationship_total": relationship_total,
        "matching_entities": matching_entities,
        "matching_relationships": matching_relationships,
        "groups": groups,
        "entity_type_counts": [{"type": row["type"], "count": row["count"]} for row in facets],
        "relationship_types": sorted({relation for row in facets for relation in row["relations"]}),
        "page": page,
        "page_size": page_size,
        "page_count": (matching_entities + page_size - 1) // page_size,
        "rows": rows,
    }
