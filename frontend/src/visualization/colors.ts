import { hcl, lab } from "d3";

export const NOISE_COLOR = "#9CA3AF";


type RgbColor = {
    red: number;
    green: number;
    blue: number;
};


function clampChannel(
    value: number,
): number {
    return Math.max(
        0,
        Math.min(
            255,
            Math.round(value),
        ),
    );
}


function rgbToHex({
                      red,
                      green,
                      blue,
                  }: RgbColor): string {
    return `#${[
        red,
        green,
        blue,
    ]
        .map(
            (channel) =>
                clampChannel(channel)
                    .toString(16)
                    .padStart(2, "0"),
        )
        .join("")}`.toUpperCase();
}


function hslToHex(
    hue: number,
    saturation: number,
    lightness: number,
): string {
    const normalizedHue =
        (
            (
                hue % 360
            ) + 360
        ) % 360 / 360;

    const normalizedSaturation =
        Math.max(
            0,
            Math.min(
                1,
                saturation / 100,
            ),
        );

    const normalizedLightness =
        Math.max(
            0,
            Math.min(
                1,
                lightness / 100,
            ),
        );

    if (normalizedSaturation === 0) {
        const gray =
            normalizedLightness * 255;

        return rgbToHex({
            red: gray,
            green: gray,
            blue: gray,
        });
    }

    const hueToRgb = (
        first: number,
        second: number,
        offset: number,
    ) => {
        let adjusted = offset;

        if (adjusted < 0) {
            adjusted += 1;
        }

        if (adjusted > 1) {
            adjusted -= 1;
        }

        if (adjusted < 1 / 6) {
            return first
                + (
                    second - first
                )
                * 6
                * adjusted;
        }

        if (adjusted < 1 / 2) {
            return second;
        }

        if (adjusted < 2 / 3) {
            return first
                + (
                    second - first
                )
                * (
                    2 / 3 - adjusted
                )
                * 6;
        }

        return first;
    };

    const second =
        normalizedLightness < 0.5
            ? normalizedLightness
            * (
                1 + normalizedSaturation
            )
            : normalizedLightness
            + normalizedSaturation
            - normalizedLightness
            * normalizedSaturation;

    const first =
        2 * normalizedLightness
        - second;

    return rgbToHex({
        red:
            hueToRgb(
                first,
                second,
                normalizedHue + 1 / 3,
            ) * 255,
        green:
            hueToRgb(
                first,
                second,
                normalizedHue,
            ) * 255,
        blue:
            hueToRgb(
                first,
                second,
                normalizedHue - 1 / 3,
            ) * 255,
    });
}


const colorCoordinates = new Map<string, ReturnType<typeof lab>>();
export function colorDistance(first: string, second: string): number {
    if (!colorCoordinates.has(first)) colorCoordinates.set(first, lab(first));
    if (!colorCoordinates.has(second)) colorCoordinates.set(second, lab(second));
    const a = colorCoordinates.get(first)!;
    const b = colorCoordinates.get(second)!;
    return Math.hypot(a.l - b.l, a.a - b.a, a.b - b.b);
}

function createDistinctClusterPalette(colorCount: number): readonly string[] {
    const candidates = new Set<string>();
    for (const lightness of [42, 57, 72]) {
        for (const chroma of [35, 55, 75]) {
            for (let hue = 0; hue < 360; hue += 10) {
                const color = hcl(hue, chroma, lightness).rgb();
                if (color.displayable()) candidates.add(color.formatHex());
            }
        }
    }
    const palette = ["#2563a6"];
    candidates.delete(palette[0]);
    const remaining = [...candidates].sort().map((color) => ({ color, distance: Infinity }));
    while (palette.length < colorCount && remaining.length) {
        const last = palette[palette.length - 1];
        for (const candidate of remaining) candidate.distance = Math.min(candidate.distance, colorDistance(candidate.color, last));
        const best = remaining.reduce((index, item, i) => item.distance > remaining[index].distance ? i : index, 0);
        palette.push(remaining.splice(best, 1)[0].color);
    }
    return palette;
}


export const CLUSTER_COLORS =
    createDistinctClusterPalette(64);

const modelColors = new Map<number, string>();

