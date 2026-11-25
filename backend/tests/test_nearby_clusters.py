import unittest
import numpy as np
import pandas as pd
from fastapi import HTTPException
from app.services.nearby_clusters import ClusterNeighbourIndex


def index(points, labels):
    frame = pd.DataFrame({"id": [str(i) for i in range(len(points))], "artist_index": range(len(points)),
        "display_name": [f"Artist {i}" for i in range(len(points))], "cluster": labels})
    return ClusterNeighbourIndex(frame, np.array(points, dtype=float))


class NearbyClusterTests(unittest.TestCase):
    def test_local_members_not_misleading_centroid(self):
        data = index([[0], [-10], [10], [1], [2], [3], [4], [5]], [-1, 0, 0, 1, 1, 1, 1, 1])
        before = data.frame.cluster.to_numpy().copy()
        result = data.nearest("0")
        self.assertEqual(result["candidates"][0]["cluster"], 1)
        self.assertEqual(result["candidates"][0]["distance"], 3)
        self.assertEqual(result["candidates"][0]["neighbour_count"], 5)
        self.assertIsNone(result["assigned_cluster"])
        np.testing.assert_array_equal(before, data.frame.cluster.to_numpy())

    def test_small_cluster_and_deterministic_ties(self):
        result = index([[0], [3], [-3]], [-1, 2, 1]).nearest("0")
        self.assertEqual([c["cluster"] for c in result["candidates"]], [1, 2])
        self.assertEqual(result["candidates"][0]["neighbour_count"], 1)

    def test_assigned_artist_is_not_reassigned(self):
        result = index([[0], [2]], [3, -1]).nearest("0")
        self.assertFalse(result["is_noise"])
        self.assertEqual(result["assigned_cluster"], 3)
        self.assertEqual(result["candidates"], [])

    def test_no_clusters_and_unknown_artist(self):
        data = index([[0], [2]], [-1, -1])
        self.assertEqual(data.nearest("0")["candidates"], [])
        with self.assertRaises(HTTPException) as error:
            data.nearest("missing")
        self.assertEqual(error.exception.status_code, 404)

    def test_misalignment_is_rejected(self):
        with self.assertRaises(ValueError):
            ClusterNeighbourIndex(pd.DataFrame({"artist_index": [1], "id": ["a"], "cluster": [-1]}), np.zeros((1, 2)))


if __name__ == "__main__":
    unittest.main()
