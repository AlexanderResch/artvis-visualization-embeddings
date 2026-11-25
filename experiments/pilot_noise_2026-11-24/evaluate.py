"""Post-pilot diagnostics on fixed embeddings; never overwrites model artifacts.

Uses validation memberships only. Named artists are diagnostic examples, not
the objective used to select or claim a better model. No new held-out claim.
"""
import hashlib
import json
import os
from pathlib import Path
import sys
import time
import warnings

os.environ.setdefault("OMP_NUM_THREADS", "1")
os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "backend"))
import hdbscan
import joblib
import numpy as np
import pandas as pd
from scipy.spatial import cKDTree
from sklearn.metrics import adjusted_rand_score
from threadpoolctl import threadpool_limits
from app.ml.group_evaluation import evaluate_groups

OUT = Path(__file__).resolve().parent
DATA = ROOT / "backend/app/ml/data"
EXAMPLES = ["Kandinsky", "Klimt", "Picasso", "Jawlensky", "Werefkin", "Krabb"]

def example_rows(frame, labels):
    return [{"id": str(row.id), "name": row.display_name, "cluster": int(labels[row.artist_index])}
        for row in frame.itertuples() if any(name.lower() in str(row.display_name).lower() for name in EXAMPLES)]

def metrics(frame, labels, reference):
    measured = evaluate_groups(frame, labels, reference)
    assigned = labels[labels >= 0]
    return {"validation_pair_f1": measured["pair_f1"], "validation_precision": measured["pair_precision"],
        "validation_recall": measured["pair_recall"], "noise_fraction": float(np.mean(labels < 0)),
        "clusters": int(len(np.unique(assigned))),
        "largest_cluster_fraction": float(np.bincount(assigned).max() / len(labels)) if len(assigned) else 0,
        "examples": example_rows(frame, labels)}

def run():
    reference = pd.read_parquet(DATA / "input/group_reference.parquet")
    reference = reference.loc[reference.split.eq("validation")].copy()
    protected = [DATA / "models/manifest.json"]
    for name in ["rotate", "transe", "distmult", "complex"]:
        protected.extend([DATA / f"models/{name}/artist_embeddings.npy", DATA / f"models/{name}/artist_clusters.parquet"])
    hashes = {str(p.relative_to(DATA)): hashlib.sha256(p.read_bytes()).hexdigest() for p in protected}
    results = {"scope": "Exploratory post-pilot diagnostics, one published seed per model; validation only; no test labels used.",
        "baselines": {}, "rotate_variants": [], "noise_neighbours": [], "protected_sha256": hashes}
    for name in ["rotate", "transe", "distmult", "complex"]:
        frame = pd.read_parquet(DATA / f"models/{name}/artist_clusters.parquet").sort_values("artist_index").reset_index(drop=True)
        results["baselines"][name] = metrics(frame, frame.cluster.to_numpy(), reference)
        print(name, json.dumps(results["baselines"][name]), flush=True)

    frame = pd.read_parquet(DATA / "models/rotate/artist_clusters.parquet").sort_values("artist_index").reset_index(drop=True)
    stored = joblib.load(DATA / "models/rotate/artist_hdbscan.joblib")
    values = np.asarray(stored._raw_data, dtype=np.float64)
    labels = frame.cluster.to_numpy()
    assert np.array_equal(stored.labels_, labels)
    variants = [(10,1,0.),(10,3,0.),(20,1,0.),(20,3,0.),(20,5,0.),(30,1,0.),(30,3,0.),(30,5,0.),
        (50,1,0.),(50,3,0.),(50,5,0.),(50,10,0.),(75,5,0.),(50,5,0.025),(50,5,0.05),(50,5,0.1)]
    for size, samples, epsilon in variants:
        start = time.perf_counter()
        fitted = hdbscan.HDBSCAN(min_cluster_size=size, min_samples=samples, cluster_selection_method="eom",
            cluster_selection_epsilon=epsilon, metric="euclidean", approx_min_span_tree=False, core_dist_n_jobs=1).fit(values)
        row = {"min_cluster_size":size,"min_samples":samples,"epsilon":epsilon,
            **metrics(frame, fitted.labels_, reference), "ari_against_published":float(adjusted_rand_score(labels, fitted.labels_)),
            "seconds":round(time.perf_counter()-start,3)}
        results["rotate_variants"].append(row)
        (OUT/"results.json").write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding="utf-8")
        print("variant", size,samples,epsilon,"F1",round(row["validation_pair_f1"],4),"noise",round(row["noise_fraction"],3),
            "clusters",row["clusters"],"examples",[r["cluster"] for r in row["examples"]],flush=True)

    try:
        stored.generate_prediction_data()
        with warnings.catch_warnings(record=True) as caught:
            soft = hdbscan.all_points_membership_vectors(stored)
        results["soft_clustering_warnings"] = [str(w.message) for w in caught]
        results["soft_clustering_nonfinite"] = int((~np.isfinite(soft)).sum())
    except Exception as error:
        soft = None
        results["soft_clustering_error"] = f"{type(error).__name__}: {error}"
    cluster_ids = sorted(set(labels) - {-1})
    trees = {c: (np.where(labels == c)[0], cKDTree(values[labels == c])) for c in cluster_ids}
    for artist in example_rows(frame, labels):
        index = int(frame.loc[frame.id.astype(str).eq(artist["id"]),"artist_index"].iloc[0])
        nearest = []
        for c, (indices, tree) in trees.items():
            distance, position = tree.query(values[index], k=min(5,len(indices)))
            nearest.append({"cluster":int(c),"mean_distance":float(np.mean(distance)),
                "nearest_artist":str(frame.iloc[int(indices[np.atleast_1d(position)[0]])].display_name)})
        nearest.sort(key=lambda row: (row["mean_distance"],row["cluster"]))
        item = {**artist,"nearest_5_member_clusters":nearest[:3]}
        if soft is not None:
            scores = np.nan_to_num(soft[index],nan=0.,posinf=0.,neginf=0.)
            item["soft_membership_total"] = float(scores.sum())
            item["soft_top_clusters"] = [{"cluster":int(c),"weight":float(scores[c])} for c in np.argsort(-scores)[:3]]
        results["noise_neighbours"].append(item)
    assert all(hashlib.sha256((DATA / name).read_bytes()).hexdigest()==digest for name,digest in hashes.items())
    results["published_models_unchanged"] = True
    (OUT/"results.json").write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding="utf-8")
    print("Completed; published model files unchanged.",flush=True)

if __name__ == "__main__":
    with threadpool_limits(limits=1):
        run()
