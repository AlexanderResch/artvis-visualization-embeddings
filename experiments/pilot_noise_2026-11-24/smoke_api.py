import json
import os
from collections import Counter
from urllib.error import HTTPError
from urllib.request import Request, urlopen

BASE = os.getenv("ARTVIS_API_URL", "http://127.0.0.1:8000")

def get(path, model="rotate"):
    with urlopen(Request(BASE + path, headers={"X-Embedding-Model": model}), timeout=90) as response:
        return json.loads(response.read())

for model in ("rotate", "transe", "distmult", "complex"):
    for artist in ("5", "187", "301"):
        result = get(f"/artists/{artist}/nearby-clusters", model)
        expected_noise = (model, artist) != ("complex", "301")
        assert result["is_noise"] == expected_noise
        assert result["assigned_cluster"] == (None if expected_noise else 3)
        assert result["model"] == model and len(result["candidates"]) == (3 if expected_noise else 0)
        distances = [row["distance"] for row in result["candidates"]]
        assert distances == sorted(distances)
        assert all(row["neighbour_count"] > 0 for row in result["candidates"])
    print(f"Nearby-cluster model isolation and Noise examples: {model}")

for depth in (1, 2):
    result = get(f"/artist-inspection/5?depth={depth}")
    graph = result["ego"]
    nodes = graph["nodes"]
    keys = {node["key"] for node in nodes}
    assert graph["depth"] == depth
    assert all(edge["source"] in keys and edge["target"] in keys for edge in graph["links"])
    assert max(node["depth"] for node in nodes) == depth
    counts = Counter(node["type"] for node in nodes)
    assert {"Artist", "Exhibition", "Group", "Item"} <= set(counts)
    print(f"Kandinsky {depth}-hop graph: {len(nodes)} nodes, {len(graph['links'])} links, {dict(counts)}")

try:
    get("/artists/nonexistent-artist/nearby-clusters")
    raise AssertionError("Missing artist did not return 404")
except HTTPError as error:
    assert error.code == 404
print("Read-only API smoke checks passed.")
