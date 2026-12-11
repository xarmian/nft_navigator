/**
 * Read a token number from a search query: `2`, `#2`, or text ending in `#<digits>`
 * such as `DORKS #2`. Surrounding spaces are ignored. Returns null for anything else,
 * including decimals, negative numbers and numbers too large to be exact.
 */
export function parseTokenNumberQuery(text: string): number | null {
	const trimmed = (text ?? '').trim();
	const match = /^#?(\d+)$/.exec(trimmed) ?? /#(\d+)$/.exec(trimmed);
	if (!match) return null;
	const value = Number(match[1]);
	return Number.isSafeInteger(value) ? value : null;
}

/**
 * Combine a token-id lookup with metadata text results: the token with that id comes
 * first, followed by the text results without it. Lookup results for any other id are ignored.
 */
export function mergeTokenIdMatch<T extends { tokenId: string | number }>(
	idResults: T[],
	textResults: T[],
	tokenNumber: number | null
): T[] {
	if (tokenNumber === null) return textResults;
	const wanted = String(tokenNumber);
	const match = idResults.find((t) => String(t.tokenId) === wanted);
	if (!match) return textResults;
	return [match, ...textResults.filter((t) => String(t.tokenId) !== wanted)];
}

/** Move the token with this id to the front of an already sorted list; other tokens keep their order. */
export function pinTokenFirst<T extends { tokenId: string | number }>(tokens: T[], tokenId: string | null): T[] {
	if (tokenId === null) return tokens;
	const index = tokens.findIndex((t) => String(t.tokenId) === tokenId);
	if (index <= 0) return tokens;
	return [tokens[index], ...tokens.slice(0, index), ...tokens.slice(index + 1)];
}
