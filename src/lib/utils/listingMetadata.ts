// ulujs reads four uint16 point values followed by three 32-byte addresses.
const royaltyBytes = 4 * 2 + 3 * 32;

// The marketplace contract refuses a listing unless the three creator shares add up to this.
const fullShare = 10000;

function readRoyalties(value: unknown): { points: number; shares: number } | undefined {
	if (typeof value !== 'string') return;
	const bytes = Buffer.from(value, 'base64');
	if (bytes.length !== royaltyBytes) return;

	// Buffer ignores invalid characters. Round-trip with or without the final padding.
	const encoded = bytes.toString('base64');
	if (value !== encoded && value + '=' !== encoded) return;

	return {
		points: bytes.readUInt16BE(0),
		shares: bytes.readUInt16BE(2) + bytes.readUInt16BE(4) + bytes.readUInt16BE(6)
	};
}

/** No royalty, with the full share given to an empty first creator. */
function noRoyalties(): string {
	const record = Buffer.alloc(royaltyBytes);
	record.writeUInt16BE(fullShare, 2);
	return record.toString('base64');
}

// Pages that resolve an envoi name always set envoiName, and may write any of these keys. On such a
// token they do not show that its own metadata loaded.
const envoiKeys = ['envoiName', 'envoiMetadata', 'displayName', 'name', 'avatar', 'image'];

function hasOwnMetadata(metadata: unknown): metadata is object {
	if (typeof metadata !== 'object' || metadata === null) return false;
	const keys = Object.keys(metadata);
	return 'envoiName' in metadata ? keys.some((key) => !envoiKeys.includes(key)) : keys.length > 0;
}

/**
 * The metadata string for ulujs mp.list. When royalties are enforced, a token whose metadata did not
 * load is refused: it looks the same as a token with no royalties, and the creator would lose theirs.
 */
export function listingMetadata(
	metadata: { royalties?: unknown } | null | undefined,
	enforceRoyalties = true
): string {
	if (enforceRoyalties && !hasOwnMetadata(metadata)) {
		throw new Error("This token's details could not be loaded, so its royalties are unknown. Please try again later.");
	}

	let royalties = metadata?.royalties;
	if (royalties === undefined || royalties === null || royalties === '') {
		royalties = noRoyalties();
	} else {
		const record = readRoyalties(royalties);
		if (!record || (record.points > 0 && record.shares !== fullShare)) {
			throw new Error('This token has invalid royalty data.');
		}
		if (record.shares !== fullShare) royalties = noRoyalties();
	}
	return JSON.stringify({ ...metadata, royalties });
}

/** The exemption belongs to the collection, so a first listing and a re-price get the same answer. */
export function shouldEnforceRoyalties(contractId: number | string, exemptCollections: number[]): boolean {
	return !exemptCollections.includes(Number(contractId));
}
