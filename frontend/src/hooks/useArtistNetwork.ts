import { useCallback, useState } from "react";
import { fetchArtistRelationships } from "../api/artistInspectionApi";
import type { RelationshipPage, RelationshipQuery } from "../types/artistInspection";
import { createNetworkState, networkReducer, type NetworkAction } from "../utils/compactNetwork";
import { useAsyncResource } from "./useAsyncResource";

export function useArtistNetwork(artistId: string | null, identity: string) {
    const [state, setState] = useState(() => createNetworkState(identity));
    if (state.identity !== identity) setState(createNetworkState(identity));
    const sourceKey = state.middle?.node.key ?? null;
    const filters = state.middle ? state.branchFilters : state.rootFilters;
    const entityType = state.view === "picker" ? state.pickerType || filters.entity_type : filters.entity_type;
    const request = useCallback((signal: AbortSignal) => {
        const query: RelationshipQuery = { ...filters, entity_type: entityType, page: state.page };
        return fetchArtistRelationships(artistId!, sourceKey, query, signal, 8);
    }, [artistId, sourceKey, filters, entityType, state.page]);
    const resource = useAsyncResource(artistId ? request : null, 160);
    const scope = `${identity}:${sourceKey ?? "root"}`;
    const [previous, setPrevious] = useState<{ scope: string; data: RelationshipPage } | null>(null);
    if (resource.data && (previous?.data !== resource.data || previous.scope !== scope)) {
        setPrevious({ scope, data: resource.data });
    }
    const data = resource.data ?? (previous?.scope === scope ? previous.data : null);
    return { state, filters, data, loading: resource.loading, error: resource.error, retry: resource.reload,
        dispatch: useCallback((action: NetworkAction) => setState((current) => networkReducer(current, action)), []),
    };
}

export type ArtistNetworkController = ReturnType<typeof useArtistNetwork>;
