export type Point3D = { x: number; y: number; z: number };
export type OrbitRotation = { x: number; y: number };
type Viewport = { width: number; height: number };

export const ORBIT_ORIGIN: Point3D = { x: 0, y: 0, z: 0 };
export const DEFAULT_ORBIT_ROTATION: OrbitRotation = { x: -0.35, y: 0.65 };
export const MAX_ORBIT_PITCH = Math.PI / 2 - 0.05;

// Clamp pitch on each drag event so reversing at a pole responds immediately.
export function rotateOrbit(rotation: OrbitRotation, dx: number, dy: number, size: Viewport, zoom: number): OrbitRotation {
    const sensitivity = Math.PI / Math.max(240, Math.min(size.width, size.height)) / Math.max(1, zoom);
    const yaw = rotation.y - dx * sensitivity;
    return {
        x: Math.max(-MAX_ORBIT_PITCH, Math.min(MAX_ORBIT_PITCH, rotation.x - dy * sensitivity)),
        y: Math.atan2(Math.sin(yaw), Math.cos(yaw)),
    };
}

export function orbitPivot(points: readonly Point3D[]): Point3D {
    if (!points.length) return ORBIT_ORIGIN;
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (const p of points) {
        minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
        minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
        minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
    }
    return { x: (minX + maxX) / 2, y: (minY + maxY) / 2, z: (minZ + maxZ) / 2 };
}

export function projectOrbitPoint(point: Point3D, size: Viewport, rotation: OrbitRotation,
    zoom: number, pan: { x: number; y: number }, pivot: Point3D = ORBIT_ORIGIN) {
    const x = point.x - pivot.x, y = point.y - pivot.y, z = point.z - pivot.z;
    const cosX = Math.cos(rotation.x), sinX = Math.sin(rotation.x);
    const cosY = Math.cos(rotation.y), sinY = Math.sin(rotation.y);
    const rotatedX = x * cosY + z * sinY;
    const firstDepth = -x * sinY + z * cosY;
    const rotatedY = y * cosX - firstDepth * sinX;
    const depth = y * sinX + firstDepth * cosX;
    const perspective = 1 / (1 + depth * 0.22);
    const scale = Math.min(size.width, size.height) * 0.36 * zoom;
    return { screenX: size.width / 2 + pan.x + rotatedX * scale * perspective,
        screenY: size.height / 2 + pan.y - rotatedY * scale * perspective, depth, perspective };
}
