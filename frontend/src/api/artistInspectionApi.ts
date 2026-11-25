import {
    buildQuery,
    getJson,
} from "./http";

import type {
    ArtistInspectionResponse,
    RelationshipPage,
    RelationshipQuery,
} from "../types/artistInspection";


export function fetchArtistInspection(
    artistId: string,
    depth = 2,
    limit = 350,
    signal?: AbortSignal,
): Promise<ArtistInspectionResponse> {
    const query = buildQuery({
        depth,
        limit,
    });

    return getJson<ArtistInspectionResponse>(
        `/artist-inspection/${encodeURIComponent(artistId)}${query}`,
        signal,
    );
}

export function fetchArtistInspectionDetails(artistId: string, signal?: AbortSignal) {
    return getJson<ArtistInspectionResponse>(
        `/artist-inspection/${encodeURIComponent(artistId)}?include_graph=false`, signal,
    );
}

export function fetchArtistRelationships(
    artistId: string,
    sourceKey: string | null,
    query: RelationshipQuery,
    signal?: AbortSignal,
    pageSize = 40,
): Promise<RelationshipPage> {
    return getJson<RelationshipPage>(
        `/artist-inspection/${encodeURIComponent(artistId)}/relationships${buildQuery({
            source_key: sourceKey, ...query, page_size: pageSize,
        })}`, signal,
    );
}
