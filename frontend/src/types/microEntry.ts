export const MICRO_ENTRY_VIEW_GROUPS = [
    { group: "Embedding map", labels: ["2D embedding map", "3D embedding map"] },
    { group: "Cluster inspection", labels: ["Cluster member table", "Cluster statistics and shared context"] },
    { group: "Artist inspection", labels: ["Artist details and recorded memberships", "Similar Artists and embedding similarity", "Nearby clusters for a Noise Artist"] },
    { group: "Graph and activity", labels: ["Artist network", "Selected recorded connection", "Exhibition activity timeline"] },
    { group: "Comparison", labels: ["Artist comparison: similarity", "Artist comparison: shared and different context", "Connecting paths", "Cluster comparison"] },
    { group: "Exploration controls", labels: ["Artist search", "Filters", "Navigation and reset"] },
] as const;

export const MICRO_ENTRY_VIEWS: readonly string[] = MICRO_ENTRY_VIEW_GROUPS.flatMap((item) => [...item.labels]);

export function microEntryViewGroup(label: string): string {
    return MICRO_ENTRY_VIEW_GROUPS.find((item) => (item.labels as readonly string[]).includes(label))?.group
        ?? "Other or earlier labels";
}

export type MicroEntryContext = Record<string, unknown>;

export type MicroEntry = {
    entry_id: string;
    version: number;
    version_count: number;
    created_at: string;
    updated_at: string;
    pattern: string;
    views: string[];
    explanation: string;
    context: MicroEntryContext;
    capture_id: string;
};

export type ScreenshotCapture = {
    capture_id: string;
    captured_at: string;
};

