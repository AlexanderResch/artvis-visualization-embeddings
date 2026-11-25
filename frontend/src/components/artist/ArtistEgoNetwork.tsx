import {
    Box,
    Button,
    Typography,
} from "@mui/material";

import {
    forceCenter,
    forceCollide,
    forceLink,
    forceManyBody,
    forceRadial,
    forceSimulation,
    pointer,
    quadtree,
    select,
    zoom,
    zoomIdentity,
    type SimulationLinkDatum,
    type SimulationNodeDatum,
    type ZoomBehavior,
    type ZoomTransform,
} from "d3";

import {
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";

import type {
    ArtistInspectionLink,
    ArtistInspectionNode,
} from "../../types/artistInspection";
import { fitEgoViewport } from "../../utils/egoViewport";

import {
    clusterColor,
} from "../../visualization/colors";

import {
    entityTypeColor,
} from "../../visualization/entityColors";

import {
    EntityShapeIcon,
} from "../ui/EntityShapeIcon";

import {
    entityNodeShape,
    traceEntityNodeShape,
} from "../../visualization/entityShapes";


type LayoutNode =
    SimulationNodeDatum & {
    key: string;
    data: ArtistInspectionNode;
};


type LayoutLink =
    SimulationLinkDatum<LayoutNode> & {
    source: string | LayoutNode;
    target: string | LayoutNode;
    relation: string;
    count: number;
};


type TooltipState = {
    x: number;
    y: number;
    node: ArtistInspectionNode;
} | null;


function nodeRadius(
    node: ArtistInspectionNode,
): number {
    if (node.depth === 0) {
        return 11;
    }

    if (node.type === "Artist") {
        return 7;
    }

    if (
        node.type === "Exhibition"
        || node.type === "Item"
        || node.type === "Artwork"
    ) {
        return 6;
    }

    return 5;
}




function egoNodeColor(
    node: ArtistInspectionNode,
    artistClusterById:
        ReadonlyMap<string, number>,
): string {
    if (node.type !== "Artist") {
        return entityTypeColor(
            node.type,
        );
    }

    const cluster =
        artistClusterById.get(
            String(node.entity_id),
        );

    return cluster === undefined
        ? entityTypeColor("Artist")
        : clusterColor(cluster);
}


function relationOffset(
    relation: string,
): number {
    let hash = 0;

    for (
        let index = 0;
        index < relation.length;
        index += 1
    ) {
        hash =
            (
                hash * 31
                + relation.charCodeAt(index)
            ) >>> 0;
    }

    const magnitude =
        6 + hash % 10;

    return hash % 2 === 0
        ? magnitude
        : -magnitude;
}


function shortLabel(
    value: string,
    maximumLength = 26,
): string {
    if (value.length <= maximumLength) {
        return value;
    }

    return `${value.slice(
        0,
        maximumLength - 1,
    )}…`;
}


export function ArtistEgoNetwork({
                                     nodes,
                                     links,
                                     selectedNodeTypes,
                                     selectedRelationshipTypes,
                                     artistClusterById,
                                     onSelectArtist,
                                 }: {
    nodes: ArtistInspectionNode[];
    links: ArtistInspectionLink[];
    selectedNodeTypes: string[];
    selectedRelationshipTypes: string[];
    artistClusterById:
        ReadonlyMap<string, number>;
    onSelectArtist: (
        artistId: string,
    ) => void;
}) {
    const containerRef =
        useRef<HTMLDivElement | null>(
            null,
        );

    const canvasRef =
        useRef<HTMLCanvasElement | null>(
            null,
        );

    const transformRef =
        useRef<ZoomTransform>(
            zoomIdentity,
        );

    const fittedTransformRef = useRef<ZoomTransform>(zoomIdentity);

    const zoomBehaviorRef =
        useRef<
            ZoomBehavior<
                HTMLCanvasElement,
                unknown
            >
            | null
        >(null);

    const hoveredNodeRef =
        useRef<ArtistInspectionNode | null>(
            null,
        );

    const [
        size,
        setSize,
    ] = useState({
        width: 640,
        height: 420,
    });

    const [
        tooltip,
        setTooltip,
    ] = useState<TooltipState>(
        null,
    );

    const filteredData =
        useMemo(
            () => {
                const candidateNodes =
                    nodes.filter(
                        (node) =>
                            node.depth === 0
                            || selectedNodeTypes.includes(
                                node.type,
                            ),
                    );

                const candidateKeys =
                    new Set(
                        candidateNodes.map(
                            (node) =>
                                node.key,
                        ),
                    );

                const visibleLinks =
                    links.filter(
                        (link) =>
                            candidateKeys.has(
                                link.source,
                            )
                            && candidateKeys.has(
                                link.target,
                            )
                            && selectedRelationshipTypes.includes(
                                link.relation,
                            ),
                    );

                const connectedKeys =
                    new Set<string>();

                visibleLinks.forEach(
                    (link) => {
                        connectedKeys.add(
                            link.source,
                        );
                        connectedKeys.add(
                            link.target,
                        );
                    },
                );

                const visibleNodes =
                    candidateNodes.filter(
                        (node) =>
                            node.depth === 0
                            || connectedKeys.has(
                                node.key,
                            ),
                    );

                return {
                    nodes: visibleNodes,
                    links: visibleLinks,
                };
            },
            [
                links,
                nodes,
                selectedNodeTypes,
                selectedRelationshipTypes,
            ],
        );

    const legendTypes =
        useMemo(
            () =>
                Array.from(
                    new Set(
                        filteredData.nodes
                            .filter(
                                (node) =>
                                    node.depth > 0
                                    && node.type !== "Artist",
                            )
                            .map(
                                (node) =>
                                    node.type,
                            ),
                    ),
                ).sort(),
            [filteredData.nodes],
        );

    const artistLegendClusters =
        useMemo(
            () =>
                Array.from(
                    new Set(
                        filteredData.nodes
                            .filter(
                                (node) =>
                                    node.type === "Artist",
                            )
                            .map(
                                (node) =>
                                    artistClusterById.get(
                                        String(node.entity_id),
                                    ),
                            )
                            .filter(
                                (cluster): cluster is number =>
                                    cluster !== undefined,
                            ),
                    ),
                ).sort(
                    (first, second) =>
                        first - second,
                ),
            [
                artistClusterById,
                filteredData.nodes,
            ],
        );

    useEffect(
        () => {
            const container =
                containerRef.current;

            if (!container) {
                return;
            }

            const observer =
                new ResizeObserver(
                    (entries) => {
                        const entry =
                            entries[0];

                        if (!entry) {
                            return;
                        }

                        setSize({
                            width: Math.max(
                                280,
                                entry.contentRect.width,
                            ),
                            height: Math.max(
                                340,
                                entry.contentRect.height,
                            ),
                        });
                    },
                );

            observer.observe(
                container,
            );

            return () =>
                observer.disconnect();
        },
        [],
    );

    useEffect(
        () => {
            const canvas =
                canvasRef.current;

            if (
                !canvas
                || filteredData.nodes.length === 0
            ) {
                return;
            }

            const maybeContext =
                canvas.getContext(
                    "2d",
                );

            if (!maybeContext) {
                return;
            }

            const context:
                CanvasRenderingContext2D =
                maybeContext;

            const drawingCanvas:
                HTMLCanvasElement =
                canvas;

            const pixelRatio =
                window.devicePixelRatio
                || 1;

            drawingCanvas.width =
                Math.round(
                    size.width
                    * pixelRatio,
                );

            drawingCanvas.height =
                Math.round(
                    size.height
                    * pixelRatio,
                );

            drawingCanvas.style.width =
                `${size.width}px`;

            drawingCanvas.style.height =
                `${size.height}px`;

            const orderedNodes =
                [...filteredData.nodes]
                    .sort(
                        (
                            first,
                            second,
                        ) =>
                            first.depth
                            - second.depth
                            || first.type.localeCompare(
                                second.type,
                            )
                            || first.label.localeCompare(
                                second.label,
                            ),
                    );

            const depthGroups =
                new Map<
                    number,
                    ArtistInspectionNode[]
                >();

            for (
                const node
                of orderedNodes
                ) {
                const group =
                    depthGroups.get(
                        node.depth,
                    )
                    ?? [];

                group.push(node);

                depthGroups.set(
                    node.depth,
                    group,
                );
            }

            const minimumDimension =
                Math.min(
                    size.width,
                    size.height,
                );

            const ringRadius = (
                depth: number,
            ) => {
                if (depth === 0) {
                    return 0;
                }

                if (depth === 1) {
                    return Math.max(
                        90,
                        minimumDimension * 0.25,
                    );
                }

                return Math.max(
                    150,
                    minimumDimension * 0.42,
                );
            };

            const layoutNodes:
                LayoutNode[] = [];

            for (
                const [
                    depth,
                    depthNodes,
                ]
                of depthGroups
                ) {
                const count =
                    Math.max(
                        1,
                        depthNodes.length,
                    );

                depthNodes.forEach(
                    (
                        node,
                        index,
                    ) => {
                        const angle =
                            -Math.PI / 2
                            + (
                                index
                                / count
                            )
                            * Math.PI
                            * 2;

                        const radius =
                            ringRadius(
                                depth,
                            );

                        layoutNodes.push({
                            key: node.key,
                            data: node,
                            x:
                                size.width / 2
                                + Math.cos(
                                    angle,
                                )
                                * radius,
                            y:
                                size.height / 2
                                + Math.sin(
                                    angle,
                                )
                                * radius,
                        });
                    },
                );
            }

            const root =
                layoutNodes.find(
                    (node) =>
                        node.data.depth === 0,
                );

            if (root) {
                root.fx =
                    size.width / 2;
                root.fy =
                    size.height / 2;
            }

            const nodeByKey = new Map(layoutNodes.map((node) => [node.key, node]));
            const layoutLinks:
                LayoutLink[] =
                filteredData.links.map(
                    (link) => ({
                        source: nodeByKey.get(link.source)!,
                        target: nodeByKey.get(link.target)!,
                        relation:
                        link.relation,
                        count: link.count ?? 1,
                    }),
                );

            // Use a spanning forest for forces; render every edge from layoutLinks.
            const adjacency = new Map<string, LayoutLink[]>();
            for (const link of layoutLinks) {
                for (const node of [link.source as LayoutNode, link.target as LayoutNode]) {
                    const bucket = adjacency.get(node.key) ?? [];
                    bucket.push(link); adjacency.set(node.key, bucket);
                }
            }
            const forceLinks: LayoutLink[] = [];
            const visited = new Set<string>();
            for (const seed of layoutNodes) {
                if (visited.has(seed.key)) continue;
                const queue = [seed.key]; visited.add(seed.key);
                for (let index = 0; index < queue.length; index++) {
                    for (const link of adjacency.get(queue[index]) ?? []) {
                        const source = link.source as LayoutNode, target = link.target as LayoutNode;
                        const other = source.key === queue[index] ? target.key : source.key;
                        if (!visited.has(other)) { visited.add(other); queue.push(other); forceLinks.push(link); }
                    }
                }
            }

            function draw() {
                context.save();

                context.setTransform(
                    pixelRatio,
                    0,
                    0,
                    pixelRatio,
                    0,
                    0,
                );

                context.clearRect(
                    0,
                    0,
                    size.width,
                    size.height,
                );

                context.fillStyle =
                    "#ffffff";

                context.fillRect(
                    0,
                    0,
                    size.width,
                    size.height,
                );

                const transform =
                    transformRef.current;

                const hoveredKey =
                    hoveredNodeRef.current
                        ?.key
                    ?? null;

                context.translate(
                    transform.x,
                    transform.y,
                );

                context.scale(
                    transform.k,
                    transform.k,
                );

                context.lineCap =
                    "round";

                for (
                    const link
                    of layoutLinks
                    ) {
                    const source =
                        link.source as LayoutNode;

                    const target =
                        link.target as LayoutNode;

                    if (
                        source.x === undefined
                        || source.y === undefined
                        || target.x === undefined
                        || target.y === undefined
                    ) {
                        continue;
                    }

                    const incident =
                        hoveredKey === null
                        || source.key
                        === hoveredKey
                        || target.key
                        === hoveredKey;

                    const deltaX =
                        target.x
                        - source.x;

                    const deltaY =
                        target.y
                        - source.y;

                    const distance =
                        Math.max(
                            1,
                            Math.hypot(
                                deltaX,
                                deltaY,
                            ),
                        );

                    const offset =
                        Math.min(
                            18,
                            distance * 0.1,
                        )
                        * Math.sign(
                            relationOffset(
                                link.relation,
                            ),
                        );

                    const controlX =
                        (
                            source.x
                            + target.x
                        ) / 2
                        - deltaY
                        / distance
                        * offset;

                    const controlY =
                        (
                            source.y
                            + target.y
                        ) / 2
                        + deltaX
                        / distance
                        * offset;

                    context.beginPath();
                    context.moveTo(
                        source.x,
                        source.y,
                    );
                    if (source.key === target.key) {
                        const radius = nodeRadius(source.data);
                        context.moveTo(source.x - radius * 0.6, source.y - radius * 0.8);
                        context.bezierCurveTo(source.x - 32, source.y - 42, source.x + 32, source.y - 42,
                            source.x + radius * 0.6, source.y - radius * 0.8);
                    } else {
                        context.quadraticCurveTo(controlX, controlY, target.x, target.y);
                    }

                    context.strokeStyle =
                        hoveredKey !== null && incident ? "rgba(55, 65, 81, 0.65)"
                            : `rgba(107,114,128,${hoveredKey ? 0.015 : Math.min(0.42, 5 / Math.sqrt(Math.max(1, layoutLinks.length)))})`;

                    context.lineWidth =
                        (
                            hoveredKey !== null
                            && incident
                                ? 1.8
                                : 0.9
                        )
                        / transform.k;

                    context.stroke();
                    if (hoveredKey !== null && incident && source.key !== target.key) {
                        const angle = Math.atan2(target.y - controlY, target.x - controlX);
                        const radius = nodeRadius(target.data) + 2 / transform.k;
                        const x = target.x - Math.cos(angle) * radius, y = target.y - Math.sin(angle) * radius;
                        const arrow = 5 / transform.k;
                        context.beginPath(); context.moveTo(x, y);
                        context.lineTo(x - arrow * Math.cos(angle - 0.5), y - arrow * Math.sin(angle - 0.5));
                        context.lineTo(x - arrow * Math.cos(angle + 0.5), y - arrow * Math.sin(angle + 0.5));
                        context.closePath(); context.fillStyle = "#374151"; context.fill();
                    }
                }

                for (
                    const node
                    of layoutNodes
                    ) {
                    if (
                        node.x === undefined
                        || node.y === undefined
                    ) {
                        continue;
                    }

                    const relatedToHover =
                        hoveredKey === null
                        || node.key
                        === hoveredKey
                        || layoutLinks.some(
                            (link) => {
                                const source =
                                    link.source as LayoutNode;

                                const target =
                                    link.target as LayoutNode;

                                return (
                                        source.key
                                        === hoveredKey
                                        && target.key
                                        === node.key
                                    )
                                    || (
                                        target.key
                                        === hoveredKey
                                        && source.key
                                        === node.key
                                    );
                            },
                        );

                    const radius =
                        nodeRadius(
                            node.data,
                        );

                    traceEntityNodeShape(
                        context,
                        node.x,
                        node.y,
                        radius,
                        entityNodeShape(
                            node.data.type,
                        ),
                    );

                    context.fillStyle =
                        egoNodeColor(
                            node.data,
                            artistClusterById,
                        );

                    context.globalAlpha =
                        relatedToHover
                            ? node.data.depth === 2
                                ? 0.78
                                : 0.98
                            : 0.2;

                    context.fill();

                    context.globalAlpha = 1;
                    context.strokeStyle =
                        node.data.depth === 0
                            ? "#111827"
                            : "#ffffff";

                    context.lineWidth =
                        (
                            node.data.depth === 0
                                ? 2.5
                                : 1.4
                        )
                        / transform.k;

                    context.stroke();

                    if (
                        node.key
                        === hoveredKey
                    ) {
                        traceEntityNodeShape(
                            context,
                            node.x,
                            node.y,
                            radius
                            + 5
                            / transform.k,
                            entityNodeShape(
                                node.data.type,
                            ),
                        );

                        context.strokeStyle =
                            "#111827";

                        context.lineWidth =
                            2.5
                            / transform.k;

                        context.stroke();
                    }

                    const showLabel =
                        node.data.depth === 0
                        || (
                            node.data.depth === 1
                            && layoutNodes.length <= 24
                            && transform.k >= 1.25
                        );

                    if (showLabel) {
                        context.globalAlpha =
                            relatedToHover
                                ? 1
                                : 0.35;

                        context.font =
                            `${
                                node.data.depth === 0
                                    ? 700
                                    : 500
                            } ${
                                (
                                    node.data.depth === 0
                                        ? 12
                                        : 10
                                )
                                / transform.k
                            }px Inter, Segoe UI, sans-serif`;

                        context.textAlign =
                            "center";

                        context.textBaseline =
                            "bottom";

                        context.fillStyle =
                            "#111827";

                        context.fillText(
                            shortLabel(
                                node.data.label,
                            ),
                            node.x,
                            node.y
                            - radius
                            - 4
                            / transform.k,
                        );
                    }
                }

                context.globalAlpha = 1;
                context.restore();
            }

            const simulation =
                forceSimulation<LayoutNode>(
                    layoutNodes,
                )
                    .force(
                        "link",
                        forceLink<
                            LayoutNode,
                            LayoutLink
                        >(forceLinks)
                            .id(
                                (node) =>
                                    node.key,
                            )
                            .distance(
                                (link) => {
                                    const source =
                                        link.source as LayoutNode;

                                    const target =
                                        link.target as LayoutNode;

                                    return (
                                        Math.max(
                                            source.data.depth,
                                            target.data.depth,
                                        ) === 2
                                            ? 82
                                            : 125
                                    );
                                },
                            )
                            .strength(0.14),
                    )
                    .force(
                        "charge",
                        forceManyBody<LayoutNode>()
                            .strength(
                                (node) =>
                                    node.data.depth === 0
                                        ? -520
                                        : node.data.type
                                        === "Artist"
                                            ? -260
                                            : -170,
                            ),
                    )
                    .force(
                        "collision",
                        forceCollide<LayoutNode>()
                            .radius(
                                (node) =>
                                    nodeRadius(
                                        node.data,
                                    )
                                    + 10,
                            )
                            .strength(0.95),
                    )
                    .force(
                        "radial",
                        forceRadial<LayoutNode>(
                            (node) =>
                                ringRadius(
                                    node.data.depth,
                                ),
                            size.width / 2,
                            size.height / 2,
                        ).strength(
                            (node) =>
                                node.data.depth === 0
                                    ? 1
                                    : 0.82,
                        ),
                    )
                    .force(
                        "center",
                        forceCenter(
                            size.width / 2,
                            size.height / 2,
                        ).strength(0.08),
                    )
                    .alpha(1)
                    .alphaDecay(0.032)
                    .velocityDecay(0.34)
                    .stop();

            // Fit after settling, when the graph bounds are stable.
            simulation.tick(160);
            const fitted = fitEgoViewport(layoutNodes, size.width, size.height);
            fittedTransformRef.current = zoomIdentity.translate(fitted.x, fitted.y).scale(fitted.k);
            hoveredNodeRef.current = null;

            const zoomBehavior =
                zoom<
                    HTMLCanvasElement,
                    unknown
                >()
                    .scaleExtent([
                        Math.min(0.1, fitted.k),
                        6,
                    ])
                    .on(
                        "zoom",
                        (event) => {
                            transformRef.current =
                                event.transform;

                            setTooltip(null);
                            draw();
                        },
                    );

            zoomBehaviorRef.current =
                zoomBehavior;

            select(drawingCanvas).call(
                zoomBehavior,
            ).call(zoomBehavior.transform, fittedTransformRef.current);

            function findNode(
                event: PointerEvent,
            ): {
                node:
                    LayoutNode
                    | undefined;
                screenX: number;
                screenY: number;
            } {
                const [
                    screenX,
                    screenY,
                ] = pointer(
                    event,
                    drawingCanvas,
                );

                const [
                    worldX,
                    worldY,
                ] =
                    transformRef.current
                        .invert([
                            screenX,
                            screenY,
                        ]);

                const tree =
                    quadtree<LayoutNode>()
                        .x(
                            (node) =>
                                node.x ?? 0,
                        )
                        .y(
                            (node) =>
                                node.y ?? 0,
                        )
                        .addAll(
                            layoutNodes,
                        );

                const found =
                    tree.find(
                        worldX,
                        worldY,
                        14
                        / transformRef.current.k,
                    );

                return {
                    node: found,
                    screenX,
                    screenY,
                };
            }

            function handlePointerMove(
                event: PointerEvent,
            ) {
                const result =
                    findNode(
                        event,
                    );

                if (!result.node) {
                    hoveredNodeRef.current =
                        null;

                    setTooltip(null);

                    drawingCanvas.style.cursor =
                        "grab";

                    draw();
                    return;
                }

                hoveredNodeRef.current =
                    result.node.data;

                setTooltip({
                    x: result.screenX,
                    y: result.screenY,
                    node: result.node.data,
                });

                drawingCanvas.style.cursor =
                    result.node.data.type
                    === "Artist"
                    && result.node.data.depth
                    > 0
                        ? "pointer"
                        : "default";

                draw();
            }

            function handlePointerLeave() {
                hoveredNodeRef.current =
                    null;

                setTooltip(null);

                drawingCanvas.style.cursor =
                    "grab";

                draw();
            }

            function handleClick() {
                const node =
                    hoveredNodeRef.current;

                if (
                    node
                    && node.type === "Artist"
                    && node.depth > 0
                ) {
                    onSelectArtist(
                        node.entity_id,
                    );
                }
            }

            drawingCanvas.addEventListener(
                "pointermove",
                handlePointerMove,
            );

            drawingCanvas.addEventListener(
                "pointerleave",
                handlePointerLeave,
            );

            drawingCanvas.addEventListener(
                "click",
                handleClick,
            );

            draw();

            return () => {
                simulation.stop();

                select(drawingCanvas).on(
                    ".zoom",
                    null,
                );

                if (
                    zoomBehaviorRef.current
                    === zoomBehavior
                ) {
                    zoomBehaviorRef.current =
                        null;
                }

                drawingCanvas.removeEventListener(
                    "pointermove",
                    handlePointerMove,
                );

                drawingCanvas.removeEventListener(
                    "pointerleave",
                    handlePointerLeave,
                );

                drawingCanvas.removeEventListener(
                    "click",
                    handleClick,
                );
            };
        },
        [
            artistClusterById,
            filteredData.links,
            filteredData.nodes,
            onSelectArtist,
            size.height,
            size.width,
        ],
    );

    function resetNetworkView() {
        const canvas =
            canvasRef.current;

        const behavior =
            zoomBehaviorRef.current;

        setTooltip(null);

        if (
            !canvas
            || !behavior
        ) {
            transformRef.current =
                fittedTransformRef.current;

            return;
        }

        select(canvas).call(
            behavior.transform,
            fittedTransformRef.current,
        );
    }

    if (
        filteredData.nodes.length <= 1
    ) {
        return (
            <Box
                sx={{
                    minHeight: 340,
                    display: "grid",
                    placeItems: "center",
                    p: 2,
                }}
            >
                <Typography
                    variant="body2"
                    color="text.secondary"
                >
                    No ego-network entities match the current type selection.
                </Typography>
            </Box>
        );
    }

    return (
        <Box
            sx={{
                height: 460,
                display: "flex",
                flexDirection: "column",
            }}
        >
            <Box
                ref={containerRef}
                sx={{
                    flex: 1,
                    minHeight: 0,
                    position: "relative",
                    overflow: "hidden",
                }}
            >
                <canvas
                    ref={canvasRef}
                    aria-label="Interactive Artist ego network"
                    style={{
                        display: "block",
                        width: "100%",
                        height: "100%",
                        touchAction: "none",
                    }}
                />

                <Button
                    type="button"
                    size="small"
                    variant="outlined"
                    onClick={
                        resetNetworkView
                    }
                    sx={{
                        position: "absolute",
                        right: 10,
                        bottom: 10,
                        zIndex: 2,
                        backgroundColor:
                            "rgba(255,255,255,0.94)",
                    }}
                >
                    Reset network
                </Button>

                {tooltip && (
                    <Box
                        sx={{
                            position: "absolute",
                            top: 10,
                            right: 10,
                            width: 220,
                            maxWidth:
                                "calc(100% - 20px)",
                            p: 1,
                            pointerEvents: "none",
                            border: "1px solid",
                            borderColor: "divider",
                            borderRadius: 1.5,
                            backgroundColor:
                                "background.paper",
                            boxShadow: 2,
                        }}
                    >
                        <Typography
                            variant="body2"
                            sx={{
                                fontWeight: 700,
                            }}
                        >
                            {tooltip.node.label}
                        </Typography>

                        <Typography
                            variant="caption"
                            color="text.secondary"
                        >
                            {tooltip.node.type}
                            {" · "}
                            {tooltip.node.depth}
                            {tooltip.node.depth === 1
                                ? " hop"
                                : " hops"}
                        </Typography>

                        {tooltip.node.type === "Artist" && (
                            <Typography
                                variant="caption"
                                color="text.secondary"
                                sx={{
                                    display: "block",
                                    mt: 0.15,
                                }}
                            >
                                {(() => {
                                    const cluster =
                                        artistClusterById.get(
                                            String(
                                                tooltip.node.entity_id,
                                            ),
                                        );

                                    if (cluster === undefined) {
                                        return "Cluster unavailable";
                                    }

                                    return cluster < 0
                                        ? "Noise"
                                        : `Cluster ${cluster}`;
                                })()}
                            </Typography>
                        )}

                        {tooltip.node.type
                            === "Artist"
                            && tooltip.node.depth > 0 && (
                                <Typography
                                    variant="caption"
                                    color="primary.main"
                                    sx={{
                                        display: "block",
                                        mt: 0.25,
                                    }}
                                >
                                    Click to inspect Artist
                                </Typography>
                            )}
                        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
                            Relationships in this view: {filteredData.links.filter((link) => link.target === tooltip.node.key).reduce((sum, link) => sum + (link.count ?? 1), 0).toLocaleString()} incoming · {filteredData.links.filter((link) => link.source === tooltip.node.key).reduce((sum, link) => sum + (link.count ?? 1), 0).toLocaleString()} outgoing
                        </Typography>
                    </Box>
                )}
            </Box>

            <Box
                sx={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: 0.75,
                    px: 1,
                    py: 0.6,
                    borderTop: "1px solid",
                    borderColor: "divider",
                }}
            >
                {artistLegendClusters
                    .slice(0, 8)
                    .map(
                        (cluster) => (
                            <Box
                                key={`artist-cluster-${cluster}`}
                                sx={{
                                    display: "flex",
                                    alignItems: "center",
                                    gap: 0.5,
                                }}
                            >
                                <EntityShapeIcon
                                    entityType="Artist"
                                    color={
                                        clusterColor(
                                            cluster,
                                        )
                                    }
                                />

                                <Typography
                                    variant="caption"
                                    color="text.secondary"
                                >
                                    Artist · {cluster < 0
                                        ? "Noise"
                                        : `Cluster ${cluster}`}
                                </Typography>
                            </Box>
                        ),
                    )}

                {artistLegendClusters.length > 8 && (
                    <Typography
                        variant="caption"
                        color="text.disabled"
                    >
                        +{artistLegendClusters.length - 8} Artist clusters
                    </Typography>
                )}

                {legendTypes.map(
                    (entityType) => (
                        <Box
                            key={entityType}
                            sx={{
                                display: "flex",
                                alignItems: "center",
                                gap: 0.5,
                            }}
                        >
                            <EntityShapeIcon
                                entityType={entityType}
                                color={
                                    entityTypeColor(
                                        entityType,
                                    )
                                }
                            />

                            <Typography
                                variant="caption"
                                color="text.secondary"
                            >
                                {entityType}
                            </Typography>
                        </Box>
                    ),
                )}
            </Box>
        </Box>
    );
}
