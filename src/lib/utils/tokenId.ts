export function unsignedInteger(value: unknown): bigint | undefined {
	if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) return BigInt(value);
	if (typeof value === 'string' && /^\d+$/.test(value)) return BigInt(value);
}

/** Reject unsafe numbers because a rounded ID may refer to a different token. */
export function exactTokenId(tokenId: string | number): bigint {
	const id = unsignedInteger(tokenId);
	if (id !== undefined) return id;
	throw new Error("This token's id could not be read.");
}
