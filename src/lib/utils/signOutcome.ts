export type SignOutcome =
	| { submitted: true; txIds: string[] }
	| { submitted: false; reason: 'rejected-by-node' };

function stringIds(value: unknown): string[] {
	return Array.isArray(value) ? value.filter((id) => typeof id === 'string') : [];
}

export function outcomeFromResult(result: unknown): SignOutcome {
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

	// Keep polling unless the node definitely rejected every group.
	const groups = 'groups' in err && Array.isArray(err.groups) ? err.groups : [];
	if (groups.length && groups.every((group) => group?.state === 'not-sent')) {
		return { submitted: false, reason: 'rejected-by-node' };
	}

	const txIds = groups
		.filter((group) => group?.state === 'confirmed' || group?.state === 'submitted-unconfirmed')
		.flatMap((group) => stringIds(group.txIds));
	return { submitted: true, txIds };
}
