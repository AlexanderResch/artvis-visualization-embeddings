// Run with Node 24 from the repository root while the local API is running:
// node --experimental-strip-types experiments/pilot_noise_2026-11-24/color_diagnostics.mjs
import { writeFile } from 'node:fs/promises';
import { hsl } from '../../frontend/node_modules/d3/src/index.js';
import { configureClusterColors, clusterColor, colorDistance } from '../../frontend/src/visualization/colors.ts';

function previousColor(id) {
    let reversed = 0, source = id;
    for (let bit = 0; bit < 6; bit++) { reversed = (reversed << 1) | (source & 1); source >>= 1; }
    const style = Math.floor(id / 16) % 4;
    return hsl(8 + reversed * 360 / 64, [78, 68, 84, 72][style] / 100, [45, 55, 39, 60][style] / 100).formatHex();
}
const results = {};
for (const model of ['rotate', 'transe', 'distmult', 'complex']) {
    const response = await fetch(`${process.env.ARTVIS_API_URL ?? 'http://127.0.0.1:8000'}/embeddings/2d`, { headers: { 'X-Embedding-Model': model } });
    if (!response.ok) throw new Error(`${model}: ${response.status}`);
    const artists = await response.json();
    configureClusterColors(artists);
    const centres = new Map();
    for (const a of artists.filter((a) => a.cluster >= 0)) {
        const c = centres.get(a.cluster) ?? { x: 0, y: 0, count: 0 };
        c.x += a.x; c.y += a.y; c.count++; centres.set(a.cluster, c);
    }
    for (const c of centres.values()) { c.x /= c.count; c.y /= c.count; }
    const pairs = [...centres].flatMap(([id, point]) => [...centres].filter(([other]) => id !== other)
        .sort(([, a], [, b]) => Math.hypot(point.x-a.x,point.y-a.y)-Math.hypot(point.x-b.x,point.y-b.y))
        .slice(0, 4).map(([other]) => [id, other]));
    const summarize = (getColor) => {
        const distances = pairs.map(([a,b]) => colorDistance(getColor(a),getColor(b))).sort((a,b)=>a-b);
        return distances.length ? { minimum: distances[0], median: distances[Math.floor(distances.length/2)],
            mean: distances.reduce((a,b)=>a+b,0)/distances.length, pairs_below_30: distances.filter((d)=>d<30).length } : null;
    };
    results[model] = { clusters: centres.size, directed_four_neighbour_pairs: pairs.length,
        previous_lab_distances: summarize(previousColor), updated_lab_distances: summarize(clusterColor) };
}
await writeFile(new URL('./color_results.json', import.meta.url), JSON.stringify(results,null,2)+'\n');
console.log(JSON.stringify(results,null,2));
