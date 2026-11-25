import test from "node:test";
import assert from "node:assert/strict";
import { reconcileEgoTypes } from "../src/utils/egoFilters.ts";

test("clearing all ego types survives a hop change with additional types", () => {
    assert.deepEqual(reconcileEgoTypes([], ["CO_EXHIBITED"], ["CO_EXHIBITED", "CREATED"], false), []);
});

test("explicit exclusions survive a type disappearing and returning", () => {
    const known = ["Artist", "Item", "Group"];
    const selected = ["Item", "Group"];
    const oneHop = reconcileEgoTypes(selected, known, ["Artist"], false);
    assert.deepEqual(oneHop, selected);
    assert.deepEqual(reconcileEgoTypes(oneHop, known, known, false), selected);
});

test("all selected expands to newly discovered types and another Artist resets choices", () => {
    assert.deepEqual(reconcileEgoTypes(["Artist"], ["Artist"], ["Artist", "Item"], false), ["Artist", "Item"]);
    assert.deepEqual(reconcileEgoTypes([], ["Artist"], ["Group"], true), ["Group"]);
});
