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

export function listingMetadata(metadata?: { royalties?: unknown }): string {
	let royalties = metadata?.royalties;
	if (royalties === undefined || royalties === '') {
		royalties = Buffer.alloc(royaltyBytes).toString('base64');
	} else if (!validRoyalties(royalties)) {
		throw new Error('This token has invalid royalty data.');
	}
	return JSON.stringify({ ...metadata, royalties });
}
