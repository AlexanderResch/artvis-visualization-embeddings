import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useSearchParams } from "react-router";
import type { ExplorerContextValue } from "../context/ExplorerContext";
import type { ArtistEmbedding2D } from "../types/embedding";
import { readExplorerFilters, readExplorerSelection, writeExplorerSelection, type ExplorerFilters, type HistoryMode } from "../utils/explorerHistory";

export function useExplorerNavigation({ artists, ready, model, explorer, mode, comparisonArtistId, comparisonClusterId,
    setMode, setComparisonArtistId, setComparisonClusterId, setComparisonSelectionActive }: {
    artists: ArtistEmbedding2D[]; ready: boolean; model: string; explorer: ExplorerContextValue;
    mode: HistoryMode; comparisonArtistId: string | null; comparisonClusterId: number | null;
    setMode: (mode: HistoryMode) => void; setComparisonArtistId: (id: string | null) => void;
    setComparisonClusterId: (id: number | null) => void; setComparisonSelectionActive: (active: boolean) => void;
}) {
    const location = useLocation();
    const [params, setParams] = useSearchParams();
    const handledKey = useRef<string | null>(null);
    const restoring = useRef<string | null>(null);
    const pendingWrite = useRef<string | null>(null);
    const popRevision = useRef(0);
    const [popEpoch, setPopEpoch] = useState(0);
    useEffect(() => {
        const onPop = () => {
            // A rapid Back can reuse handledKey before React renders the pushed entry.
            popRevision.current += 1;
            setPopEpoch(popRevision.current);
            handledKey.current = null;
            pendingWrite.current = null;
        };
        window.addEventListener("popstate", onPop);
        return () => window.removeEventListener("popstate", onPop);
    }, []);
    const selection = useMemo(() => ({ artist: explorer.selectedArtistId, cluster: explorer.selectedClusterId,
        comparisonArtist: comparisonArtistId, comparisonCluster: comparisonClusterId, mode, view: explorer.viewMode }),
        [explorer.selectedArtistId, explorer.selectedClusterId, comparisonArtistId, comparisonClusterId, mode, explorer.viewMode]);
    const filters: ExplorerFilters = useMemo(() => ({
        clusters: explorer.selectedClusters, groups: explorer.selectedGroupIds, locations: explorer.selectedLocationIds,
        membership: explorer.groupMembership, status: explorer.clusterStatus, genders: explorer.selectedGenders,
        years: explorer.yearRange, minimumItems: explorer.minimumExhibitedItems, minimumMembership: explorer.minimumMembership,
    }), [explorer.selectedClusters, explorer.selectedGroupIds, explorer.selectedLocationIds, explorer.groupMembership,
        explorer.clusterStatus, explorer.selectedGenders, explorer.yearRange, explorer.minimumExhibitedItems, explorer.minimumMembership]);
    const signature = JSON.stringify({ selection, filters });

    useEffect(() => {
        if (!ready || handledKey.current === location.key) return;
        handledKey.current = location.key;
        const next = readExplorerSelection(params, artists);
        const saved = readExplorerFilters(location.state);
        restoring.current = JSON.stringify({ selection: next, filters: saved });
        explorer.setSelectedArtistId(next.artist);
        explorer.setSelectedClusterId(next.cluster);
        explorer.setViewMode(next.view);
        explorer.setSelectedClusters(saved.clusters);
        explorer.setSelectedGroupIds(saved.groups);
        explorer.setSelectedLocationIds(saved.locations);
        explorer.setGroupMembership(saved.membership);
        explorer.setClusterStatus(saved.status);
        explorer.setSelectedGenders(saved.genders);
        explorer.setYearRange(saved.years);
        explorer.setMinimumExhibitedItems(saved.minimumItems);
        explorer.setMinimumMembership(saved.minimumMembership);
        setMode(next.mode);
        setComparisonArtistId(next.comparisonArtist);
        setComparisonClusterId(next.comparisonCluster);
        setComparisonSelectionActive(next.mode === "compare" && !next.comparisonArtist);
    }, [ready, popEpoch, location.key, location.state, params, artists, explorer, setMode, setComparisonArtistId, setComparisonClusterId, setComparisonSelectionActive]);

    useEffect(() => {
        if (!ready || handledKey.current === null) return;
        const wasRestoring = restoring.current !== null;
        if (wasRestoring && restoring.current !== signature) return;
        restoring.current = null;
        const next = writeExplorerSelection(selection, model);
        const savedFilters = JSON.stringify(readExplorerFilters(location.state));
        const stateInitialised = Boolean((location.state as { explorerFilters?: unknown } | null)?.explorerFilters);
        if (next.toString() === params.toString() && savedFilters === JSON.stringify(filters) && stateInitialised) return;
        const writeKey = `${location.key}:${next}:${JSON.stringify(filters)}`;
        const revision = popRevision.current;
        const commit = () => {
            if (popRevision.current !== revision || pendingWrite.current === writeKey) return;
            pendingWrite.current = writeKey;
            setParams(next, {
                replace: wasRestoring,
                state: { ...location.state, explorerFilters: filters },
                preventScrollReset: true,
            });
        };
        // Debounce filter changes into one history entry.
        if (!wasRestoring && next.toString() === params.toString()) {
            const timer = window.setTimeout(commit, 250);
            return () => window.clearTimeout(timer);
        }
        commit();
    }, [ready, signature, model, params, location.key, location.state, selection, filters, setParams]);
}
