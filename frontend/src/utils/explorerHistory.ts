import type { ArtistEmbedding2D, ViewMode, GenderFilterValue, GroupMembershipFilter, ClusterStatusFilter } from "../types/embedding";

export type HistoryMode = "overview" | "cluster" | "artist" | "compare" | "cluster-compare";
export type ExplorerFilters = {
    clusters: number[]; groups: string[]; locations: string[];
    membership: GroupMembershipFilter; status: ClusterStatusFilter;
    genders: GenderFilterValue[]; years: [number, number] | null;
    minimumItems: number; minimumMembership: number;
};
export type ExplorerSelection = {
    artist: string | null; cluster: number | null;
    comparisonArtist: string | null; comparisonCluster: number | null;
    mode: HistoryMode; view: ViewMode;
};

export function readExplorerSelection(params: URLSearchParams, artists: readonly ArtistEmbedding2D[]): ExplorerSelection {
    const artist = artists.find((a) => a.id === params.get("artist"));
    const validCluster = (key: string) => {
        const raw = params.get(key);
        const value = raw === null ? NaN : Number(raw);
        return Number.isInteger(value) && value >= 0 && artists.some((a) => a.cluster === value) ? value : null;
    };
    const cluster = artist?.cluster ?? validCluster("cluster");
    const comparison = artists.find((a) => a.id === params.get("compare") && a.id !== artist?.id);
    const otherCluster = validCluster("cluster_b");
    const rawMode = params.get("mode");
    let mode: HistoryMode = artist ? "overview" : cluster !== null ? "cluster" : "overview";
    if (rawMode === "overview") mode = rawMode;
    if (rawMode === "artist" && artist) mode = rawMode;
    if (rawMode === "cluster" && cluster !== null && cluster >= 0) mode = rawMode;
    if (rawMode === "compare" && artist) mode = rawMode;
    if (rawMode === "cluster-compare" && cluster !== null && cluster >= 0) mode = rawMode;
    return {
        artist: artist?.id ?? null, cluster,
        comparisonArtist: comparison?.id ?? null,
        comparisonCluster: otherCluster !== cluster ? otherCluster : null,
        mode, view: params.get("view") === "3d" ? "3d" : "2d",
    };
}

export function writeExplorerSelection(selection: ExplorerSelection, model: string): URLSearchParams {
    const params = new URLSearchParams({ model });
    if (selection.cluster !== null && selection.cluster >= 0) params.set("cluster", String(selection.cluster));
    if (selection.artist) params.set("artist", selection.artist);
    if (selection.comparisonArtist) params.set("compare", selection.comparisonArtist);
    if (selection.mode === "cluster-compare" && selection.comparisonCluster !== null) params.set("cluster_b", String(selection.comparisonCluster));
    if (selection.mode !== "overview" || selection.artist || (selection.cluster !== null && selection.cluster >= 0)) params.set("mode", selection.mode);
    if (selection.view === "3d") params.set("view", "3d");
    return params;
}

export function readExplorerFilters(state: unknown): ExplorerFilters {
    const raw = (state as { explorerFilters?: Partial<ExplorerFilters> } | null)?.explorerFilters ?? {};
    return {
        clusters: Array.isArray(raw.clusters) ? raw.clusters.filter((n) => Number.isInteger(n) && n >= 0) : [],
        groups: Array.isArray(raw.groups) ? raw.groups.filter((v) => typeof v === "string") : [],
        locations: Array.isArray(raw.locations) ? raw.locations.filter((v) => typeof v === "string") : [],
        membership: raw.membership === "member" || raw.membership === "not-member" ? raw.membership : "all",
        status: raw.status === "clustered" || raw.status === "noise" ? raw.status : "all",
        genders: Array.isArray(raw.genders) ? raw.genders.filter((v) => ["F", "M", "UNKNOWN"].includes(v)) : [],
        years: Array.isArray(raw.years) && raw.years.length === 2 && raw.years.every(Number.isFinite) ? raw.years : null,
        minimumItems: Number.isFinite(raw.minimumItems) ? Math.max(0, raw.minimumItems!) : 0,
        minimumMembership: Number.isFinite(raw.minimumMembership) ? Math.max(0, Math.min(1, raw.minimumMembership!)) : 0,
    };
}
