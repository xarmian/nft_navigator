export type SearchStatus = 'idle' | 'loading' | 'loaded' | 'error';
export type SearchViewState = 'results' | 'loading' | 'empty' | 'error' | 'unfiltered';

/** True when the search text or any filter value is non-empty. */
export function isActiveQuery(searchText: string, filters: Record<string, string>): boolean {
	if ((searchText ?? '').trim() !== '') return true;
	return Object.values(filters ?? {}).some((v) => (v ?? '') !== '');
}

/** Stable key for a query: trimmed search plus non-empty filters sorted by key. */
export function queryKey(searchText: string, filters: Record<string, string>): string {
	const entries = Object.entries(filters ?? {})
		.filter(([, v]) => (v ?? '') !== '')
		.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
	return JSON.stringify([(searchText ?? '').trim(), entries]);
}

/** Tracks the newest request so responses from older requests can be ignored. */
export function createLatestGate(): { begin(): number; isLatest(ticket: number): boolean } {
	let current = 0;
	return {
		begin() {
			current += 1;
			return current;
		},
		isLatest(ticket: number) {
			return ticket === current;
		}
	};
}

/** Decide which view a token grid shows for the current search state. */
export function searchView(state: { active: boolean; status: SearchStatus; count: number }): SearchViewState {
	if (!state.active) return 'unfiltered';
	switch (state.status) {
		case 'error':
			return 'error';
		case 'loaded':
			return state.count > 0 ? 'results' : 'empty';
		default:
			return 'loading';
	}
}
