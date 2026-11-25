import test from "node:test";
import assert from "node:assert/strict";
import { readExplorerSelection, readExplorerFilters, writeExplorerSelection } from "../src/utils/explorerHistory.ts";
import { CLUSTER_COLORS, clusterColor, colorDistance, configureClusterColors, NOISE_COLOR } from "../src/visualization/colors.ts";
import type { ArtistEmbedding2D } from "../src/types/embedding.ts";

const artists = [{ id: "a", cluster: -1 }, { id: "b", cluster: 3 }, { id: "c", cluster: 7 }] as ArtistEmbedding2D[];

test("history restores overview, inspection, pending and completed comparison", () => {
    for (const query of ["model=rotate", "model=rotate&artist=a&mode=artist", "model=rotate&artist=a&mode=compare",
        "model=rotate&artist=a&compare=b&mode=compare&view=3d", "model=rotate&cluster=3&cluster_b=7&mode=cluster-compare"]) {
        const state = readExplorerSelection(new URLSearchParams(query), artists);
        assert.deepEqual(readExplorerSelection(writeExplorerSelection(state, "rotate"), artists), state);
    }
    assert.equal(readExplorerSelection(new URLSearchParams("artist=a&mode=compare"), artists).mode, "compare");
    assert.equal(readExplorerSelection(new URLSearchParams("artist=missing&cluster=-4&mode=artist"), artists).mode, "overview");
});

test("history restores filters, including removing later filters on Back", () => {
    const initial = readExplorerFilters(null);
    const filtered = readExplorerFilters({ explorerFilters: { groups: ["g"], years: [1850, 1900], minimumMembership: 0.7, status: "noise" } });
    assert.deepEqual(filtered.groups, ["g"]);
    assert.deepEqual(filtered.years, [1850, 1900]);
    assert.deepEqual(readExplorerFilters({ explorerFilters: initial }).groups, []);
    assert.equal(readExplorerFilters({ explorerFilters: initial }).status, "all");
});

test("cluster colours are unique, deterministic and independent of input order", () => {
    assert.equal(new Set(CLUSTER_COLORS).size, CLUSTER_COLORS.length);
    const points = Array.from({ length: 8 }, (_, cluster) => ({ cluster, x: cluster * 3, y: 0 }));
    configureClusterColors(points);
    const colors = points.map((p) => clusterColor(p.cluster));
    assert.equal(new Set(colors).size, points.length);
    assert.ok(colorDistance(colors[0], colors[1]) > 35);
    configureClusterColors([...points].reverse());
    assert.deepEqual(points.map((p) => clusterColor(p.cluster)), colors);
    assert.equal(clusterColor(-1), NOISE_COLOR);
});

