export function reconcileEgoTypes(current: string[], known: readonly string[], available: readonly string[], artistChanged: boolean): string[] {
    if (artistChanged || known.length === 0) return [...available];
    if (known.every((type) => current.includes(type))) return [...new Set([...current, ...available])];
    return current;
}
