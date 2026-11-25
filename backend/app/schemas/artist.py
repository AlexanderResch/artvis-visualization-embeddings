from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field


class NamedEntity(BaseModel):
    id: str
    name: str


class ArtistLocation(NamedEntity):
    exhibition_count: int = 0


class ArtistCreatedItem(BaseModel):
    id: str
    name: str
    relations: list[str] = Field(default_factory=list)
    year: int | None = None
    type: str


class ArtistExhibitedArtwork(BaseModel):
    id: str
    name: str
    catalogue_id: str | None = None
    type: str | None = None
    exhibition_id: str
    exhibition_name: str
    exhibition_year: int | None = None
    locations: list[NamedEntity] = Field(default_factory=list)


class ArtistExhibition(NamedEntity):
    year: int | None = None
    locations: list[NamedEntity] = Field(default_factory=list)


class ArtistContextResponse(BaseModel):
    artist_id: str
    groups: list[NamedEntity] = Field(default_factory=list)
    locations: list[ArtistLocation] = Field(default_factory=list)
    exhibition_count: int = 0
    items: list[ArtistCreatedItem] = Field(default_factory=list)
    item_relationship_types: list[str] = Field(default_factory=list)
    items_note: str | None = None
    exhibited_artworks: list[ArtistExhibitedArtwork] = Field(default_factory=list)
    exhibited_artworks_note: str | None = None
    exhibitions: list[ArtistExhibition] = Field(default_factory=list)


class ArtistInspectionNode(BaseModel):
    key: str
    entity_id: str
    type: str
    label: str
    depth: int
    properties: dict[str, Any] = Field(default_factory=dict)


class ArtistInspectionLink(BaseModel):
    source: str
    target: str
    relation: str
    depth: int
    count: int = 1


class CountItem(BaseModel):
    type: str
    count: int


class ArtistTopConnection(BaseModel):
    key: str
    entity_id: str
    type: str
    label: str
    depth: int
    connection_count: int
    relations: list[str] = Field(default_factory=list)


class TimelineLocation(BaseModel):
    id: str
    name: str


class TimelineActivity(BaseModel):
    id: str
    label: str
    type: str
    locations: list[TimelineLocation] = Field(default_factory=list)


class TimelineYear(BaseModel):
    year: int
    count: int
    activities: list[TimelineActivity] = Field(default_factory=list)


class TimelineResponse(BaseModel):
    years: list[TimelineYear] = Field(default_factory=list)
    undated_count: int
    year_min: int | None = None
    year_max: int | None = None
    activity_type: str


class InspectionArtist(BaseModel):
    key: str
    entity_id: str
    display_name: str
    properties: dict[str, Any] = Field(default_factory=dict)


class EgoCoverage(BaseModel):
    node_limit: int
    direct_neighbor_count: int
    direct_relationship_count: int
    direct_neighbor_type_counts: list[CountItem] = Field(default_factory=list)


class EgoResponse(BaseModel):
    depth: int
    coverage: EgoCoverage | None = None
    nodes: list[ArtistInspectionNode] = Field(default_factory=list)
    links: list[ArtistInspectionLink] = Field(default_factory=list)
    node_type_counts: list[CountItem] = Field(default_factory=list)
    relationship_type_counts: list[CountItem] = Field(default_factory=list)


class ArtistInspectionResponse(BaseModel):
    artist_id: str
    artist: InspectionArtist
    ego: EgoResponse
    top_connections: list[ArtistTopConnection] = Field(default_factory=list)
    items: list[ArtistCreatedItem] = Field(default_factory=list)
    items_note: str | None = None
    exhibited_artworks: list[ArtistExhibitedArtwork] = Field(default_factory=list)
    exhibited_artworks_note: str | None = None
    exhibitions: list[ArtistExhibition] = Field(default_factory=list)
    timeline: TimelineResponse
    note: str


class RecordedRelationship(BaseModel):
    type: str
    direction: str
    count: int


class RelatedEntity(BaseModel):
    node: ArtistInspectionNode
    relationship_count: int
    relationships: list[RecordedRelationship]


class RelationshipGroup(CountItem):
    relationship_count: int
    relationships: list[RecordedRelationship]


class RelationshipPage(BaseModel):
    artist_id: str
    source: ArtistInspectionNode
    entity_total: int
    relationship_total: int
    matching_entities: int
    matching_relationships: int
    groups: list[RelationshipGroup] = Field(default_factory=list)
    entity_type_counts: list[CountItem]
    relationship_types: list[str]
    page: int
    page_size: int
    page_count: int
    entries: list[RelatedEntity]