// Use one model-wide palette so filtering and zooming cannot change cluster colours.
export function configureClusterColors(
    artists: readonly { cluster: number; x: number; y: number }[],
): void {
    const centres = new Map<number, { x: number; y: number; count: number }>();
    for (const artist of artists) {
        if (artist.cluster < 0 || !Number.isFinite(artist.x + artist.y)) continue;
        const point = centres.get(artist.cluster) ?? { x: 0, y: 0, count: 0 };
        point.x += artist.x;
        point.y += artist.y;
        point.count += 1;
        centres.set(artist.cluster, point);
    }
    const ids = [...centres.keys()].sort((a, b) => a - b);
    for (const point of centres.values()) {
        point.x /= point.count;
        point.y /= point.count;
    }
    const edges = new Map<string, { a: number; b: number; weight: number }>();
    for (const a of ids) {
        const first = centres.get(a)!;
        const nearest = ids.filter((b) => a !== b).sort((b, c) => {
            const second = centres.get(b)!;
            const third = centres.get(c)!;
            return Math.hypot(first.x - second.x, first.y - second.y)
                - Math.hypot(first.x - third.x, first.y - third.y) || b - c;
        }).slice(0, 4);
        nearest.forEach((b, rank) => {
            const key = `${Math.min(a, b)}:${Math.max(a, b)}`;
            const weight = [4, 2, 1, 0.5][rank];
            const existing = edges.get(key);
            if (!existing || weight > existing.weight) edges.set(key, { a, b, weight });
        });
    }
    const neighbours = (id: number) => [...edges.values()].filter((e) => e.a === id || e.b === id);
    const order = [...ids].sort((a, b) =>
        neighbours(b).reduce((sum, e) => sum + e.weight, 0)
        - neighbours(a).reduce((sum, e) => sum + e.weight, 0) || a - b,
    );
    const assigned = new Map<number, string>();
    const available = new Set(CLUSTER_COLORS.slice(0, ids.length));
    for (const id of order) {
        const related = neighbours(id).filter((e) => assigned.has(e.a === id ? e.b : e.a));
        const score = (color: string) => related.length
            ? Math.min(...related.map((e) => colorDistance(color, assigned.get(e.a === id ? e.b : e.a)!) / Math.sqrt(e.weight)))
            : Math.min(200, ...[...assigned.values()].map((c) => colorDistance(color, c)));
        const color = [...available].sort((a, b) => score(b) - score(a) || a.localeCompare(b))[0]
            ?? generatedClusterColor(id);
        assigned.set(id, color);
        available.delete(color);
    }
    const cost = () => [...edges.values()].reduce((sum, e) =>
        sum + e.weight / Math.max(1, colorDistance(assigned.get(e.a)!, assigned.get(e.b)!)) ** 2, 0);
    let best = cost();
    for (let pass = 0; pass < 3; pass += 1) {
        let improved = false;
        for (let i = 0; i < ids.length; i += 1) {
            for (let j = i + 1; j < ids.length; j += 1) {
                const a = ids[i], b = ids[j];
                const ca = assigned.get(a)!, cb = assigned.get(b)!;
                assigned.set(a, cb); assigned.set(b, ca);
                const candidate = cost();
                if (candidate < best - 1e-10) { best = candidate; improved = true; }
                else { assigned.set(a, ca); assigned.set(b, cb); }
            }
        }
        if (!improved) break;
    }
    modelColors.clear();
    for (const [id, color] of assigned) modelColors.set(id, color);
}


function generatedClusterColor(
    cluster: number,
): string {
    const goldenAngle =
        137.50776405003785;

    const hue =
        (
            11
            + cluster * goldenAngle
        ) % 360;

    const saturation =
        cluster % 2 === 0
            ? 78
            : 68;

    const lightness =
        cluster % 3 === 0
            ? 42
            : cluster % 3 === 1
                ? 52
                : 59;

    return hslToHex(
        hue,
        saturation,
        lightness,
    );
}


export function clusterColor(
    cluster: number,
): string {
    if (
        !Number.isFinite(cluster)
        || cluster < 0
    ) {
        return NOISE_COLOR;
    }

    const clusterIndex =
        Math.trunc(cluster);

    return (
        modelColors.get(clusterIndex) ?? CLUSTER_COLORS[
            clusterIndex
            ]
        ?? generatedClusterColor(
            clusterIndex,
        )
    );
}


function hexToRgb(
    color: string,
): RgbColor | null {
    const match =
        /^#([0-9a-f]{6})$/i.exec(
            color,
        );

    if (!match) {
        return null;
    }

    const hex =
        match[1];

    return {
        red: Number.parseInt(
            hex.slice(0, 2),
            16,
        ),
        green: Number.parseInt(
            hex.slice(2, 4),
            16,
        ),
        blue: Number.parseInt(
            hex.slice(4, 6),
            16,
        ),
    };
}


function relativeLuminance(
    color: string,
): number | null {
    const rgb =
        hexToRgb(
            color,
        );

    if (!rgb) {
        return null;
    }

    const channels = [
        rgb.red,
        rgb.green,
        rgb.blue,
    ].map(
        (channel) => {
            const normalized =
                channel / 255;

            return normalized <= 0.04045
                ? normalized / 12.92
                : Math.pow(
                    (
                        normalized
                        + 0.055
                    ) / 1.055,
                    2.4,
                );
        },
    );

    return (
        channels[0] * 0.2126
        + channels[1] * 0.7152
        + channels[2] * 0.0722
    );
}


export function clusterTextColor(
    cluster: number,
): "#111827" | "#FFFFFF" {
    const luminance =
        relativeLuminance(
            clusterColor(
                cluster,
            ),
        );

    if (luminance === null) {
        return "#FFFFFF";
    }

    return luminance > 0.42
        ? "#111827"
        : "#FFFFFF";
}


export function clusterPointOutlineColor(
    cluster: number,
): string {
    if (
        !Number.isFinite(cluster)
        || cluster < 0
    ) {
        return "rgba(55, 65, 81, 0.26)";
    }

    return clusterTextColor(cluster)
    === "#111827"
        ? "rgba(17, 24, 39, 0.78)"
        : "rgba(255, 255, 255, 0.90)";
}
