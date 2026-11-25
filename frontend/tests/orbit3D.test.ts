import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_ORBIT_ROTATION, MAX_ORBIT_PITCH, orbitPivot, projectOrbitPoint, rotateOrbit } from "../src/utils/orbit3D.ts";

const size = { width: 900, height: 600 };
const pan = { x: 23, y: -16 };

test("the near side of the map follows horizontal and vertical dragging", () => {
    const rotation = { x: 0, y: 0 };
    const front = { x: 0, y: 0, z: -1 };
    const before = projectOrbitPoint(front, size, rotation, 1, pan);
    const after = projectOrbitPoint(front, size, rotateOrbit(rotation, 60, 30, size, 1), 1, pan);
    assert.ok(after.screenX > before.screenX);
    assert.ok(after.screenY > before.screenY);
    assert.deepEqual(rotation, { x: 0, y: 0 });
});

test("vertical dragging cannot invert the map and reverses immediately at either limit", () => {
    const top = rotateOrbit(DEFAULT_ORBIT_ROTATION, 0, -100000, size, 1);
    assert.equal(top.x, MAX_ORBIT_PITCH);
    assert.ok(rotateOrbit(top, 0, 2, size, 1).x < top.x);
    const bottom = rotateOrbit(top, 0, 100000, size, 1);
    assert.equal(bottom.x, -MAX_ORBIT_PITCH);
    assert.ok(rotateOrbit(bottom, 0, -2, size, 1).x > bottom.x);
});

test("a focused Artist remains at the same screen position through a full orbit", () => {
    const artist = { x: 0.7, y: -0.3, z: 0.8 };
    const pivot = orbitPivot([artist]);
    for (let step = 0; step < 100; step++) {
        const rotation = rotateOrbit(DEFAULT_ORBIT_ROTATION, step * 17, step * 9 - 450, size, 3);
        const projected = projectOrbitPoint(artist, size, rotation, 3, pan, pivot);
        assert.equal(projected.screenX, size.width / 2 + pan.x);
        assert.equal(projected.screenY, size.height / 2 + pan.y);
        assert.equal(projected.depth, 0);
    }
});

test("cluster and comparison pivots follow focus bounds, independently of point order", () => {
    const points = [{ x: -1, y: 0.2, z: 0.8 }, { x: 0.6, y: 0.6, z: -0.4 }];
    assert.deepEqual(orbitPivot(points), { x: -0.2, y: 0.4, z: 0.2 });
    assert.deepEqual(orbitPivot([...points].reverse()), orbitPivot(points));
    assert.deepEqual(orbitPivot([]), { x: 0, y: 0, z: 0 });
});

test("zoomed detail views turn more gently and repeated horizontal turns stay finite", () => {
    const initial = { x: 0, y: 0 };
    assert.ok(Math.abs(rotateOrbit(initial, 80, 0, size, 4).y) < Math.abs(rotateOrbit(initial, 80, 0, size, 1).y));
    let rotation = DEFAULT_ORBIT_ROTATION;
    for (let i = 0; i < 1000; i++) rotation = rotateOrbit(rotation, 150, 0, size, 1);
    assert.ok(Number.isFinite(rotation.y) && Math.abs(rotation.y) <= Math.PI);
    const projected = projectOrbitPoint({ x: 1, y: 0, z: 0 }, size, rotation, 1, pan);
    assert.ok(Number.isFinite(projected.screenX) && Number.isFinite(projected.screenY));
    const beforeWrap = { x: 0.2, y: Math.PI - 0.001 };
    const point = { x: 0.8, y: 0.3, z: -0.4 };
    const before = projectOrbitPoint(point, size, beforeWrap, 1, pan);
    const after = projectOrbitPoint(point, size, rotateOrbit(beforeWrap, -1, 0, size, 1), 1, pan);
    assert.ok(Math.hypot(after.screenX - before.screenX, after.screenY - before.screenY) < 3);
});
