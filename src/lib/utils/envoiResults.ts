export function usableSearchResults<T extends { name?: unknown; address?: unknown }>(
	results: unknown
): T[] {
	if (!Array.isArray(results)) return [];

	return results.filter(
		(entry) =>
			entry !== null &&
			typeof entry === 'object' &&
			typeof entry.name === 'string' &&
			entry.name.trim() !== '' &&
			typeof entry.address === 'string' &&
			entry.address.trim() !== ''
	);
}
