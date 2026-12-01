import { test } from 'node:test';
import assert from 'node:assert/strict';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { handleIpfsImageError } from './ipfsImageFallback.ts';

const CID = 'bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi';
const FILEBASE = `https://ipfs.filebase.io/ipfs/${CID}`;
const IPFS_LENS = `https://gw.ipfs-lens.dev/ipfs/${CID}`;
const PINATA = `https://gateway.pinata.cloud/ipfs/${CID}`;

function fakeEvent(target: unknown) {
	const event = {
		target,
		stopped: 0,
		stopImmediatePropagation() {
			event.stopped++;
		}
	};
	return event;
}

test('a filebase image is retried on ipfs-lens and the event stopped', () => {
	const img = { tagName: 'IMG', src: FILEBASE, currentSrc: FILEBASE };
	const event = fakeEvent(img);
	handleIpfsImageError(event as unknown as Event);
	assert.equal(img.src, IPFS_LENS);
	assert.equal(event.stopped, 1);
});

test('a pinata image is left alone and the event not stopped', () => {
	const img = { tagName: 'IMG', src: PINATA, currentSrc: PINATA };
	const event = fakeEvent(img);
	handleIpfsImageError(event as unknown as Event);
	assert.equal(img.src, PINATA);
	assert.equal(event.stopped, 0);
});

test('a non-IMG target is ignored', () => {
	const el = { tagName: 'SCRIPT', src: FILEBASE, currentSrc: '' };
	const event = fakeEvent(el);
	handleIpfsImageError(event as unknown as Event);
	assert.equal(el.src, FILEBASE);
	assert.equal(event.stopped, 0);
});

test('a null target is ignored', () => {
	const event = fakeEvent(null);
	assert.doesNotThrow(() => handleIpfsImageError(event as unknown as Event));
	assert.equal(event.stopped, 0);
});

test('currentSrc is preferred over src', () => {
	const img = { tagName: 'IMG', src: 'https://example.com/a.png', currentSrc: FILEBASE };
	const event = fakeEvent(img);
	handleIpfsImageError(event as unknown as Event);
	assert.equal(img.src, IPFS_LENS);
	assert.equal(event.stopped, 1);
});
