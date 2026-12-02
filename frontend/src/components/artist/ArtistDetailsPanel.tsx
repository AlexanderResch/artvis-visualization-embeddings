import { NearbyClusters } from "./NearbyClusters";
import {
    Accordion,
    AccordionDetails,
    AccordionSummary,
    Alert,
    Box,
    Chip,
    CircularProgress,
    Divider,
    LinearProgress,
    Typography,
} from "@mui/material";

import {
    scaleLinear,
} from "d3";

import type {
    ReactNode,
} from "react";

import type {
    ArtistCreatedItem,
    ArtistExhibitedArtwork,
    ArtistExhibition,
} from "../../types/artistInspection";

import type {
    ArtistContextResponse,
} from "../../types/artistContext";

import type {
    ClusterArtist,
} from "../../types/cluster";

import type {
    SimilarArtist,
} from "../../types/dashboard";

import type {
    ArtistEmbedding2D,
} from "../../types/embedding";

import {
    clusterColor,
    clusterTextColor,
} from "../../visualization/colors";

import {
    genderLabel,
} from "../../metrics/clusterMetrics";


function StatRow({
                     label,
                     value,
                 }: {
    label: string;
    value: string;
}) {
    return (
        <Box
            sx={{
                display: "grid",
                gridTemplateColumns: "minmax(0, 1fr) auto",
                alignItems: "start",
                gap: 2,
                py: 0.7,
            }}
        >
            <Typography
                variant="body2"
                color="text.secondary"
            >
                {label}
            </Typography>

            <Typography
                variant="body2"
                sx={{
                    fontWeight: 700,
                    textAlign: "right",
                    whiteSpace: "nowrap",
                }}
            >
                {value}
            </Typography>
        </Box>
    );
}


function ExpandIndicator() {
    return (
        <Box
            component="span"
            sx={{
                color: "text.secondary",
                fontSize: 20,
                lineHeight: 1,
            }}
        >
            ▾
        </Box>
    );
}


function DetailAccordion({
                             title,
                             count,
                             children,
                             defaultExpanded = false,
                         }: {
    title: string;
    count: ReactNode;
    children: ReactNode;
    defaultExpanded?: boolean;
}) {
    return (
        <Accordion
            disableGutters
            defaultExpanded={
                defaultExpanded
            }
            sx={{
                mb: 1,
                border: "1px solid",
                borderColor: "divider",
                borderRadius:
                    "8px !important",
                boxShadow: "none",
                overflow: "hidden",

                "&::before": {
                    display: "none",
                },

                "&.Mui-expanded": {
                    margin: 0,
                    mb: 1,
                },
            }}
        >
            <AccordionSummary
                expandIcon={
                    <ExpandIndicator />
                }
                sx={{
                    minHeight: 48,
                    px: 1.25,
                    backgroundColor:
                        "action.hover",

                    "&.Mui-expanded": {
                        minHeight: 48,
                    },

                    "& .MuiAccordionSummary-content": {
                        my: 1,
                    },

                    "& .MuiAccordionSummary-content.Mui-expanded": {
                        my: 1,
                    },
                }}
            >
                <Box
                    sx={{
                        width: "100%",
                        display: "flex",
                        alignItems: "center",
                        justifyContent:
                            "space-between",
                        gap: 1,
                        pr: 0.5,
                    }}
                >
                    <Typography
                        variant="subtitle2"
                        sx={{
                            fontWeight: 700,
                        }}
                    >
                        {title}
                    </Typography>

                    <Chip
                        size="small"
                        variant="outlined"
                        label={count}
                        sx={{
                            backgroundColor:
                                "background.paper",
                        }}
                    />
                </Box>
            </AccordionSummary>

            <AccordionDetails
                sx={{
                    px: 1.25,
                    py: 1.25,
                }}
            >
                {children}
            </AccordionDetails>
        </Accordion>
    );
}


function displayName(
    artist:
        ArtistEmbedding2D
        | SimilarArtist,
): string {
    const name =
        typeof artist.display_name === "string"
            ? artist.display_name.trim()
            : "";

    return name
        || artist.entity
        || "Unknown Artist";
}


