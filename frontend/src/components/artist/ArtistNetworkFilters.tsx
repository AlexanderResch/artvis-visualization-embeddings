import { Accordion, AccordionDetails, AccordionSummary, Box, Button, MenuItem, TextField, Typography } from "@mui/material";
import type { ArtistNetworkController } from "../../hooks/useArtistNetwork";
import type { NetworkFilters } from "../../utils/compactNetwork";

export function ArtistNetworkFilters({ network }: { network: ArtistNetworkController }) {
    const { filters, dispatch, data, state } = network;
    function filter(patch: Partial<NetworkFilters>) { dispatch({ type: "filter", patch }); }
    return <Accordion disableGutters defaultExpanded sx={{ mb: 1, border: "1px solid", borderColor: "divider", boxShadow: "none", "&::before": { display: "none" } }}>
        <AccordionSummary expandIcon={<span>▾</span>} sx={{ px: 1.25, bgcolor: "action.hover" }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>Network filters</Typography>
        </AccordionSummary>
        <AccordionDetails sx={{ px: 1.25, py: 1, display: "grid", gap: 1.25 }}>
            <Typography variant="caption" color="text.secondary" noWrap title={state.middle?.node.label ?? data?.source.label}>
                {state.middle ? `Connections of ${state.middle.node.label}` : "Connections of the selected Artist"}
            </Typography>
            <TextField label="Find related entity" size="small" value={filters.search} placeholder="Name or ID"
                onChange={(event) => filter({ search: event.target.value })} />
            <TextField select size="small" label="Entity type" value={filters.entity_type}
                slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
                onChange={(event) => filter({ entity_type: event.target.value })}>
                <MenuItem value="">All entity types</MenuItem>
                {Array.from(new Set([...(data?.entity_type_counts.map((item) => item.type) ?? []), ...(filters.entity_type ? [filters.entity_type] : [])])).map((type) =>
                    <MenuItem key={type} value={type}>{type}</MenuItem>)}
            </TextField>
            <TextField select size="small" label="Relationship type" value={filters.relation_type}
                slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
                onChange={(event) => filter({ relation_type: event.target.value })}>
                <MenuItem value="">All relationships</MenuItem>
                {Array.from(new Set([...(data?.relationship_types ?? []), ...(filters.relation_type ? [filters.relation_type] : [])])).map((type) =>
                    <MenuItem key={type} value={type}>{type}</MenuItem>)}
            </TextField>
            <TextField select size="small" label="Relationship direction" value={filters.direction}
                onChange={(event) => filter({ direction: event.target.value as NetworkFilters["direction"] })}>
                <MenuItem value="all">All directions</MenuItem><MenuItem value="incoming">Incoming ←</MenuItem>
                <MenuItem value="outgoing">Outgoing →</MenuItem><MenuItem value="self">Self-loops ↻</MenuItem>
            </TextField>
            <TextField select size="small" label="Entity order" value={filters.sort}
                onChange={(event) => filter({ sort: event.target.value as NetworkFilters["sort"] })}>
                <MenuItem value="name">Name (A–Z)</MenuItem><MenuItem value="relationships">Most relationships</MenuItem>
            </TextField>
            <Box sx={{ display: "flex", gap: 0.5, flexWrap: "wrap" }}>
                <Button size="small" onClick={() => dispatch({ type: "clearFilters" })}>Reset network filters</Button>
                {state.middle && <Button size="small" onClick={() => dispatch({ type: "root" })}>Back to Artist</Button>}
            </Box>
        </AccordionDetails>
    </Accordion>;
}
