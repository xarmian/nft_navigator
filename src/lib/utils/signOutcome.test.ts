import { test } from 'node:test';
import assert from 'node:assert/strict';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { outcomeFromError, outcomeFromResult } from './signOutcome.ts';

const code = 'SIGNER_SUBMISSION_FAILED';

test('successful signing reads transaction IDs from the wallet result', () => {
	const result = { txIds: ['A', 'B'], confirmedRound: 123n };
	assert.deepEqual(outcomeFromResult(result), { submitted: true, txIds: ['A', 'B'] });
	assert.deepEqual(outcomeFromResult({ txIds: ['A', 4] }), { submitted: true, txIds: [] });
});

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

const unconfirmed = { state: 'submitted-unconfirmed', txIds: ['A'] };
const logicError = {
	message: 'Bad request: logic eval error',
	response: { status: 400, body: { message: 'assert failed in the approval program' } }
};

test('a logic evaluation rejection of a single group reports the node response', () => {
	assert.deepEqual(outcomeFromError({ code, groups: [unconfirmed], cause: logicError }), {
		submitted: false,
		reason: 'rejected-by-node',
		message: logicError.response.body.message
	});
});

test('a logic evaluation rejection cannot rule out submission of another group', () => {
	const groups = [unconfirmed, { state: 'not-sent', txIds: ['B'] }];
	assert.deepEqual(outcomeFromError({ code, groups, cause: logicError }), {
		submitted: true,
		txIds: ['A']
	});
});

for (const cause of [
	{ message: 'already in ledger: logic eval error', response: { status: 400 } },
	{ message: 'in pool: assert failed', response: { status: 400 } },
	{ message: 'unknown failure', response: { status: 400 } },
	{ message: 'logic eval error', response: { status: 500 } },
	{ message: 'rejected by ApprovalProgram' }
]) {
	test(`keep polling for ${cause.response?.status ?? 'no response'} and ${cause.message}`, () => {
		assert.deepEqual(outcomeFromError({ code, groups: [unconfirmed], cause }), {
			submitted: true,
			txIds: ['A']
		});
	});
}

test('an unsent group falls back to the cause message and limits it to 200 characters', () => {
	const groups = [{ state: 'not-sent' }];
	const message = 'overspend ' + 'x'.repeat(200);
	const cause = { message, response: { status: 400, body: { message: 42 } } };
	assert.deepEqual(outcomeFromError({ code, groups, cause }), {
		submitted: false,
		reason: 'rejected-by-node',
		message: message.slice(0, 200)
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
