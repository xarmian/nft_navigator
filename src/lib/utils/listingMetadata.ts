// ulujs reads four uint16 point values followed by three 32-byte addresses.
const royaltyBytes = 4 * 2 + 3 * 32;

function validRoyalties(value: unknown): value is string {
	if (typeof value !== 'string') return false;
	const bytes = Buffer.from(value, 'base64');
	if (bytes.length !== royaltyBytes) return false;

	// Buffer ignores invalid characters. Round-trip with or without the final padding.
	const encoded = bytes.toString('base64');
	return value === encoded || value + '=' === encoded;
}

/** No royalty. The marketplace contract needs the three creator shares to add up to 10000. */
function noRoyalties(): string {
	const record = Buffer.alloc(royaltyBytes);
	record.writeUInt16BE(10000, 2);
	return record.toString('base64');
}

// Pages add these to a token, so they do not show that its own metadata loaded.
const addedByPages = ['envoiName', 'envoiMetadata', 'displayName'];

/**
 * The metadata string for ulujs mp.list. When royalties are enforced, a token whose metadata did not
 * load is refused: it looks the same as a token with no royalties, and the creator would lose theirs.
 */
export function listingMetadata(
	metadata: { royalties?: unknown } | null | undefined,
	enforceRoyalties = true
): string {
	const loaded =
		typeof metadata === 'object' &&
		Object.keys(metadata ?? {}).some((key) => !addedByPages.includes(key));
	if (enforceRoyalties && !loaded) {
		throw new Error("This token's details could not be loaded, so its royalties are unknown. Please try again later.");
	}

	let royalties = metadata?.royalties;
	if (royalties === undefined || royalties === null || royalties === '') {
		royalties = noRoyalties();
	} else if (!validRoyalties(royalties)) {
		throw new Error('This token has invalid royalty data.');
	}
	return JSON.stringify({ ...metadata, royalties });
}

/** The exemption belongs to the collection, so a first listing and a re-price get the same answer. */
export function shouldEnforceRoyalties(contractId: number | string, exemptCollections: number[]): boolean {
	return !exemptCollections.includes(Number(contractId));
}
