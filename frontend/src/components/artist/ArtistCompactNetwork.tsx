import {
    Alert, Box, Button, IconButton, LinearProgress, List, ListItem,
    ListItemButton, Tooltip, Typography,
} from "@mui/material";
import { useTheme } from "@mui/material/styles";
import { useId, useState } from "react";
import type { ArtistNetworkController } from "../../hooks/useArtistNetwork";
import type { ArtistInspectionNode, RecordedRelationship, RelatedEntity } from "../../types/artistInspection";
import { networkGroupPositions, networkSummary } from "../../utils/compactNetwork";
import { clusterColor } from "../../visualization/colors";
import { entityTypeColor } from "../../visualization/entityColors";
import { EntityShapeIcon } from "../ui/EntityShapeIcon";

function relationText(edge: RecordedRelationship) {
    return `${{ incoming: "←", outgoing: "→", self: "↻" }[edge.direction]} ${edge.type} × ${edge.count.toLocaleString()}`;
}

function RelationDetails({ edges }: { edges: RecordedRelationship[] }) {
    return <>{edges.map((edge) => <div key={`${edge.type}-${edge.direction}`}>{relationText(edge)}</div>)}</>;
}

function NodeLabel({ node, clusters }: { node: ArtistInspectionNode; clusters: ReadonlyMap<string, number> }) {
    const cluster = node.type === "Artist" ? clusters.get(node.entity_id) : undefined;
    return <><Box sx={{ display: "flex", justifyContent: "center", mb: 0.25 }}>
        <EntityShapeIcon entityType={node.type} color={cluster === undefined ? entityTypeColor(node.type) : clusterColor(cluster)} />
    </Box><Typography variant="caption" component="div" sx={{ fontWeight: 700, lineHeight: 1.25,
        display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", overflowWrap: "anywhere" }}>
        {node.label}
    </Typography><Typography variant="caption" color="text.secondary" sx={{ lineHeight: 1.2 }}>{node.type}</Typography></>;
}

function ConnectionView({ root, network, clusters, onSelectArtist }: {
    root: ArtistInspectionNode; network: ArtistNetworkController;
    clusters: ReadonlyMap<string, number>; onSelectArtist: (id: string) => void;
}) {
    const theme = useTheme();
    const marker = useId().replaceAll(":", "");
    const { middle, target } = network.state;
    if (!middle) return null;
    const entries = target ? [middle, target] : [middle];
    const nodes = [root, ...entries.map((entry) => entry.node)];
    const centers = target ? [62, 220, 378] : [110, 330];
    const lineColor = theme.palette.text.secondary;
    return <Box component="figure" aria-label="Selected recorded connection" sx={{ m: 0, position: "absolute", inset: 0 }}>
        <Typography component="figcaption" variant="caption" sx={{ position: "absolute", top: 4, left: 12 }}>
            Selected connection · hover for relationship details
        </Typography>
        <svg viewBox="0 0 440 280" preserveAspectRatio="none" aria-hidden="true" style={{ width: "100%", height: "100%", position: "absolute" }}>
            <defs>
                <marker id={`${marker}-end`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                    <path d="M 0 0 L 10 5 L 0 10 z" fill={lineColor} />
                </marker>
            </defs>
            {entries.map((entry, index) => <line key={index} x1={centers[index] + 49} x2={centers[index + 1] - 49} y1={112} y2={112}
                stroke={lineColor} strokeWidth={1.5}
                markerEnd={entry.relationships.some((edge) => edge.direction === "outgoing") ? `url(#${marker}-end)` : undefined}
                markerStart={entry.relationships.some((edge) => edge.direction === "incoming") ? `url(#${marker}-end)` : undefined} />)}
        </svg>
        {nodes.map((node, index) => <Box key={`${node.key}-${index}`} sx={{ position: "absolute", left: `${centers[index] / 4.4}%`, top: "40%",
            transform: "translate(-50%, -50%)", width: "clamp(74px, 24%, 110px)" }}>
            <Tooltip title={<><div>{node.label} · {node.type} · ID {node.entity_id}</div>
                {index > 0 && <RelationDetails edges={entries[index - 1].relationships} />}</>} arrow>
                <Box tabIndex={0} sx={{ p: 0.75, textAlign: "center", border: "1px solid", borderColor: "divider", borderRadius: 2, bgcolor: "background.paper" }}>
                    <NodeLabel node={node} clusters={clusters} />
                </Box>
            </Tooltip>
            {index > 0 && node.type === "Artist" && clusters.has(node.entity_id) && <Button size="small" fullWidth
                onClick={() => node.key === root.key ? network.dispatch({ type: "root" }) : onSelectArtist(node.entity_id)}
                sx={{ position: "absolute", top: "100%", left: 0, mt: 0.25, fontSize: 10, lineHeight: 1.5,
                    whiteSpace: "nowrap", textTransform: "none", minWidth: 0, px: 0.25 }}>Inspect Artist</Button>}
        </Box>)}
        {entries.map((entry, index) => <Tooltip key={index} title={<RelationDetails edges={entry.relationships} />} arrow>
            <Box tabIndex={0} aria-label={entry.relationships.map(relationText).join("; ")}
                sx={{ position: "absolute", left: `${(centers[index] + centers[index + 1]) / 8.8}%`, top: "67%",
                    transform: "translateX(-50%)", textAlign: "center", maxWidth: target ? "26%" : "45%" }}>
                <Typography component="div" variant="caption" color="text.secondary" sx={{ overflowWrap: "anywhere", lineHeight: 1.2,
                    display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                    {entry.relationships.length === 1 ? relationText(entry.relationships[0]) : `${entry.relationship_count.toLocaleString()} records · ${entry.relationships.length} directions/types`}
                </Typography>
            </Box>
        </Tooltip>)}
        <Box sx={{ position: "absolute", bottom: 6, left: 8, right: 8, textAlign: "center" }}>
            <Button size="small" onClick={() => network.dispatch({ type: "overview" })}>Explore {middle.node.type} connections</Button>
            <Typography variant="caption" color="text.secondary" sx={{ display: "block", lineHeight: 1.2 }}>
                Recorded context; not necessarily a shortest path or personal contact.
            </Typography>
        </Box>
    </Box>;
}

function EntityPicker({ network }: { network: ArtistNetworkController }) {
    const { data, state, loading, dispatch } = network;
    const first = data?.entries.length ? (data.page - 1) * data.page_size + 1 : 0;
    const last = data?.entries.length ? first + data.entries.length - 1 : 0;
    const count = data?.page_count ?? 0;
    return <Box sx={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column" }}>
        <Box sx={{ px: 1.25, height: 27, display: "flex", alignItems: "center", flexShrink: 0 }}>
            <Typography variant="caption" role="status" noWrap>
                {loading ? "Loading…" : `${first.toLocaleString()}–${last.toLocaleString()} of ${(data?.matching_entities ?? 0).toLocaleString()} entities`}
                {state.pickerType ? ` · ${state.pickerType}` : ""}
            </Typography>
        </Box>
        <List aria-label="Network entity selection" dense sx={{ py: 0, flex: 1, minHeight: 0, overflowY: "auto", borderBlock: "1px solid", borderColor: "divider" }}>
            {data?.entries.map((entry: RelatedEntity) => <ListItem key={entry.node.key} disablePadding>
                <Tooltip title={<><div>{entry.node.label} · {entry.node.type} · ID {entry.node.entity_id}</div><RelationDetails edges={entry.relationships} /></>} placement="top" arrow>
                    <ListItemButton disabled={loading || !!network.error} onClick={() => dispatch({ type: "select", entry })}
                        aria-label={`Select ${entry.node.label}, ${entry.node.type}, ID ${entry.node.entity_id}`}
                        sx={{ px: 1.25, py: 0.5, gap: 0.75, minHeight: 29 }}>
                        <EntityShapeIcon entityType={entry.node.type} color={entityTypeColor(entry.node.type)} />
                        <Typography variant="body2" noWrap sx={{ flex: 1, fontSize: 12 }}>{entry.node.label}</Typography>
                        <Typography variant="caption" color="text.secondary" aria-label={`${entry.relationship_count} recorded relationships`}>×{entry.relationship_count.toLocaleString()}</Typography>
                    </ListItemButton>
                </Tooltip>
            </ListItem>)}
            {!loading && data?.entries.length === 0 && <ListItem><Typography variant="body2">
                {data.entity_total ? "No entities match the sidebar filters." : "No recorded relationships."}
            </Typography></ListItem>}
        </List>
        <Box component="nav" aria-label="Network entity pages" sx={{ height: 32, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", gap: 0.5 }}>
            <IconButton size="small" aria-label="First entity page" disabled={loading || state.page <= 1 || !!network.error}
                onClick={() => dispatch({ type: "page", page: 1 })}>«</IconButton>
            <IconButton size="small" aria-label="Previous entity page" disabled={loading || state.page <= 1 || !!network.error}
                onClick={() => dispatch({ type: "page", page: state.page - 1 })}>‹</IconButton>
            <Typography variant="caption">{count ? state.page : 0} / {count.toLocaleString()}</Typography>
            <IconButton size="small" aria-label="Next entity page" disabled={loading || state.page >= count || !!network.error}
                onClick={() => dispatch({ type: "page", page: state.page + 1 })}>›</IconButton>
            <IconButton size="small" aria-label="Last entity page" disabled={loading || state.page >= count || !!network.error}
                onClick={() => dispatch({ type: "page", page: count })}>»</IconButton>
        </Box>
    </Box>;
}

export function ArtistCompactNetwork({ root, network, clusters, onSelectArtist }: {
    root: ArtistInspectionNode; network: ArtistNetworkController; clusters: ReadonlyMap<string, number>;
    onSelectArtist: (id: string) => void;
}) {
    const theme = useTheme();
    const [typePage, setTypePage] = useState(0);
    const { data, state, loading, dispatch } = network;
    const source = state.middle?.node ?? root;
    const groups = data?.groups ?? [];
    const page = Math.min(typePage, Math.max(0, Math.ceil(groups.length / 8) - 1));
    const visibleGroups = groups.slice(page * 8, page * 8 + 8);
    const positions = networkGroupPositions(visibleGroups.length);
    const filtered = Boolean(network.filters.search || network.filters.entity_type || network.filters.relation_type || network.filters.direction !== "all");
    return <Box role="region" aria-label="Compact Artist network" sx={{ height: "100%", display: "flex", flexDirection: "column", minHeight: 0 }}>
        <Box sx={{ height: 34, display: "flex", alignItems: "center", gap: 0.5, px: 0.75, flexShrink: 0 }}>
            <IconButton size="small" aria-label={state.view !== "overview" ? "Back to network" : "Return to selected Artist"}
                disabled={state.view === "overview" && !state.middle}
                onClick={() => dispatch({ type: state.view === "overview" ? "root" : "overview" })}>←</IconButton>
            <Tooltip title={source.label}><Typography variant="caption" noWrap sx={{ flex: 1, fontWeight: 700 }}>{source.label}</Typography></Tooltip>
            {state.middle && state.view !== "connection" && <Button size="small" onClick={() => dispatch({ type: "connection" })}>Path</Button>}
            {state.view !== "picker" && <Button size="small" onClick={() => dispatch({ type: "browse" })}>Browse</Button>}
        </Box>
        <Box sx={{ flex: 1, minHeight: 0, position: "relative", borderTop: "1px solid", borderColor: "divider" }} aria-busy={loading}>
            {loading && <LinearProgress aria-label="Loading network relationships" sx={{ position: "absolute", top: 0, left: 0, right: 0, zIndex: 3 }} />}
            {network.error ? <Alert severity="error" sx={{ position: "absolute", inset: 8, overflowY: "auto" }}
                action={<Button onClick={network.retry}>Retry</Button>}>{network.error}</Alert>
                : state.view === "picker" ? <EntityPicker network={network} />
                    : state.view === "connection" && state.middle ? <ConnectionView root={root} network={network} clusters={clusters} onSelectArtist={onSelectArtist} />
                        : <>
                            <svg viewBox="0 0 440 280" preserveAspectRatio="none" aria-hidden="true"
                                style={{ position: "absolute", width: "100%", height: "100%", opacity: loading ? 0.3 : 1 }}>
                                {positions.map((position, index) => <line key={index} x1={220} y1={140} x2={position.x} y2={position.y}
                                    stroke={theme.palette.divider} strokeWidth={2} />)}
                            </svg>
                            <Tooltip title={<><div>{source.label} · {source.type} · ID {source.entity_id}</div>
                                <div>{data?.entity_total.toLocaleString()} related entities · {data?.relationship_total.toLocaleString()} stored relationships</div></>} arrow>
                                <Box tabIndex={0} sx={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%, -50%)",
                                    width: "clamp(88px, 26%, 116px)", p: 0.75, textAlign: "center", border: "1px solid", borderColor: "divider", borderRadius: 3, bgcolor: "background.paper" }}>
                                    <NodeLabel node={source} clusters={clusters} />
                                </Box>
                            </Tooltip>
                            {visibleGroups.map((group, index) => <Tooltip key={group.type}
                                title={<><div>{group.count.toLocaleString()} distinct {group.type} entities · {group.relationship_count.toLocaleString()} records</div><RelationDetails edges={group.relationships} /></>} arrow>
                                <Box component="span" sx={{ position: "absolute", left: `${positions[index].x / 4.4}%`, top: `${positions[index].y / 2.8}%`, transform: "translate(-50%, -50%)",
                                    width: "clamp(72px, 22%, 100px)" }}>
                                <Button disabled={loading} variant="outlined" size="small"
                                    aria-label={`Browse ${group.type}, ${group.count} entities`}
                                    onClick={() => dispatch({ type: "browse", entityType: group.type })}
                                    sx={{ width: "100%", minWidth: 0, height: 44, px: 0.5, py: 0.25,
                                        textTransform: "none", display: "block", borderColor: "divider", bgcolor: "background.paper", color: "text.primary" }}>
                                    <Box sx={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 0.5 }}>
                                        <EntityShapeIcon entityType={group.type} color={entityTypeColor(group.type)} />
                                        <Typography variant="caption" noWrap>{group.type}</Typography>
                                    </Box>
                                    <Typography variant="body2" sx={{ fontWeight: 800, lineHeight: 1.2 }}>{group.count.toLocaleString()}</Typography>
                                </Button></Box>
                            </Tooltip>)}
                            {!loading && groups.length === 0 && <Typography variant="caption" color="text.secondary" sx={{ position: "absolute", bottom: 12, left: 12, right: 12, textAlign: "center" }}>
                                {data?.entity_total ? "No entities match the sidebar filters." : "No recorded relationships."}
                            </Typography>}
                        </>}
        </Box>
        <Box sx={{ minHeight: 25, height: 25, flexShrink: 0, px: 1, display: "flex", alignItems: "center", gap: 0.5, borderTop: "1px solid", borderColor: "divider" }}>
            <Typography variant="caption" noWrap sx={{ flex: 1 }}>
                {networkSummary(data, filtered, loading, network.error)}
            </Typography>
            {groups.length > 8 && state.view === "overview" && <>
                <IconButton size="small" aria-label="Previous entity types" disabled={page === 0} onClick={() => setTypePage(page - 1)}>‹</IconButton>
                <Typography variant="caption">{page + 1}/{Math.ceil(groups.length / 8)}</Typography>
                <IconButton size="small" aria-label="Next entity types" disabled={(page + 1) * 8 >= groups.length} onClick={() => setTypePage(page + 1)}>›</IconButton>
            </>}
        </Box>
    </Box>;
}
