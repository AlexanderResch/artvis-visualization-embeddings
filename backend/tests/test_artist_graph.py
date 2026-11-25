import unittest
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from app.routers import artist_inspection as ego
from app.routers import artist_comparison as comparison


class ArtistGraphTests(unittest.TestCase):
    def test_balancing_does_not_spend_entity_budget_on_duplicate_relationship_rows(self):
        rows = [{"source_key":"root", "target_key":"artist", "target_labels":["Artist"]}] * 50
        rows += [{"source_key":"root", "target_key":name, "target_labels":[name]} for name in ("Exhibition","Group","Item")]
        selected = ego._balanced_rows(rows, 4)
        self.assertEqual({row["target_key"] for row in selected}, {"artist","Exhibition","Group","Item"})

    def test_preview_retains_direction_parallel_counts_and_all_induced_connections(self):
        root = ego.GraphNode("root", "1", "Artist", "Selected", 0, {})
        first = [{"source_key":"root", "target_key":name, "target_labels":["Artist"], "target_properties":{"id":name}} for name in ("a","b")]
        edges = [{"source":"root","target":"a","relation":"CO_EXHIBITED","count":4},
                 {"source":"a","target":"root","relation":"CO_EXHIBITED","count":3},
                 {"source":"a","target":"b","relation":"CO_EXHIBITED","count":2},
                 {"source":"b","target":"b","relation":"LINK","count":1}]
        driver = MagicMock()
        driver.session.return_value.__enter__.return_value.run.return_value = edges
        with patch.object(ego,"get_driver",return_value=driver), patch.object(ego,"_fetch_first_hop",return_value=first):
            nodes, links = ego._build_ego_graph(root,1,40)
        self.assertEqual(len(nodes),3)
        self.assertEqual(sum(link["count"] for link in links),10)
        self.assertEqual(len(links),4)
        self.assertTrue(any(link["source"] == "a" and link["target"] == "b" for link in links))
        self.assertEqual(ego._top_connections(nodes,links,"root")[0]["connection_count"],9)

    def test_shortest_paths_include_direct_edges_and_keep_independent_length_quotas(self):
        a,b,c,d = [SimpleNamespace(element_id=name,labels={"Artist"}) for name in "abcd"]
        session = MagicMock()
        session.run.side_effect = [[{"path_nodes":[a,b],"relationship_types":["CO_EXHIBITED"]}],
            [{"path_nodes":[a,c,b],"relationship_types":["CO_EXHIBITED"]*2},
             {"path_nodes":[a,d,b],"relationship_types":["CO_EXHIBITED"]*2}]]
        with patch.object(comparison,"_path_node",side_effect=lambda n:{"key":n.element_id,"type":"Artist"}):
            result = comparison._connecting_paths(session,"a","b",2,result_limit_per_length=1)
        self.assertEqual(result["shortest_hops"],1)
        self.assertEqual([path["hops"] for path in result["paths"]],[1,2])
        self.assertEqual(result["truncated_lengths"],[2])


if __name__ == "__main__":
    unittest.main()
