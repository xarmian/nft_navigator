/** Reject unsafe numbers because a rounded ID may refer to a different token. */
export function exactTokenId(tokenId: string | number): bigint {
	if (typeof tokenId === 'string' && /^\d+$/.test(tokenId)) return BigInt(tokenId);
	if (typeof tokenId === 'number' && Number.isSafeInteger(tokenId) && tokenId >= 0) {
		return BigInt(tokenId);
	}
	throw new Error("This token's id could not be read.");
}
