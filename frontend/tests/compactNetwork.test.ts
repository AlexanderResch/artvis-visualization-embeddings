import test from "node:test";
import assert from "node:assert/strict";
import { createNetworkState, networkReducer, networkGroupPositions, networkSummary } from "../src/utils/compactNetwork.ts";
import type { RelatedEntity } from "../src/types/artistInspection.ts";

const entry: RelatedEntity = { node: { key: "exhibition", entity_id: "3", type: "Exhibition", label: "Exhibition", depth: 1, properties: {} },
    relationship_count: 2, relationships: [{ type: "EXHIBITED_AT", direction: "outgoing", count: 2 }] };

test("loading and failed queries never present cached counts as current results", () => {
    const cached = { entity_total: 3300, relationship_total: 8391, matching_entities: 3300, matching_relationships: 8391 };
    assert.doesNotMatch(networkSummary(cached, true, true, null), /\d/);
    assert.match(networkSummary(cached, true, false, "Request failed"), /unavailable/i);
    assert.doesNotMatch(networkSummary(cached, true, false, "Request failed"), /\d/);
});

test("successful recovery shows new matching totals while the full overview keeps full totals", () => {
    const recovered = { entity_total: 30, relationship_total: 80, matching_entities: 7, matching_relationships: 12 };
    assert.equal(networkSummary(recovered, true, false, null), "7 of 30 entities · 12 records");
    assert.equal(networkSummary(recovered, false, false, null), "30 entities · 80 records");
});

test("browsing an aggregate is temporary and cannot filter away the overview", () => {
    const state = networkReducer(createNetworkState("artist"), { type: "browse", entityType: "Artist" });
    assert.equal(state.rootFilters.entity_type, "");
    assert.equal(state.pickerType, "Artist");
    const back = networkReducer(state, { type: "overview" });
    assert.equal(back.pickerType, "");
    assert.equal(back.page, 1);
});

test("a selected branch gets independent filters and preserves all relationship records", () => {
    let state = networkReducer(createNetworkState("artist"), { type: "filter", patch: { search: "exhibition", direction: "outgoing" } });
    state = networkReducer(state, { type: "select", entry });
    assert.equal(state.branchFilters.search, "");
    assert.equal(state.branchFilters.direction, "all");
    assert.equal(state.middle?.relationships[0].count, 2);
    state = networkReducer(state, { type: "filter", patch: { entity_type: "Location" } });
    assert.equal(state.rootFilters.search, "exhibition");
    state = networkReducer(state, { type: "root" });
    assert.equal(state.middle, null);
    assert.equal(state.target, null);
    assert.equal(state.rootFilters.direction, "outgoing");
});

test("changing filters on a later page always starts at the first page", () => {
    const state = networkReducer(networkReducer(createNetworkState("artist"), { type: "page", page: 332 }),
        { type: "filter", patch: { search: "no-match" } });
    assert.equal(state.page, 1);
    assert.equal(state.view, "picker");
});

test("all eight possible type regions fit the compact drawing without overlapping each other", () => {
    for (let count = 1; count <= 8; count++) {
        const points = networkGroupPositions(count);
        for (const [index, point] of points.entries()) {
            assert.ok(point.x >= 50 && point.x <= 390 && point.y >= 24 && point.y <= 256);
            for (const other of points.slice(index + 1)) {
                assert.ok(Math.abs(point.x - other.x) >= 100 || Math.abs(point.y - other.y) >= 44);
            }
        }
    }
});
