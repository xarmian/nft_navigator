import { test } from 'node:test';
import assert from 'node:assert/strict';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { outcomeFromError, outcomeFromResult } from './signOutcome.ts';

const code = 'SIGNER_SUBMISSION_FAILED';

test('successful signing keeps only string transaction IDs', () => {
	assert.deepEqual(outcomeFromResult(['A', 'B']), { submitted: true, txIds: ['A', 'B'] });
	assert.deepEqual(outcomeFromResult(['A', 4]), { submitted: true, txIds: ['A'] });
	assert.deepEqual(outcomeFromResult(undefined), { submitted: true, txIds: [] });
});

test('confirmed and unconfirmed groups both need polling after submission fails', () => {
	const groups = [
		{ state: 'confirmed', txIds: ['A', 'B'] },
		{ state: 'submitted-unconfirmed', txIds: ['C'] }
	];
	assert.deepEqual(outcomeFromError({ code, groups }), { submitted: true, txIds: ['A', 'B', 'C'] });
});

test('the node rejected the submission when every group was unsent', () => {
	const groups = [{ state: 'not-sent', txIds: ['A'] }];
	assert.deepEqual(outcomeFromError({ code, groups }), {
		submitted: false,
		reason: 'rejected-by-node'
	});
});

test('a partially submitted batch excludes IDs of unsent groups', () => {
	const groups = [
		{ state: 'submitted-unconfirmed', txIds: ['A'] },
		{ state: 'not-sent', txIds: ['B'] }
	];
	assert.deepEqual(outcomeFromError({ code, groups }), { submitted: true, txIds: ['A'] });
});

test('missing group information cannot rule out submission', () => {
	assert.deepEqual(outcomeFromError({ code }), { submitted: true, txIds: [] });
});

test('other signer errors and non-object errors pass through', () => {
	for (const error of [{ code: 'SIGNER_DISCONNECTED' }, null, 'canceled']) {
		assert.equal(outcomeFromError(error), null);
	}
});

test('wallet rejection passes through', () => {
	assert.equal(outcomeFromError(new Error('User rejected')), null);
});
