import unittest
from unittest.mock import patch

from app.routers import artist_inspection as inspection


class RelationshipBrowserTests(unittest.TestCase):
    def test_inspection_details_do_not_build_or_count_a_sampled_network(self):
        root = inspection.GraphNode("root", "5", "Artist", "Selected", 0, {})
        with patch.object(inspection, "_fetch_artist", return_value=(root, {})), \
             patch.object(inspection, "_build_ego_graph") as build_graph, \
             patch.object(inspection, "_ego_coverage") as coverage, \
             patch.object(inspection, "_fetch_items", return_value=([], None)), \
             patch.object(inspection, "_fetch_exhibited_artworks", return_value=([], None)), \
             patch.object(inspection, "fetch_artist_exhibitions", return_value=[]), \
             patch.object(inspection, "_fetch_timeline", return_value={}), \
             patch.object(inspection, "get_driver"):
            response = inspection.get_artist_inspection("5", depth=2, limit=350, include_graph=False)
        build_graph.assert_not_called()
        coverage.assert_not_called()
        self.assertEqual(response["ego"]["nodes"], [])
        self.assertEqual(response["ego"]["links"], [])
        self.assertEqual(response["top_connections"], [])


if __name__ == "__main__":
    unittest.main()
