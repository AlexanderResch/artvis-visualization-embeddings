import test from "node:test";
import assert from "node:assert/strict";
import { fitEgoViewport } from "../src/utils/egoViewport.ts";

test("a dense layout fits all peripheral nodes into a small Canvas", () => {
    const nodes = Array.from({ length: 350 }, (_, index) => ({
        x: 300 + Math.cos(index) * (500 + index),
        y: 200 + Math.sin(index) * (500 + index),
    }));
    const view = fitEgoViewport(nodes, 280, 340);
    for (const node of nodes) {
        assert.ok(node.x * view.k + view.x >= 0);
        assert.ok(node.x * view.k + view.x <= 280);
        assert.ok(node.y * view.k + view.y >= 0);
        assert.ok(node.y * view.k + view.y <= 340);
    }
});

test("an empty or single-node layout stays finite without excessive zoom", () => {
    assert.deepEqual(fitEgoViewport([], 640, 420), { x: 0, y: 0, k: 1 });
    const view = fitEgoViewport([{ x: 320, y: 210 }], 640, 420);
    assert.equal(view.k, 1);
    assert.ok(Number.isFinite(view.x) && Number.isFinite(view.y));
});
