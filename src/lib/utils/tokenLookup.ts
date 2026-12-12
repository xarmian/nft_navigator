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

type CollectionQuery = {
	contractId?: string | number;
	tokenId?: string;
	owner?: string;
	limit?: number;
	invalidate?: boolean;
};

export function isWholeCollectionQuery(params: CollectionQuery): boolean {
	return Boolean(params.contractId && !params.tokenId && !params.owner && params.limit === undefined);
}

export function canUseCollectionCache(params: CollectionQuery): boolean {
	return isWholeCollectionQuery(params) && !params.invalidate;
}
