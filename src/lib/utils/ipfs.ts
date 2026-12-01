// No imports: this module is loaded directly by `node --test`.

/** Path-style IPFS gateway that still serves content to anonymous clients. */
export const IPFS_GATEWAY = 'https://ipfs.filebase.io/ipfs/';

/** Public path-style gateways that now reject anonymous requests (HTTP 429). */
const DEAD_GATEWAY_HOSTS = new Set([
	'ipfs.io',
	'gateway.ipfs.io',
	'dweb.link',
	'cloudflare-ipfs.com',
	'nftstorage.link',
	'w3s.link'
]);

const IPFS_SCHEME = /^ipfs:\/\/(?:ipfs\/)?/i;

/**
 * Rewrite an IPFS reference to a URL a browser can load.
 * - `ipfs://<cid>...` and `ipfs://ipfs/<cid>...` go through IPFS_GATEWAY.
 * - `http(s)://<dead gateway>/ipfs/...` moves to IPFS_GATEWAY with the same path, query and fragment.
 * - Anything else, including null, undefined and '', is returned unchanged.
 */
export function resolveIpfsUrl<T extends string | null | undefined>(url: T): T {
	if (!url) return url;

	if (IPFS_SCHEME.test(url)) {
		return (IPFS_GATEWAY + url.replace(IPFS_SCHEME, '')) as T;
	}

	if (!/^https?:\/\//i.test(url)) return url;

	let parsed: URL;
	try {
		parsed = new URL(url);
	} catch {
		return url;
	}
	if (!DEAD_GATEWAY_HOSTS.has(parsed.hostname) || !parsed.pathname.startsWith('/ipfs/')) {
		return url;
	}
	return (IPFS_GATEWAY + parsed.pathname.slice('/ipfs/'.length) + parsed.search + parsed.hash) as T;
}
