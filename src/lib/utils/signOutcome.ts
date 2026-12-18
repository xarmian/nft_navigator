export type SignOutcome =
	| { submitted: true; txIds: string[] }
	| { submitted: false; reason: 'rejected-by-node'; message?: string };

type NodeFailure = {
	message?: unknown;
	response?: { status?: unknown; body?: { message?: unknown } };
};

function stringIds(value: unknown): string[] {
	return Array.isArray(value) ? value.filter((id) => typeof id === 'string') : [];
}

export function outcomeFromResult(result: unknown): SignOutcome {
	if (result && typeof result === 'object' && 'txIds' in result) {
		const { txIds } = result;
		if (Array.isArray(txIds) && txIds.every((id) => typeof id === 'string')) {
			return { submitted: true, txIds };
		}
	}
	return { submitted: true, txIds: stringIds(result) };
}

export function outcomeFromError(err: unknown): SignOutcome | null {
	if (
		!err ||
		typeof err !== 'object' ||
		!('code' in err) ||
		err.code !== 'SIGNER_SUBMISSION_FAILED'
	) {
		return null;
	}

	const groups = 'groups' in err && Array.isArray(err.groups) ? err.groups : [];
	const cause =
		'cause' in err && err.cause && typeof err.cause === 'object'
			? (err.cause as NodeFailure)
			: undefined;
	const detail = typeof cause?.message === 'string' ? cause.message : '';
	// An application rejection rules out the entire submission only for a single atomic group.
	const rejectedGroup =
		groups.length === 1 &&
		cause?.response?.status === 400 &&
		!/already|in pool/i.test(detail) &&
		/logic eval|rejected by|approvalprogram|assert failed|err opcode/i.test(detail);
	if (rejectedGroup || (groups.length && groups.every((group) => group?.state === 'not-sent'))) {
		const bodyMessage = cause?.response?.body?.message;
		const message = (typeof bodyMessage === 'string' ? bodyMessage : detail).trim().slice(0, 200);
		return { submitted: false, reason: 'rejected-by-node', ...(message && { message }) };
	}

	const txIds = groups
		.filter((group) => group?.state === 'confirmed' || group?.state === 'submitted-unconfirmed')
		.flatMap((group) => stringIds(group.txIds));
	return { submitted: true, txIds };
}
