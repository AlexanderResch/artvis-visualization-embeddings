import type { RelatedEntity, RelationshipPage, RelationshipQuery } from "../types/artistInspection.ts";

export function networkSummary(
    data: Pick<RelationshipPage, "entity_total" | "relationship_total" | "matching_entities" | "matching_relationships"> | null,
    filtered: boolean,
    loading: boolean,
    error: string | null,
): string {
    if (error) return "Network unavailable";
    if (loading) return "Updating graph context…";
    if (!data) return "Loading graph context…";
    return `${filtered ? `${data.matching_entities.toLocaleString()} of ` : ""}${data.entity_total.toLocaleString()} entities · ${filtered ? data.matching_relationships.toLocaleString() : data.relationship_total.toLocaleString()} records`;
}

export type NetworkFilters = Omit<RelationshipQuery, "page">;
export const defaultNetworkFilters: NetworkFilters = {
    search: "", entity_type: "", relation_type: "", direction: "all", sort: "name",
};
export type NetworkState = {
    identity: string;
    rootFilters: NetworkFilters;
    branchFilters: NetworkFilters;
    middle: RelatedEntity | null;
    target: RelatedEntity | null;
    view: "overview" | "picker" | "connection";
    pickerType: string;
    page: number;
};
export function createNetworkState(identity: string): NetworkState {
    return { identity, rootFilters: { ...defaultNetworkFilters }, branchFilters: { ...defaultNetworkFilters },
        middle: null, target: null, view: "overview", pickerType: "", page: 1 };
}
export type NetworkAction =
    | { type: "filter"; patch: Partial<NetworkFilters> }
    | { type: "clearFilters" }
    | { type: "browse"; entityType?: string }
    | { type: "page"; page: number }
    | { type: "select"; entry: RelatedEntity }
    | { type: "overview" }
    | { type: "connection" }
    | { type: "root" };

export function networkReducer(state: NetworkState, action: NetworkAction): NetworkState {
    switch (action.type) {
        case "filter": {
            const key = state.middle ? "branchFilters" : "rootFilters";
            return { ...state, [key]: { ...state[key], ...action.patch }, page: 1, pickerType: "", view: "picker" };
        }
        case "clearFilters":
            return { ...state, [state.middle ? "branchFilters" : "rootFilters"]: { ...defaultNetworkFilters },
                page: 1, pickerType: "", view: "overview" };
        case "browse": return { ...state, view: "picker", pickerType: action.entityType ?? "", page: 1 };
        case "page": return { ...state, page: action.page };
        case "overview": return { ...state, view: "overview", pickerType: "", page: 1 };
        case "connection": return { ...state, view: state.middle ? "connection" : "overview" };
        case "root": return { ...state, middle: null, target: null, view: "overview", pickerType: "", page: 1 };
        case "select": return state.middle
            ? { ...state, target: action.entry, view: "connection" }
            : { ...state, middle: action.entry, target: null, branchFilters: { ...defaultNetworkFilters },
                view: "connection", pickerType: "", page: 1 };
    }
}

export function networkGroupPositions(count: number): Array<{ x: number; y: number }> {
    return Array.from({ length: count }, (_, index) => {
        const angle = -Math.PI / 2 + index * Math.PI * 2 / count;
        return { x: 220 + Math.cos(angle) * 154, y: 140 + Math.sin(angle) * 98 };
    });
}
