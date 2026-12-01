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

/** Gateways tried, in order, after IPFS_GATEWAY when an IPFS image fails to load. */
export const IPFS_FALLBACK_GATEWAYS: readonly string[] = [
	'https://gw.ipfs-lens.dev/ipfs/',
	'https://gateway.pinata.cloud/ipfs/'
];

const GATEWAY_CHAIN: readonly string[] = [IPFS_GATEWAY, ...IPFS_FALLBACK_GATEWAYS];

/**
 * Move a URL on a known IPFS gateway to the next gateway in the chain, keeping
 * the path, query and fragment. Returns null on the last gateway or for any
 * URL that does not start with a gateway in the chain.
 */
export function nextIpfsGatewayUrl(url: string): string | null {
	if (!url) return null;
	const index = GATEWAY_CHAIN.findIndex((gateway) => url.startsWith(gateway));
	if (index === -1 || index === GATEWAY_CHAIN.length - 1) return null;
	return GATEWAY_CHAIN[index + 1] + url.slice(GATEWAY_CHAIN[index].length);
}
