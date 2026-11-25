import {
    Alert, Box, Button, Chip, LinearProgress, List, ListItemButton,
    MenuItem, Pagination, TextField, Typography,
} from "@mui/material";
import { useCallback, useEffect, useRef, useState } from "react";
import { fetchArtistRelationships } from "../../api/artistInspectionApi";
import { useAsyncResource } from "../../hooks/useAsyncResource";
import type {
    ArtistInspectionNode, RecordedRelationship, RelatedEntity,
    RelationshipPage, RelationshipQuery,
} from "../../types/artistInspection";
import { clusterColor } from "../../visualization/colors";
import { entityTypeColor } from "../../visualization/entityColors";
import { EntityShapeIcon } from "../ui/EntityShapeIcon";

const initialQuery: RelationshipQuery = {
    search: "", entity_type: "", relation_type: "", direction: "all", sort: "name", page: 1,
};

function relationshipLabel(relationship: RecordedRelationship): string {
    const arrow = { incoming: "←", outgoing: "→", self: "↻" }[relationship.direction];
    return `${arrow} ${relationship.type}${relationship.count > 1 ? ` × ${relationship.count.toLocaleString()}` : ""}`;
}

function EntityLabel({ node, clusters }: {
    node: ArtistInspectionNode; clusters: ReadonlyMap<string, number>;
}) {
    const cluster = node.type === "Artist" ? clusters.get(node.entity_id) : undefined;
    return <Box sx={{ display: "flex", alignItems: "flex-start", gap: 0.75 }}>
        <Box sx={{ pt: 0.5 }}><EntityShapeIcon entityType={node.type}
            color={cluster === undefined ? entityTypeColor(node.type) : clusterColor(cluster)} /></Box>
        <Box sx={{ minWidth: 0 }}>
            <Typography variant="body2" sx={{ fontWeight: 700, overflowWrap: "anywhere" }}>{node.label}</Typography>
            <Typography variant="caption" color="text.secondary">
                {node.type} · ID {node.entity_id}
                {cluster !== undefined ? ` · ${cluster < 0 ? "Noise" : `Cluster ${cluster}`}` : ""}
            </Typography>
        </Box>
    </Box>;
}

