from functools import lru_cache
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from fastapi import HTTPException
from scipy.spatial import cKDTree

from app.model_artifacts import current_artifacts
from app.ml.utils import read_json


class ClusterNeighbourIndex:
    def __init__(self, frame: pd.DataFrame, values: np.ndarray):
        self.frame = frame.sort_values("artist_index").reset_index(drop=True)
        self.values = np.asarray(values, dtype=np.float64)
        if self.values.ndim != 2 or len(self.frame) != len(self.values) or not np.isfinite(self.values).all():
            raise ValueError("Cluster coordinates and artist metadata must be finite and aligned.")
        if not np.array_equal(self.frame.artist_index, np.arange(len(self.frame))):
            raise ValueError("Artist indices are not aligned with the clustering representation.")
        self.positions = {str(value): i for i, value in enumerate(self.frame.id)}
        labels = self.frame.cluster.to_numpy()
        self.trees = {}
        for cluster in sorted(value for value in set(labels) if value >= 0):
            positions = np.flatnonzero(labels == cluster)
            self.trees[int(cluster)] = (positions, cKDTree(self.values[positions]))

    def nearest(self, artist_id: str, limit: int = 3) -> dict:
        position = self.positions.get(str(artist_id))
        if position is None:
            raise HTTPException(status_code=404, detail="Artist is not present in the selected embedding model.")
        artist = self.frame.iloc[position]
        noise = int(artist.cluster) < 0
        candidates = []
        if noise:
            for cluster, (positions, tree) in self.trees.items():
                count = min(5, len(positions))
                distances, indices = tree.query(self.values[position], k=count)
                nearest = self.frame.iloc[int(positions[np.atleast_1d(indices)[0]])]
                candidates.append({"cluster": cluster, "artist_count": len(positions),
                    "distance": float(np.mean(distances)), "neighbour_count": count,
                    "nearest_artist_id": str(nearest.id),
                    "nearest_artist_name": str(nearest.display_name) if pd.notna(nearest.display_name) and nearest.display_name else str(nearest.id)})
            candidates.sort(key=lambda item: (item["distance"], item["cluster"]))
        return {"artist_id": str(artist_id), "is_noise": noise,
            "assigned_cluster": None if noise else int(artist.cluster),
            "method": "mean_distance_to_five_nearest_cluster_members",
            "dimensions": int(self.values.shape[1]), "candidates": candidates[:limit],
            "note": "Exploratory proximity in the clustering representation, not a membership probability or a reassignment. The Artist remains Noise." if noise else "The Artist already has a computed cluster assignment."}


@lru_cache(maxsize=4)
def _load_index(directory: str, signature: tuple[int, ...]) -> ClusterNeighbourIndex:
    root = Path(directory)
    summary = read_json(root / "hdbscan_summary.json")
    frame = pd.read_parquet(root / "artist_clusters.parquet")
    values = np.load(root / "artist_embeddings.npy").astype(np.float32)
    if summary.get("l2_normalization"):
        values /= np.maximum(np.linalg.norm(values, axis=1, keepdims=True), 1e-12)
    if summary.get("input_mode") == "pca":
        pca = joblib.load(root / "artist_hdbscan_pca.joblib")
        values = pca.transform(values).astype(np.float32)
    if values.shape[1] != summary.get("clustering_dimension", values.shape[1]):
        raise ValueError("Stored clustering dimensions do not match the fitted representation.")
    return ClusterNeighbourIndex(frame, values)


def nearby_clusters(artist_id: str, limit: int = 3) -> dict:
    artifacts = current_artifacts()
    root = artifacts.directory
    paths = [root / name for name in ("artist_embeddings.npy", "artist_clusters.parquet", "hdbscan_summary.json")]
    try:
        summary = read_json(paths[-1])
        if summary.get("input_mode") == "pca":
            paths.append(root / "artist_hdbscan_pca.joblib")
        signature = tuple(p.stat().st_mtime_ns for p in paths)
        result = _load_index(str(root), signature).nearest(artist_id, limit)
    except (FileNotFoundError, ValueError) as error:
        raise HTTPException(status_code=503, detail="Nearby-cluster data are unavailable for this model.") from error
    return {**result, "model": artifacts.key, "normalization": "L2" if summary.get("l2_normalization") else "none",
        "representation": "PCA" if summary.get("input_mode") == "pca" else "embedding"}
