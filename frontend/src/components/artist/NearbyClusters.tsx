import { Alert, Box, Button, CircularProgress, Typography } from "@mui/material";
import { useCallback } from "react";
import { getJson } from "../../api/http";
import { useAsyncResource } from "../../hooks/useAsyncResource";
import { clusterColor } from "../../visualization/colors";

type NearbyResponse = {
    model: string; is_noise: boolean; dimensions: number; normalization: string; representation: string;
    candidates: { cluster: number; artist_count: number; distance: number; neighbour_count: number; nearest_artist_name: string }[];
};

export function NearbyClusters({ artistId, onInspectCluster }: { artistId: string; onInspectCluster?: (cluster: number) => void }) {
    const request = useCallback((signal: AbortSignal) => getJson<NearbyResponse>(`/artists/${encodeURIComponent(artistId)}/nearby-clusters`, signal), [artistId]);
    const { data, loading, error, reload } = useAsyncResource(request);
    return <Box sx={{ mt: 1.5, py: 1.25, borderTop: "1px solid", borderBottom: "1px solid", borderColor: "divider" }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>Nearby clusters</Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
            Exploratory alternatives. This Artist remains unassigned; proximity does not establish membership or historical affiliation.
        </Typography>
        {loading && <CircularProgress size={20} aria-label="Loading nearby clusters" sx={{ m: 1 }} />}
        {error && <Alert severity="info" sx={{ mt: 1 }}>{error}<Button size="small" onClick={reload}>Retry</Button></Alert>}
        {data && data.candidates.length === 0 && <Typography variant="body2" sx={{ mt: 1 }}>No computed clusters are available for this comparison.</Typography>}
        {data?.candidates.map((item, index) => <Box key={item.cluster} sx={{ display: "flex", alignItems: "center", gap: 1, py: 0.8 }}>
            <Box sx={{ width: 10, height: 10, flexShrink: 0, borderRadius: "50%", backgroundColor: clusterColor(item.cluster) }} />
            <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="body2" sx={{ fontWeight: index === 0 ? 700 : 500 }}>
                    Cluster {item.cluster} · {item.artist_count.toLocaleString()} artists
                </Typography>
                <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
                    Distance {item.distance.toFixed(3)} · nearest member: {item.nearest_artist_name}
                </Typography>
            </Box>
            {onInspectCluster && <Button size="small" aria-label={`Inspect nearby Cluster ${item.cluster}`} onClick={() => onInspectCluster(item.cluster)}>Inspect</Button>}
        </Box>)}
        {data && <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
            Ranked by mean distance to up to five nearest members in the {data.normalization === "L2" ? "L2-normalised " : ""}{data.representation} clustering space ({data.dimensions} dimensions), not the map. Smaller distances mean nearer clusters.
        </Typography>}
    </Box>;
}