function RelationshipColumn({ artistId, source, title, selectedKey, clusters, onSelect }: {
    artistId: string;
    source: ArtistInspectionNode;
    title: string;
    selectedKey?: string;
    clusters: ReadonlyMap<string, number>;
    onSelect: (entry: RelatedEntity) => void;
}) {
    const [query, setQuery] = useState<RelationshipQuery>(initialQuery);
    const [previousPage, setPreviousPage] = useState<RelationshipPage | null>(null);
    const listRef = useRef<HTMLUListElement>(null);
    const load = useCallback((signal: AbortSignal) =>
        fetchArtistRelationships(artistId, source.key, query, signal), [artistId, source.key, query]);
    const resource = useAsyncResource(load, 180);
    if (resource.data && previousPage !== resource.data) setPreviousPage(resource.data);
    const data = resource.data ?? previousPage;
    useEffect(() => { listRef.current?.scrollTo({ top: 0 }); }, [resource.data]);
    function filter(patch: Partial<RelationshipQuery>) {
        setQuery((current) => ({ ...current, ...patch, page: 1 }));
    }
    const first = data && data.entries.length ? (data.page - 1) * data.page_size + 1 : 0;
    const last = data ? (data.page - 1) * data.page_size + data.entries.length : 0;

    return <Box component="section" aria-label={title} sx={{ minWidth: 0, border: "1px solid", borderColor: "divider", borderRadius: 2, overflow: "hidden" }}>
        <Box sx={{ p: 1.5, backgroundColor: "action.hover" }}>
            <Typography variant="subtitle2" component="h3" sx={{ mb: 0.75, fontWeight: 800 }}>{title}</Typography>
            <EntityLabel node={source} clusters={clusters} />
            {data && <Typography variant="caption" sx={{ display: "block", mt: 0.75 }}>
                {data.entity_total.toLocaleString()} related entities · {data.relationship_total.toLocaleString()} recorded relationships
            </Typography>}
        </Box>
        <Box sx={{ p: 1.25, display: "grid", gap: 1 }}>
            <TextField size="small" fullWidth label={`Search ${title.toLowerCase()}`} value={query.search}
                onChange={(event) => filter({ search: event.target.value })} placeholder="Name or ID" />
            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5 }} aria-label={`${title} entity types`}>
                <Chip label={`All${data ? ` · ${data.entity_total.toLocaleString()}` : ""}`} size="small"
                    variant={query.entity_type === "" ? "filled" : "outlined"}
                    aria-pressed={query.entity_type === ""} onClick={() => filter({ entity_type: "" })} />
                {data?.entity_type_counts.map((item) => <Chip key={item.type} size="small"
                    label={`${item.type} · ${item.count.toLocaleString()}`}
                    variant={query.entity_type === item.type ? "filled" : "outlined"}
                    aria-pressed={query.entity_type === item.type} onClick={() => filter({ entity_type: item.type })} />)}
            </Box>
            <Box sx={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: 1 }}>
                <TextField select size="small" label="Relationship type" value={query.relation_type}
                    slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
                    onChange={(event) => filter({ relation_type: event.target.value })}>
                    <MenuItem value="">All relationships</MenuItem>
                    {Array.from(new Set([...(data?.relationship_types ?? []), ...(query.relation_type ? [query.relation_type] : [])])).map((type) =>
                        <MenuItem key={type} value={type}>{type}</MenuItem>)}
                </TextField>
                <TextField select size="small" label="Direction" value={query.direction}
                    onChange={(event) => filter({ direction: event.target.value as RelationshipQuery["direction"] })}>
                    <MenuItem value="all">All directions</MenuItem>
                    <MenuItem value="outgoing">Outgoing →</MenuItem>
                    <MenuItem value="incoming">Incoming ←</MenuItem>
                    <MenuItem value="self">Self-loops ↻</MenuItem>
                </TextField>
            </Box>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                <TextField select size="small" label="Sort by" value={query.sort} sx={{ flex: 1 }}
                    onChange={(event) => filter({ sort: event.target.value as RelationshipQuery["sort"] })}>
                    <MenuItem value="name">Name (A–Z)</MenuItem>
                    <MenuItem value="relationships">Most relationships to this entity</MenuItem>
                </TextField>
                <Button size="small" onClick={() => setQuery(initialQuery)}>Clear filters</Button>
            </Box>
            <Typography variant="caption" color="text.secondary">Arrows are relative to the entity above. Type counts cover its full neighbourhood.</Typography>
        </Box>
        <Box sx={{ height: 3 }}>{resource.loading && <LinearProgress aria-label={`Loading ${title.toLowerCase()}`} />}</Box>
        {resource.error && <Alert severity="error" action={<Button onClick={resource.reload}>Retry</Button>}>{resource.error}</Alert>}
        <Box aria-busy={resource.loading}>
            <Typography component="p" role="status" variant="caption" sx={{ px: 1.5, py: 0.75 }}>
                {resource.loading ? "Updating relationships…" : data
                    ? `${first.toLocaleString()}–${last.toLocaleString()} of ${data.matching_entities.toLocaleString()} matching entities · ${data.matching_relationships.toLocaleString()} matching relationships`
                    : "Loading relationships…"}
            </Typography>
            <List ref={listRef} aria-label={`${title} results`} sx={{ height: 420, overflowY: "auto", p: 0, borderBlock: "1px solid", borderColor: "divider" }}>
                {data?.entries.map((entry) => <ListItemButton key={entry.node.key} alignItems="flex-start"
                    selected={entry.node.key === selectedKey} disabled={resource.loading || !!resource.error}
                    aria-label={`Explore ${entry.node.label}, ${entry.node.type}, ID ${entry.node.entity_id}`}
                    aria-pressed={entry.node.key === selectedKey} onClick={() => onSelect(entry)}
                    sx={{ display: "block", px: 1.5, py: 1, borderBottom: "1px solid", borderColor: "divider" }}>
                    <EntityLabel node={entry.node} clusters={clusters} />
                    <Box sx={{ pl: 2.4, mt: 0.25 }}>
                        {entry.relationships.map((relationship) => <Typography component="span" variant="caption"
                            aria-label={`${relationship.direction} ${relationship.type}, ${relationship.count} recorded relationships`}
                            key={`${relationship.type}-${relationship.direction}`} sx={{ display: "inline-block", mr: 1 }}>
                            {relationshipLabel(relationship)}
                        </Typography>)}
                    </Box>
                </ListItemButton>)}
                {!resource.loading && !resource.error && data?.entries.length === 0 && <Typography sx={{ p: 2 }} variant="body2">
                    {data.entity_total === 0 ? "No recorded relationships for this entity." : "No entities match these filters."}
                </Typography>}
            </List>
            <Box sx={{ p: 1, display: "flex", justifyContent: "center" }}>
                <Pagination size="small" showFirstButton showLastButton count={Math.max(1, data?.page_count ?? 1)}
                    page={query.page} disabled={resource.loading || !!resource.error || !data?.page_count}
                    onChange={(_, page) => setQuery((current) => ({ ...current, page }))}
                    aria-label={`${title} pages`} />
            </Box>
        </Box>
    </Box>;
}

