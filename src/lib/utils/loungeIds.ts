export function parseCollectionId(raw: unknown): number | null {
	if (typeof raw === 'string') {
		if (!/^[1-9][0-9]*$/.test(raw)) return null;
		raw = Number(raw);
	}
	return typeof raw === 'number' && Number.isSafeInteger(raw) && raw > 0 ? raw : null;
}

export function parseCommentId(raw: unknown): number | null | undefined {
	if (raw === undefined || raw === null || raw === '' || raw === 0 || raw === '0') return null;
	return parseCollectionId(raw) ?? undefined;
}

export function messageHasComment(
	message: { comments?: { id?: number | string }[] } | null | undefined,
	commentId: number
): boolean {
	return message?.comments?.some(({ id }) => Number(id) === commentId) ?? false;
}
