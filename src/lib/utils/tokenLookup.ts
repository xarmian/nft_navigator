export type TokenLookupStatus = 'found' | 'missing' | 'failed';

/**
 * Classify an indexer token lookup response.
 * A non-2xx response or a body without a tokens array is a failure;
 * a valid body without the requested token means the token does not exist.
 */
export function classifyTokenLookup(ok: boolean, body: unknown, tokenId: string): TokenLookupStatus {
	if (!ok || body === null || typeof body !== 'object') return 'failed';
	const tokens = (body as { tokens?: unknown }).tokens;
	if (!Array.isArray(tokens)) return 'failed';
	const wanted = String(tokenId);
	const match = tokens.some(
		(t) => t !== null && typeof t === 'object' && String((t as { tokenId?: unknown }).tokenId) === wanted
	);
	return match ? 'found' : 'missing';
}

/**
 * Whether a token query may be answered from the cached tokens of a collection.
 * The cache holds tokens of every owner, so a query for one owner must not use it:
 * the result decides what that owner may read and post.
 */
export function canUseCollectionCache(params: {
	contractId?: string | number;
	tokenId?: string;
	owner?: string;
	invalidate?: boolean;
}): boolean {
	return Boolean(params.contractId && !params.tokenId && !params.owner && !params.invalidate);
}
