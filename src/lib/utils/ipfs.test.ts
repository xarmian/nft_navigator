import { test } from 'node:test';
import assert from 'node:assert/strict';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { IPFS_GATEWAY, resolveIpfsUrl } from './ipfs.ts';

const CID = 'bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi';

test('gateway is the working one', () =>
	assert.equal(IPFS_GATEWAY, 'https://ipfs.filebase.io/ipfs/'));
test('plain ipfs:// CID', () =>
	assert.equal(resolveIpfsUrl(`ipfs://${CID}`), `https://ipfs.filebase.io/ipfs/${CID}`));
test('ipfs:// CID with path', () =>
	assert.equal(
		resolveIpfsUrl(`ipfs://${CID}/images/12.png`),
		`https://ipfs.filebase.io/ipfs/${CID}/images/12.png`
	));
test('ipfs:// CID with #arc3 fragment', () =>
	assert.equal(resolveIpfsUrl(`ipfs://${CID}#arc3`), `https://ipfs.filebase.io/ipfs/${CID}#arc3`));
test('ipfs:// CID with query', () =>
	assert.equal(
		resolveIpfsUrl(`ipfs://${CID}/a.json?x=1`),
		`https://ipfs.filebase.io/ipfs/${CID}/a.json?x=1`
	));
test('doubled ipfs://ipfs/ prefix', () =>
	assert.equal(
		resolveIpfsUrl(`ipfs://ipfs/${CID}/1.png`),
		`https://ipfs.filebase.io/ipfs/${CID}/1.png`
	));
test('uppercase IPFS:// scheme', () =>
	assert.equal(resolveIpfsUrl(`IPFS://${CID}`), `https://ipfs.filebase.io/ipfs/${CID}`));
test('mixed-case Ipfs://IPFS/ doubled prefix', () =>
	assert.equal(resolveIpfsUrl(`Ipfs://IPFS/${CID}`), `https://ipfs.filebase.io/ipfs/${CID}`));

for (const host of [
	'ipfs.io',
	'gateway.ipfs.io',
	'dweb.link',
	'cloudflare-ipfs.com',
	'nftstorage.link',
	'w3s.link'
]) {
	test(`dead gateway ${host} is rewritten, keeping path, query and fragment`, () =>
		assert.equal(
			resolveIpfsUrl(`https://${host}/ipfs/${CID}/meta/1.png?w=200#arc3`),
			`https://ipfs.filebase.io/ipfs/${CID}/meta/1.png?w=200#arc3`
		));
	test(`dead gateway ${host} over http is rewritten`, () =>
		assert.equal(
			resolveIpfsUrl(`http://${host}/ipfs/${CID}`),
			`https://ipfs.filebase.io/ipfs/${CID}`
		));
	test(`dead gateway ${host} with a non-/ipfs/ path is unchanged`, () =>
		assert.equal(
			resolveIpfsUrl(`https://${host}/ipns/example.eth`),
			`https://${host}/ipns/example.eth`
		));
}

test('lookalike host ipfs.io.evil.com is unchanged', () =>
	assert.equal(
		resolveIpfsUrl(`https://ipfs.io.evil.com/ipfs/${CID}`),
		`https://ipfs.io.evil.com/ipfs/${CID}`
	));
test('lookalike host notipfs.io is unchanged', () =>
	assert.equal(resolveIpfsUrl(`https://notipfs.io/ipfs/${CID}`), `https://notipfs.io/ipfs/${CID}`));
test('subdomain-style gateway URL is unchanged', () =>
	assert.equal(
		resolveIpfsUrl(`https://${CID}.ipfs.dweb.link/1.png`),
		`https://${CID}.ipfs.dweb.link/1.png`
	));
test('pinata gateway is unchanged', () =>
	assert.equal(
		resolveIpfsUrl(`https://gateway.pinata.cloud/ipfs/${CID}`),
		`https://gateway.pinata.cloud/ipfs/${CID}`
	));
test('highforge CDN is unchanged', () =>
	assert.equal(
		resolveIpfsUrl('https://prod.cdn.highforge.io/t/1/2.png'),
		'https://prod.cdn.highforge.io/t/1/2.png'
	));
test('https non-IPFS URL is unchanged', () =>
	assert.equal(resolveIpfsUrl('https://example.com/a.png'), 'https://example.com/a.png'));
test('data: URL is unchanged', () =>
	assert.equal(resolveIpfsUrl('data:image/png;base64,AAAA'), 'data:image/png;base64,AAAA'));
test('relative path is unchanged', () => assert.equal(resolveIpfsUrl('/blank.png'), '/blank.png'));
test('empty string passes through', () => assert.equal(resolveIpfsUrl(''), ''));
test('null passes through', () => assert.equal(resolveIpfsUrl(null), null));
test('undefined passes through', () => assert.equal(resolveIpfsUrl(undefined), undefined));
