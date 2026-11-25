export function fitEgoViewport(
    nodes: ReadonlyArray<{ x?: number; y?: number }>,
    width: number,
    height: number,
): { x: number; y: number; k: number } {
    const positions = nodes.filter(
        (node): node is { x: number; y: number } =>
            Number.isFinite(node.x) && Number.isFinite(node.y),
    );
    if (positions.length === 0) return { x: 0, y: 0, k: 1 };

    const minX = Math.min(...positions.map((node) => node.x)) - 40;
    const maxX = Math.max(...positions.map((node) => node.x)) + 40;
    const minY = Math.min(...positions.map((node) => node.y)) - 50;
    const maxY = Math.max(...positions.map((node) => node.y)) + 40;
    const k = Math.min(1, width / (maxX - minX), height / (maxY - minY));
    return {
        x: width / 2 - (minX + maxX) / 2 * k,
        y: height / 2 - (minY + maxY) / 2 * k,
        k,
    };
}
