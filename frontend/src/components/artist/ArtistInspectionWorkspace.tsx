import { Alert, Box, Button, CircularProgress, Typography } from "@mui/material";
import type { ArtistInspectionResponse } from "../../types/artistInspection";
import type { ArtistEmbedding2D } from "../../types/embedding";
import { ArtistActivityTimeline } from "./ArtistActivityTimeline";
import { ArtistCompactNetwork } from "./ArtistCompactNetwork";
import type { ArtistNetworkController } from "../../hooks/useArtistNetwork";

function VisualizationSection({ title, description, children, compact = false }: {
    title: string; description: string; children: React.ReactNode; compact?: boolean;
}) {
    return <Box sx={{ minWidth: 0, width: "100%", maxWidth: compact ? 520 : undefined, justifySelf: "center", height: 410, display: "flex", flexDirection: "column", border: "1px solid", borderColor: "divider", borderRadius: 2,
        backgroundColor: "background.paper", overflow: "hidden" }}>
        <Box sx={{ px: 1.5, py: 1, borderBottom: "1px solid", borderColor: "divider" }}>
            <Typography variant="subtitle1" component="h2" title={description} sx={{ fontWeight: 800 }}>{title}</Typography>
        </Box>
        <Box sx={{ flex: 1, minHeight: 0 }}>{children}</Box>
    </Box>;
}

export function ArtistInspectionWorkspace({
    artist, inspection, loading, error, artistClusterById, timelineBinSize, onSelectArtist, network, onRetry,
}: {
    artist: ArtistEmbedding2D;
    inspection: ArtistInspectionResponse | null;
    loading: boolean;
    error: string | null;
    artistClusterById: ReadonlyMap<string, number>;
    timelineBinSize: 1 | 5 | 10;
    onSelectArtist: (artistId: string) => void;
    network: ArtistNetworkController;
    onRetry: () => void;
}) {
    return <Box sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "repeat(2, minmax(0, 1fr))" }, gap: 1, p: 1 }}>
        <VisualizationSection compact title="Artist network" description="Grouped neighbours · select a type to explore all entries.">
            {inspection ? <ArtistCompactNetwork key={inspection.artist_id}
                network={network}
                root={{ key: inspection.artist.key, entity_id: inspection.artist.entity_id,
                    type: "Artist", label: inspection.artist.display_name, properties: inspection.artist.properties, depth: 0 }}
                clusters={artistClusterById} onSelectArtist={onSelectArtist} />
                : error ? <Alert severity="error" action={<Button size="small" aria-label="Retry Artist context" onClick={onRetry}>Retry</Button>}>{error}</Alert>
                    : <Box sx={{ p: 3 }}>{loading ? <CircularProgress aria-label="Loading Artist context" />
                        : <Alert severity="info">Artist inspection data is not available.</Alert>}</Box>}
        </VisualizationSection>
        <VisualizationSection title="Exhibition activity timeline" description="Dated exhibition activity aggregated over the selected time interval.">
            {inspection ? <ArtistActivityTimeline years={inspection.timeline.years}
                undatedCount={inspection.timeline.undated_count} binSize={timelineBinSize}
                birthYear={artist.birth_year} deathYear={artist.death_year} />
                : <Typography sx={{ p: 2 }} variant="body2">{error ?? "Loading exhibition activity…"}</Typography>}
        </VisualizationSection>
    </Box>;
}
