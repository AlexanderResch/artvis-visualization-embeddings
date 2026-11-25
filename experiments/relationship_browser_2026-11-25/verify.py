import json
import logging
import os
from collections import Counter
from pathlib import Path
import sys
from time import perf_counter
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[2]
load_dotenv(ROOT / ".env")
sys.path.insert(0, str(ROOT / "backend"))
from app.db import close_driver, get_driver
from neo4j import Query

logging.getLogger("neo4j").setLevel(logging.ERROR)
BASE = os.getenv("ARTVIS_API_URL", "http://127.0.0.1:8011")
OUT = Path(__file__).resolve().parent
started = perf_counter()


def get(path, **parameters):
    query = "?" + urlencode(parameters) if parameters else ""
    with urlopen(Request(BASE + path + query, headers={"X-Embedding-Model": "rotate"}), timeout=60) as response:
        return json.load(response)


def reference(source_key):
    with get_driver().session(default_access_mode="READ") as session:
        rows = list(session.run(Query("""
            MATCH (source)-[relationship]-(neighbor) WHERE elementId(source) = $key
            WITH DISTINCT source, relationship, neighbor
            RETURN elementId(neighbor) AS key, type(relationship) AS type,
                CASE WHEN startNode(relationship) = endNode(relationship) THEN 'self'
                     WHEN startNode(relationship) = source THEN 'outgoing' ELSE 'incoming' END AS direction
            """, timeout=30), key=source_key))
    return Counter((row["key"], row["type"], row["direction"]) for row in rows)


def walk(source_key=None):
    path = "/artist-inspection/5/relationships"
    parameters = {"page_size": 100}
    if source_key:
        parameters["source_key"] = source_key
    first = get(path, **parameters)
    expected = reference(first["source"]["key"])
    entries = []
    for page in range(1, first["page_count"] + 1):
        response = first if page == 1 else get(path, **parameters, page=page)
        assert response["entity_total"] == first["entity_total"]
        assert response["page"] == page
        entries.extend(response["entries"])
    keys = [entry["node"]["key"] for entry in entries]
    assert len(keys) == len(set(keys)) == first["entity_total"]
    assert set(keys) == {key for key, _, _ in expected}
    actual = Counter({(entry["node"]["key"], link["type"], link["direction"]): link["count"]
                      for entry in entries for link in entry["relationships"]})
    assert actual == expected, "Stored directions, parallel records or an entity were lost"
    assert sum(actual.values()) == first["relationship_total"]
    assert sum(group["count"] for group in first["groups"]) == len(entries)
    assert sum(group["relationship_count"] for group in first["groups"]) == sum(expected.values())
    for group in first["groups"]:
        group_entries = [entry for entry in entries if entry["node"]["type"] == group["type"]]
        group_expected = Counter()
        for entry in group_entries:
            for edge in entry["relationships"]:
                group_expected[(edge["type"], edge["direction"])] += edge["count"]
        assert len(group_entries) == group["count"]
        assert Counter({(edge["type"], edge["direction"]): edge["count"] for edge in group["relationships"]}) == group_expected
    assert all(sum(link["count"] for link in entry["relationships"]) == entry["relationship_count"] for entry in entries)
    return first, entries


first, entries = walk()
print(f"All {len(entries)} direct entities and {first['relationship_total']} relationships verified.", flush=True)
assert first["entity_total"] == 3300
facets = {row["type"]: row["count"] for row in first["entity_type_counts"]}
assert facets == {"Artist": 2649, "Exhibition": 57, "Group": 5, "Item": 589}
path = "/artist-inspection/5/relationships"
exhibitions = get(path, entity_type="Exhibition", page_size=100)
assert exhibitions["matching_entities"] == len(exhibitions["entries"]) == 57
middle = exhibitions["entries"][0]["node"]
second, further = walk(middle["key"])
print(f"All {len(further)} neighbours of selected Exhibition verified.", flush=True)
assert any(row["node"]["key"] == first["source"]["key"] for row in further)
picasso = get(path, search="PICASSO")
assert any(row["node"]["entity_id"] == "301" for row in picasso["entries"])
picasso_key = next(row["node"]["key"] for row in picasso["entries"] if row["node"]["entity_id"] == "301")
picasso_page, picasso_neighbours = walk(picasso_key)
assert len(picasso_neighbours) > 350
print(f"All {len(picasso_neighbours)} neighbours of Picasso verified in the second column.", flush=True)
empty = get(path, search="__no_such_entity_2026__")
assert empty["matching_entities"] == empty["page_count"] == len(empty["entries"]) == 0
assert empty["entity_total"] == 3300
created = get(path, relation_type="CREATED", direction="outgoing", entity_type="Item")
assert created["matching_entities"] == created["matching_relationships"] == 589
assert len(created["groups"]) == 1 and created["groups"][0]["type"] == "Item"
assert created["groups"][0]["count"] == created["groups"][0]["relationship_count"] == 589
last = get(path, entity_type="Item", page=created["page_count"])
assert (last["page"] - 1) * last["page_size"] + len(last["entries"]) == 589
incoming = get(path, direction="incoming")
outgoing = get(path, direction="outgoing")
self_loops = get(path, direction="self")
assert incoming["matching_relationships"] + outgoing["matching_relationships"] + self_loops["matching_relationships"] == first["relationship_total"]
ordered = get(path, sort="relationships", page_size=100)
counts = [entry["relationship_count"] for entry in ordered["entries"]]
assert counts == sorted(counts, reverse=True)
for parameters in ({"page": 0}, {"page_size": 101}, {"direction": "wrong"}, {"sort": "wrong"}):
    try:
        get(path, **parameters)
        raise AssertionError("Invalid request was accepted")
    except HTTPError as error:
        assert error.code == 422
for invalid_path, parameters in (("/artist-inspection/no-such-artist/relationships", {}),
                                  (path, {"source_key": "unrelated-key"})):
    try:
        get(invalid_path, **parameters)
        raise AssertionError("Invalid entity was accepted")
    except HTTPError as error:
        assert error.code == 404
details = get("/artist-inspection/5", include_graph="false")
assert details["ego"]["nodes"] == details["ego"]["links"] == details["top_connections"] == []
assert len(details["items"]) == 589
results = {"all_checks_passed": True, "direct_entities": len(entries),
           "direct_relationships": first["relationship_total"], "entity_types": facets,
           "direct_pages_verified": first["page_count"], "page_size": 100,
           "selected_exhibition": middle["label"], "further_entities": len(further),
           "further_relationships": second["relationship_total"],
           "further_pages_verified": second["page_count"],
           "picasso_further_entities": len(picasso_neighbours),
           "picasso_further_relationships": picasso_page["relationship_total"],
           "picasso_further_pages_verified": picasso_page["page_count"],
           "seconds_including_reference_queries": round(perf_counter() - started, 2)}
(OUT / "results.json").write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")
close_driver()
print(json.dumps(results, ensure_ascii=False, indent=2), flush=True)
