import algosdk from 'algosdk';
import type { Listing as ArcpayListing } from '../arcpay';
import type { Token } from '../data/types';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { NAUTILUS_CONTRACT_ID, zeroAddress } from '../data/constants.ts';

const CACHE_MS = 5 * 60 * 1000;
const ANSWER_MS = 15 * 1000;

export type ArcpayAnswer =
	| { state: 'listing'; listing: ArcpayListing }
	| { state: 'none' }
	| { state: 'unchecked' };

/** What Arcpay's client answers, or nothing when there is no client. */
type Read = () => Promise<{ data: unknown; error: unknown } | undefined>;

const nautilusAddress = algosdk.getApplicationAddress(NAUTILUS_CONTRACT_ID).toString();

/** Whether an Arcpay listing could still sell the piece: only another approved address can be one. */
export function arcpayMatters(approved: string | null | undefined): boolean {
	return !!approved && approved !== zeroAddress && approved !== nautilusAddress;
}

/** Why the Nautilus dialog leaves this listing alone, or null when it can handle it. */
export function arcpayRefusal(listing: { source?: string | null } | null): string | null {
	return listing?.source === 'arcpay'
		? 'This piece is listed on Arcpay. Close this window and cancel that listing first.'
		: null;
}

/** All listings, newest first, or null when Arcpay gave no good answer in time. */
async function readListings(read: Read): Promise<ArcpayListing[] | null> {
	let timer: ReturnType<typeof setTimeout> | undefined;
	const tooLate = new Promise<never>((_, reject) => {
		timer = setTimeout(() => reject(new Error('Arcpay did not answer in time')), ANSWER_MS);
	});
	try {
		const response = await Promise.race([read(), tooLate]);
		if (!response) return null;
		if (response.error) throw response.error;
		if (!Array.isArray(response.data)) return null;
		return (response.data as ArcpayListing[])
			.map((listing) => ({
				...listing,
				auctions: listing.auctions || [],
				sales: listing.sales || []
			}))
			.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
	} catch (error) {
		console.error('Arcpay listings could not be read:', error);
		return null;
	} finally {
		clearTimeout(timer);
	}
}

export function createArcpayLookup(read: Read) {
	let cache: { listings: ArcpayListing[]; readAt: number } | null = null;
	let pending: Promise<ArcpayListing[] | null> | null = null;

	function getListings(): Promise<ArcpayListing[] | null> {
		const now = Date.now();
		if (cache && now - cache.readAt < CACHE_MS) return Promise.resolve(cache.listings);
		if (pending) return pending;

		const current = readListings(read).then((listings) => {
			// After an invalidation this read is out of date, and a newer one may be pending.
			if (pending === current) {
				pending = null;
				if (listings) cache = { listings, readAt: now };
			}
			return listings;
		});
		pending = current;
		return current;
	}

	return {
		// A new listing is paid for while it is still pending. A listing can stay active after its
		// piece was moved or listed elsewhere, so only the one whose contract may still move the
		// piece counts.
		async getTokenListing(
			token: Pick<Token, 'contractId' | 'tokenId' | 'approved'>
		): Promise<ArcpayAnswer> {
			const listings = await getListings();
			if (!listings) return { state: 'unchecked' };
			const listing = listings.find(
				(listing) =>
					listing.asset_id === `${token.contractId}/${token.tokenId}` &&
					(listing.status === 'active' || listing.status === 'pending') &&
					algosdk.getApplicationAddress(Number(listing.app_id)).toString() === token.approved
			);
			return listing ? { state: 'listing', listing } : { state: 'none' };
		},
		invalidate() {
			cache = null;
			pending = null;
		}
	};
}
