// The indexer sends a boolean. processTokenResponse converts it to a string.
export function isBurned(value: boolean | string): boolean {
	return value === true || value === 'true';
}

export function tokenFilters(tab: string, owner?: string) {
	if (tab === 'burned') return { isBurned: true };
	if (tab === 'mine') return { owner };
	return {};
}
