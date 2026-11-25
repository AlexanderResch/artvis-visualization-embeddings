export type ArtistInspectionNode = {
    key: string;
    entity_id: string;
    type: string;
    label: string;
    depth: number;
    properties: Record<string, unknown>;
};

export type ArtistInspectionLink = {
    source: string;
    target: string;
    relation: string;
    depth: number;
    count?: number;
};

export type ArtistInspectionNodeTypeCount = {
    type: string;
    count: number;
};

export type RecordedRelationship = {
    type: string;
    direction: "incoming" | "outgoing" | "self";
    count: number;
};

export type RelatedEntity = {
    node: ArtistInspectionNode;
    relationship_count: number;
    relationships: RecordedRelationship[];
};

export type RelationshipQuery = {
    search: string;
    entity_type: string;
    relation_type: string;
    direction: "all" | RecordedRelationship["direction"];
    sort: "name" | "relationships";
    page: number;
};

export type RelationshipPage = {
    artist_id: string;
    source: ArtistInspectionNode;
    entity_total: number;
    relationship_total: number;
    matching_entities: number;
    matching_relationships: number;
    groups: Array<ArtistInspectionNodeTypeCount & {
        relationship_count: number;
        relationships: RecordedRelationship[];
    }>;
    entity_type_counts: ArtistInspectionNodeTypeCount[];
    relationship_types: string[];
    page: number;
    page_size: number;
    page_count: number;
    entries: RelatedEntity[];
};

export type ArtistTopConnection = {
    key: string;
    entity_id: string;
    type: string;
    label: string;
    depth: number;
    connection_count: number;
    relations: string[];
};

export type ArtistTimelineActivity = {
    id: string;
    label: string;
    type: "Exhibition" | string;
    locations: Array<{
        id: string;
        name: string;
    }>;
};

export type ArtistTimelineYear = {
    year: number;
    count: number;
    activities: ArtistTimelineActivity[];
};

export type ArtistCreatedItem = {
    id: string;
    name: string;
    relations: string[];
    year: number | null;
    type: string;
};

export type ArtistExhibitedArtwork = {
    id: string;
    name: string;
    catalogue_id: string | null;
    type: string | null;
    exhibition_id: string;
    exhibition_name: string;
    exhibition_year: number | null;
    locations: Array<{
        id: string;
        name: string;
    }>;
};


export type ArtistExhibition = {
    id: string;
    name: string;
    year: number | null;
    locations: Array<{ id: string; name: string }>;
};


export type ArtistInspectionResponse = {
    artist_id: string;
    artist: {
        key: string;
        entity_id: string;
        display_name: string;
        properties: Record<string, unknown>;
    };
    ego: {
        depth: number;
        coverage?: {
            node_limit: number;
            direct_neighbor_count: number;
            direct_relationship_count: number;
            direct_neighbor_type_counts: ArtistInspectionNodeTypeCount[];
        } | null;
        nodes: ArtistInspectionNode[];
        links: ArtistInspectionLink[];
        node_type_counts: ArtistInspectionNodeTypeCount[];
        relationship_type_counts: ArtistInspectionNodeTypeCount[];
    };
    top_connections: ArtistTopConnection[];
    items: ArtistCreatedItem[];
    items_note: string | null;
    exhibited_artworks: ArtistExhibitedArtwork[];
    exhibited_artworks_note: string | null;
    exhibitions: ArtistExhibition[];
    timeline: {
        years: ArtistTimelineYear[];
        undated_count: number;
        year_min: number | null;
        year_max: number | null;
        activity_type: string;
    };
    note: string;
};