function PathEntity({ node, clusters, onSelectArtist }: {
    node: ArtistInspectionNode; clusters: ReadonlyMap<string, number>; onSelectArtist: (id: string) => void;
}) {
    return <Box sx={{ p: 1.25, border: "1px solid", borderColor: "divider", borderRadius: 1.5, minWidth: 0 }}>
        <EntityLabel node={node} clusters={clusters} />
        {node.type === "Artist" && <Button size="small" sx={{ mt: 0.5 }}
            disabled={!clusters.has(node.entity_id)} onClick={() => onSelectArtist(node.entity_id)}>
            Inspect Artist
        </Button>}
        {node.type === "Artist" && !clusters.has(node.entity_id) && <Typography variant="caption" sx={{ display: "block" }}>
            No embedding in the current model
        </Typography>}
    </Box>;
}

function PathLink({ entry }: { entry: RelatedEntity }) {
    return <Box sx={{ px: 1, py: 0.5, alignSelf: "center", textAlign: "center" }}>
        {entry.relationships.map((relationship) => <Typography variant="caption" component="div"
            aria-label={`${relationship.direction} ${relationship.type}, ${relationship.count} recorded relationships`}
            key={`${relationship.type}-${relationship.direction}`} sx={{ overflowWrap: "anywhere" }}>
            {relationshipLabel(relationship)}
        </Typography>)}
    </Box>;
}

export function ArtistRelationshipBrowser({ artistId, root, clusters, onSelectArtist }: {
    artistId: string; root: ArtistInspectionNode; clusters: ReadonlyMap<string, number>;
    onSelectArtist: (id: string) => void;
}) {
    const [middle, setMiddle] = useState<RelatedEntity | null>(null);
    const [target, setTarget] = useState<RelatedEntity | null>(null);
    return <Box sx={{ p: 1.5 }}>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
            Browse every recorded relationship through the pages. Select an entity on the left to explore all of its connections on the right, including connections to other neighbours. Each column has independent filters.
        </Typography>
        {middle && <Box component="figure" aria-label="Selected recorded connection" sx={{ m: 0, mb: 2 }}>
            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 1 }}>
                <Typography component="figcaption" variant="subtitle2">Selected connection</Typography>
                <Button size="small" onClick={() => { setMiddle(null); setTarget(null); }}>Clear connection</Button>
            </Box>
            <Box sx={{ overflowX: "auto", pb: 0.5 }}>
                <Box sx={{ display: "grid", alignItems: "center", minWidth: target ? 680 : 420,
                    gridTemplateColumns: target ? "1fr 140px 1fr 140px 1fr" : "1fr 160px 1fr" }}>
                    <PathEntity node={root} clusters={clusters} onSelectArtist={onSelectArtist} />
                    <PathLink entry={middle} />
                    <PathEntity node={middle.node} clusters={clusters} onSelectArtist={onSelectArtist} />
                    {target && <><PathLink entry={target} /><PathEntity node={target.node} clusters={clusters} onSelectArtist={onSelectArtist} /></>}
                </Box>
            </Box>
            <Typography variant="caption" color="text.secondary">Recorded relationships along your selection. Arrows indicate their stored direction; × counts parallel records. This is not necessarily a shortest path or evidence of personal contact.</Typography>
        </Box>}
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "repeat(2, minmax(0, 1fr))" }, gap: 1.5 }}>
            <RelationshipColumn artistId={artistId} source={root} title="Direct relationships" clusters={clusters}
                selectedKey={middle?.node.key} onSelect={(entry) => { setMiddle(entry); setTarget(null); }} />
            {middle ? <RelationshipColumn key={middle.node.key} artistId={artistId} source={middle.node}
                title="Further relationships" clusters={clusters} selectedKey={target?.node.key} onSelect={setTarget} />
                : <Box sx={{ border: "1px dashed", borderColor: "divider", borderRadius: 2, display: "grid", placeItems: "center", minHeight: 220, p: 3 }}>
                    <Box sx={{ maxWidth: 280, textAlign: "center" }}>
                        <Typography variant="subtitle2" sx={{ mb: 1 }}>Follow a connection</Typography>
                        <Typography variant="body2" color="text.secondary">Select an Artist, Exhibition, Group or Item to explore its relationships here.</Typography>
                    </Box>
                </Box>}
        </Box>
    </Box>;
}