function lifeYears(
    artist: ArtistEmbedding2D,
): string {
    return `${artist.birth_year ?? "?"}–${artist.death_year ?? "?"}`;
}


type ArtistDetailsPanelProps = {
    onInspectNearbyCluster?: (cluster: number) => void;
    artist: ArtistEmbedding2D;
    clusterArtist: ClusterArtist | null;
    similarArtists?: SimilarArtist[];
    totalSimilarArtistCount?: number;
    similarityThreshold?: number;
    onSelectSimilarArtist?: (
        artistId: string,
    ) => void;
    showSimilarArtists?: boolean;
    artistContext?: ArtistContextResponse | null;
    createdItems?: ArtistCreatedItem[];
    createdItemsLoading?: boolean;
    createdItemsError?: string | null;
    createdItemsNote?: string | null;
    exhibitedArtworks?: ArtistExhibitedArtwork[];
    exhibitedArtworksNote?: string | null;
    exhibitions?: ArtistExhibition[];
};


export function ArtistDetailsPanel({
                                       onInspectNearbyCluster,
                                       artist,
                                       clusterArtist,
                                       similarArtists = [],
                                       totalSimilarArtistCount = 0,
                                       similarityThreshold = 0.7,
                                       onSelectSimilarArtist,
                                       showSimilarArtists = true,
                                       artistContext = null,
                                       createdItems = [],
                                       createdItemsLoading = false,
                                       createdItemsError = null,
                                       createdItemsNote = null,
                                       exhibitedArtworks = [],
                                       exhibitedArtworksNote = null,
                                       exhibitions = [],
                                   }: ArtistDetailsPanelProps) {
    const hasCluster =
        artist.cluster >= 0;

    const color =
        clusterColor(
            artist.cluster,
        );

    const groups =
        artistContext?.groups
        ?? clusterArtist?.groups
        ?? [];

    const locations =
        artistContext?.locations
        ?? clusterArtist?.locations
        ?? [];

    const sortedLocations =
        [...locations].sort(
            (first, second) =>
                second.exhibition_count
                - first.exhibition_count
                || first.name.localeCompare(
                    second.name,
                    undefined,
                    { sensitivity: "base" },
                ),
        );

    const exhibitionCount =
        artistContext?.exhibition_count
        ?? clusterArtist?.exhibition_count
        ?? null;

    const visibleCreatedItems =
        artistContext?.items
        ?? createdItems;

    const visibleCreatedItemsNote =
        artistContext?.items_note
        ?? createdItemsNote;

    const visibleExhibitedArtworks =
        artistContext?.exhibited_artworks
        ?? exhibitedArtworks;

    const visibleExhibitedArtworksNote =
        artistContext?.exhibited_artworks_note
        ?? exhibitedArtworksNote;

    const visibleExhibitions =
        artistContext?.exhibitions
        ?? exhibitions;

    const barScale =
        scaleLinear()
            .domain([
                similarityThreshold,
                1,
            ])
            .range([
                6,
                100,
            ])
            .clamp(true);

    return (
        <Box
            sx={{
                p: 2,
            }}
        >
            <Box
                sx={{
                    display: "flex",
                    alignItems:
                        "flex-start",
                    justifyContent:
                        "space-between",
                    gap: 1,
                    mb: 1,
                }}
            >
                <Box
                    sx={{
                        minWidth: 0,
                    }}
                >
                    <Typography
                        variant="h6"
                        sx={{
                            fontWeight: 800,
                        }}
                    >
                        {displayName(artist)}
                    </Typography>

                </Box>

                <Chip
                    size="small"
                    label={
                        hasCluster
                            ? `Part of Cluster ${artist.cluster}`
                            : "Not part of a cluster"
                    }
                    sx={{
                        color:
                            clusterTextColor(
                                artist.cluster,
                            ),
                        backgroundColor:
                        color,
                        fontWeight: 700,
                        flexShrink: 0,
                    }}
                />
            </Box>

            <StatRow
                label="Life years"
                value={lifeYears(artist)}
            />

            <StatRow
                label="Nationality"
                value={
                    artist.nationality
                    ?? "Unknown"
                }
            />

            <StatRow
                label="Gender"
                value={genderLabel(artist.gender)}
            />

            <StatRow
                label="Recorded exhibition links"
                value={artist.exhibited_item_count.toLocaleString()}
            />

            <StatRow
                label="Cluster assignment strength"
                value={
                    artist
                        .membership_probability
                        .toFixed(3)
                }
            />

            <StatRow
                label="Outlier score"
                value={
                    artist.outlier_score
                        .toFixed(3)
                }
            />

            {clusterArtist && (
                <StatRow
                    label="Similarity to cluster center"
                    value={
                        clusterArtist
                            .similarity_to_centroid
                            .toFixed(3)
                    }
                />
            )}

            <Box
                sx={{
                    mt: 1.5,
                    mb: 2,
                }}
            >
                <Box
                    sx={{
                        display: "flex",
                        justifyContent:
                            "space-between",
                        mb: 0.5,
                    }}
                >
                    <Typography
                        variant="caption"
                        color="text.secondary"
                    >
                        Cluster assignment strength
                    </Typography>

                    <Typography
                        variant="caption"
                        sx={{
                            fontWeight: 700,
                        }}
                    >
                        {(artist.membership_probability * 100).toFixed(1)}%
                    </Typography>
                </Box>

                <LinearProgress
                    variant="determinate"
                    value={
                        Math.max(
                            0,
                            Math.min(
                                100,
                                artist.membership_probability
                                * 100,
                            ),
                        )
                    }
                    sx={{
                        height: 8,
                        borderRadius: 999,

                        "& .MuiLinearProgress-bar": {
                            backgroundColor:
                            color,
                            borderRadius: 999,
                        },
                    }}
                />
            </Box>

            <Divider
                sx={{
                    my: 2,
                }}
            />

            {artist.is_noise && <NearbyClusters artistId={artist.id} onInspectCluster={onInspectNearbyCluster} />}

            <Typography
                variant="subtitle1"
                sx={{
                    fontWeight: 800,
                    mb: 1,
                }}
            >
                Artist context
            </Typography>

            <DetailAccordion
                title="Artist groups"
                count={
                    groups.length
                }
            >
                {groups.length > 0
                    ? (
                        <Box
                            sx={{
                                display: "flex",
                                flexWrap: "wrap",
                                gap: 0.75,
                            }}
                        >
                            {groups.map(
                                (group) => (
                                    <Chip
                                        key={group.id}
                                        size="small"
                                        variant="outlined"
                                        label={group.name}
                                    />
                                ),
                            )}
                        </Box>
                    )
                    : (
                        <Typography
                            variant="body2"
                            color="text.secondary"
                        >
                            Not a member of a recorded Artist group.
                        </Typography>
                    )}
            </DetailAccordion>

            <DetailAccordion
                title="Created items"
                count={
                    createdItemsLoading
                        ? "…"
                        : visibleCreatedItems.length
                }
            >
                {createdItemsLoading
                    ? (
                        <Box
                            sx={{
                                display: "flex",
                                alignItems: "center",
                                gap: 1,
                                py: 0.5,
                            }}
                        >
                            <CircularProgress
                                size={18}
                            />

                            <Typography
                                variant="body2"
                                color="text.secondary"
                            >
                                Loading created items…
                            </Typography>
                        </Box>
                    )
                    : createdItemsError
                        ? (
                            <Alert
                                severity="warning"
                                sx={{
                                    py: 0.25,
                                }}
                            >
                                Created items could not be loaded: {createdItemsError}
                            </Alert>
                        )
                        : visibleCreatedItems.length > 0
                            ? (
                                <Box
                                    sx={{
                                        display: "flex",
                                        flexWrap: "wrap",
                                        gap: 0.75,
                                        maxHeight: 260,
                                        overflowY: "auto",
                                        pr: 0.5,
                                    }}
                                >
                                    {visibleCreatedItems.map(
                                        (item) => (
                                            <Chip
                                                key={item.id}
                                                size="small"
                                                variant="outlined"
                                                label={
                                                    item.year === null
                                                        ? item.name
                                                        : `${item.name} · ${item.year}`
                                                }
                                                title={
                                                    item.relations.length > 0
                                                        ? `${item.type} · ${item.relations.join(", ")}`
                                                        : item.type
                                                }
                                                sx={{
                                                    maxWidth: "100%",

                                                    "& .MuiChip-label": {
                                                        overflow: "hidden",
                                                        textOverflow: "ellipsis",
                                                        whiteSpace: "nowrap",
                                                    },
                                                }}
                                            />
                                        ),
                                    )}
                                </Box>
                            )
                            : (
                                <Typography
                                    variant="body2"
                                    color="text.secondary"
                                >
                                    No created items are recorded for this Artist.
                                </Typography>
                            )}

                {visibleCreatedItemsNote && (
                    <Alert
                        severity="info"
                        sx={{
                            mt: 1,
                            py: 0.25,
                        }}
                    >
                        {visibleCreatedItemsNote}
                    </Alert>
                )}
            </DetailAccordion>

            <DetailAccordion
                title="Exhibited artworks"
                count={
                    createdItemsLoading
                        ? "…"
                        : visibleExhibitedArtworks.length
                }
            >
                {createdItemsLoading
                    ? (
                        <Box
                            sx={{
                                display: "flex",
                                alignItems: "center",
                                gap: 1,
                                py: 0.5,
                            }}
                        >
                            <CircularProgress
                                size={18}
                            />

                            <Typography
                                variant="body2"
                                color="text.secondary"
                            >
                                Loading exhibited artworks…
                            </Typography>
                        </Box>
                    )
                    : createdItemsError
                        ? (
                            <Alert
                                severity="warning"
                                sx={{
                                    py: 0.25,
                                }}
                            >
                                Exhibited artworks could not be loaded: {createdItemsError}
                            </Alert>
                        )
                        : visibleExhibitedArtworks.length > 0
                            ? (
                                <Box
                                    sx={{
                                        display: "grid",
                                        gap: 0.75,
                                        maxHeight: 320,
                                        overflowY: "auto",
                                        pr: 0.5,
                                    }}
                                >
                                    {visibleExhibitedArtworks.map(
                                        (artwork) => {
                                            const exhibitionDetails = [
                                                artwork.exhibition_name,
                                                artwork.exhibition_year,
                                            ]
                                                .filter(
                                                    (value) =>
                                                        value !== null
                                                        && value !== "",
                                                )
                                                .join(" · ");

                                            const locationNames =
                                                artwork.locations
                                                    .map(
                                                        (location) =>
                                                            location.name,
                                                    )
                                                    .filter(Boolean)
                                                    .join(", ");

                                            return (
                                                <Box
                                                    key={artwork.id}
                                                    sx={{
                                                        px: 1,
                                                        py: 0.85,
                                                        border: "1px solid",
                                                        borderColor: "divider",
                                                        borderRadius: 1.5,
                                                        backgroundColor: "background.paper",
                                                    }}
                                                >
                                                    <Typography
                                                        variant="body2"
                                                        sx={{
                                                            fontWeight: 700,
                                                            lineHeight: 1.25,
                                                        }}
                                                        title={artwork.name}
                                                    >
                                                        {artwork.name}
                                                    </Typography>

                                                    <Typography
                                                        variant="caption"
                                                        color="text.secondary"
                                                        sx={{
                                                            display: "block",
                                                            mt: 0.25,
                                                        }}
                                                    >
                                                        {exhibitionDetails}
                                                    </Typography>

                                                    {locationNames && (
                                                        <Typography
                                                            variant="caption"
                                                            color="text.secondary"
                                                            sx={{
                                                                display: "block",
                                                            }}
                                                        >
                                                            {locationNames}
                                                        </Typography>
                                                    )}

                                                    {artwork.catalogue_id && (
                                                        <Typography
                                                            variant="caption"
                                                            color="text.disabled"
                                                            sx={{
                                                                display: "block",
                                                                mt: 0.25,
                                                            }}
                                                        >
                                                            Catalogue entry {artwork.catalogue_id}
                                                        </Typography>
                                                    )}
                                                </Box>
                                            );
                                        },
                                    )}
                                </Box>
                            )
                            : (
                                <Typography
                                    variant="body2"
                                    color="text.secondary"
                                >
                                    No exhibited artworks are recorded for this Artist.
                                </Typography>
                            )}

                {visibleExhibitedArtworksNote && (
                    <Alert
                        severity="info"
                        sx={{
                            mt: 1,
                            py: 0.25,
                        }}
                    >
                        {visibleExhibitedArtworksNote}
                    </Alert>
                )}
            </DetailAccordion>

            <DetailAccordion
                title="Exhibitions"
                count={createdItemsLoading ? "…" : visibleExhibitions.length}
            >
                {createdItemsLoading ? (
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                        <CircularProgress size={18} />
                        <Typography variant="body2">Loading exhibitions…</Typography>
                    </Box>
                ) : createdItemsError ? (
                    <Alert severity="warning">
                        Exhibitions could not be loaded: {createdItemsError}
                    </Alert>
                ) : visibleExhibitions.length ? (
                    <Box sx={{ display: "grid", gap: 0.75, maxHeight: 320, overflowY: "auto", pr: 0.5 }}>
                        {visibleExhibitions.map((exhibition) => (
                            <Box
                                key={exhibition.id}
                                sx={{ px: 1, py: 0.85, border: "1px solid", borderColor: "divider", borderRadius: 1.5, backgroundColor: "background.paper" }}
                            >
                                <Typography variant="body2" sx={{ fontWeight: 700 }}>
                                    {exhibition.name}
                                </Typography>
                                <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
                                    {[exhibition.year, ...exhibition.locations.map((location) => location.name)]
                                        .filter(Boolean).join(" · ") || `Exhibition ${exhibition.id}`}
                                </Typography>
                            </Box>
                        ))}
                    </Box>
                ) : (
                    <Typography variant="body2" color="text.secondary">
                        No exhibitions are recorded for this Artist.
                    </Typography>
                )}
            </DetailAccordion>

            <DetailAccordion
                title="Exhibition locations"
                count={
                    locations.length
                }
            >
                {locations.length > 0
                    ? (
                        <Box
                            sx={{
                                display: "grid",
                                gap: 0.75,
                            }}
                        >
                            {sortedLocations.map(
                                (location) => (
                                    <Box
                                        key={location.id}
                                        sx={{
                                            display: "flex",
                                            alignItems: "center",
                                            justifyContent: "space-between",
                                            gap: 1,
                                            px: 1,
                                            py: 0.85,
                                            border: "1px solid",
                                            borderColor: "divider",
                                            borderRadius: 1.5,
                                            backgroundColor: "background.paper",
                                        }}
                                    >
                                        <Box
                                            sx={{
                                                minWidth: 0,
                                            }}
                                        >
                                            <Typography
                                                variant="body2"
                                                sx={{
                                                    fontWeight: 700,
                                                    lineHeight: 1.25,
                                                }}
                                                title={location.name}
                                            >
                                                {location.name}
                                            </Typography>

                                            <Typography
                                                variant="caption"
                                                color="text.secondary"
                                            >
                                                Exhibition location
                                            </Typography>
                                        </Box>

                                        <Chip
                                            size="small"
                                            variant="outlined"
                                            label={
                                                `${location.exhibition_count.toLocaleString()} ${
                                                    location.exhibition_count === 1
                                                        ? "exhibition"
                                                        : "exhibitions"
                                                }`
                                            }
                                            sx={{
                                                flexShrink: 0,
                                                fontWeight: 700,
                                                backgroundColor: "grey.50",
                                            }}
                                        />
                                    </Box>
                                ),
                            )}
                        </Box>
                    )
                    : (
                        <Typography
                            variant="body2"
                            color="text.secondary"
                        >
                            No recorded exhibition locations.
                        </Typography>
                    )}
            </DetailAccordion>

            <StatRow
                label="Recorded exhibitions"
                value={
                    exhibitionCount === null
                        ? "Unknown"
                        : exhibitionCount.toLocaleString()
                }
            />

            {showSimilarArtists && (
                <>
                    <Divider
                        sx={{
                            my: 2,
                        }}
                    />

                    <Box
                        sx={{
                            display: "flex",
                            alignItems: "baseline",
                            justifyContent:
                                "space-between",
                            gap: 1,
                            mb: 1,
                        }}
                    >
                        <Typography
                            variant="subtitle1"
                            sx={{
                                fontWeight: 800,
                            }}
                        >
                            Similar Artists
                        </Typography>

                        <Typography
                            variant="caption"
                            color="text.secondary"
                        >
                            {similarArtists.length}
                            {" of "}
                            {totalSimilarArtistCount}
                        </Typography>
                    </Box>

                    <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{
                            display: "block",
                            mb: 1,
                        }}
                    >
                        Similarity is computed in the high-dimensional embedding space. Select a row to inspect another Artist.
                    </Typography>

                    {similarArtists.length === 0
                        ? (
                            <Typography
                                variant="body2"
                                color="text.secondary"
                            >
                                No similar Artist satisfies the current threshold.
                            </Typography>
                        )
                        : (
                            <Box
                                sx={{
                                    display: "grid",
                                    gap: 0.75,
                                }}
                            >
                                {similarArtists.map(
                                    (similarArtist) => (
                                        <Box
                                            key={similarArtist.id}
                                            component="button"
                                            type="button"
                                            onClick={() =>
                                                onSelectSimilarArtist?.(
                                                    similarArtist.id,
                                                )
                                            }
                                            sx={{
                                                appearance: "none",
                                                width: "100%",
                                                p: 0.9,
                                                border: "1px solid",
                                                borderColor: "divider",
                                                borderRadius: 1.5,
                                                backgroundColor:
                                                    "background.paper",
                                                textAlign: "left",
                                                cursor: "pointer",

                                                "&:hover": {
                                                    backgroundColor:
                                                        "action.hover",
                                                },

                                                "&:focus-visible": {
                                                    outline:
                                                        "2px solid",
                                                    outlineColor:
                                                        "primary.main",
                                                },
                                            }}
                                        >
                                            <Box
                                                sx={{
                                                    display: "flex",
                                                    alignItems: "center",
                                                    justifyContent:
                                                        "space-between",
                                                    gap: 1,
                                                }}
                                            >
                                                <Typography
                                                    variant="body2"
                                                    sx={{
                                                        fontWeight: 700,
                                                        minWidth: 0,
                                                    }}
                                                    noWrap
                                                >
                                                    {displayName(
                                                        similarArtist,
                                                    )}
                                                </Typography>

                                                <Typography
                                                    variant="body2"
                                                    sx={{
                                                        fontWeight: 800,
                                                        fontVariantNumeric:
                                                            "tabular-nums",
                                                    }}
                                                >
                                                    {similarArtist.similarity.toFixed(3)}
                                                </Typography>
                                            </Box>

                                            <Box
                                                sx={{
                                                    mt: 0.6,
                                                    height: 7,
                                                    borderRadius: 999,
                                                    overflow: "hidden",
                                                    backgroundColor:
                                                        "action.hover",
                                                }}
                                            >
                                                <Box
                                                    sx={{
                                                        width:
                                                            `${barScale(similarArtist.similarity)}%`,
                                                        height: "100%",
                                                        borderRadius: 999,
                                                        backgroundColor:
                                                            clusterColor(
                                                                similarArtist.cluster,
                                                            ),
                                                    }}
                                                />
                                            </Box>

                                            <Typography
                                                variant="caption"
                                                color="text.secondary"
                                                sx={{
                                                    display: "block",
                                                    mt: 0.45,
                                                }}
                                                noWrap
                                            >
                                                {similarArtist.is_noise
                                                    ? "Noise"
                                                    : `Cluster ${similarArtist.cluster}`}
                                                {" · "}
                                                {similarArtist.common_groups.length}
                                                {" shared groups · "}
                                                {similarArtist.common_exhibitions.length}
                                                {" shared exhibitions"}
                                            </Typography>
                                        </Box>
                                    ),
                                )}
                            </Box>
                        )}

                    <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{
                            display: "block",
                            mt: 1.5,
                        }}
                    >
                        The visible 2D or 3D distance is a projection and can differ from the reported embedding similarity.
                    </Typography>
                </>
            )}
        </Box>
    );
}
