import { error, redirect, type ServerLoadEvent } from '@sveltejs/kit';
import { orNull } from '$lib/market/load';
import { shortAddress } from '$lib/market/piece';
import {
	loadCreated,
	loadHoldings,
	loadProfile,
	loadWalletListings,
	loadWalletLog,
	previewImage,
	within
} from '$lib/market/walletLoad';
import { isWalletAddress, readWalletPath, walletPath } from '$lib/market/wallets';
import { getWalletBalance } from '$lib/utils/currency';

/** How long the page waits for a name before it starts with the address. */
const NAME_WAIT = 700;

export const load = async ({ params, fetch, cookies, untrack }: ServerLoadEvent) => {
	// Every section comes from this one load, so changing the section must not run it again.
	const first = params.wallet ?? '';
	const second = untrack(() => params.view ?? '');
	const { wallet, view } = readWalletPath(`${first}/${second}`);

	if (!wallet) {
		// The site keeps the connected address in this cookie.
		const connected = cookies.get('avm-wallet');
		if (isWalletAddress(connected)) throw redirect(307, walletPath(connected, view ?? undefined));
		return {
			wallet: null,
			pageMetaTags: {
				title: 'Your pieces',
				description: 'See what a wallet holds, sells and has made on the Voi network.'
			}
		};
	}
	if (!isWalletAddress(wallet)) throw error(404, 'Wallet not found');
	// Sections that were replaced, and the section that needs no name of its own.
	if (second && walletPath(wallet, view ?? undefined) !== `/portfolio/${wallet}/${second}`) {
		throw redirect(308, walletPath(wallet, view ?? undefined));
	}

	// All at once. The page starts right away and each part fills in when it arrives.
	const profile = orNull(loadProfile(wallet));
	const parts = {
		holdings: orNull(loadHoldings(fetch, wallet)),
		listed: orNull(loadWalletListings(fetch, wallet)),
		created: orNull(loadCreated(fetch, wallet)),
		log: orNull(loadWalletLog(fetch, wallet)),
		balance: orNull(getWalletBalance(wallet, 0)),
		profile
	};
	const known = await within(profile, NAME_WAIT, null);
	const name = known?.name ?? shortAddress(wallet);

	return {
		wallet,
		known,
		...parts,
		now: Date.now(),
		pageMetaTags: {
			title: name,
			description: `What ${name} holds, sells and has made on the Voi network.`,
			imageUrl: previewImage(known?.metadata?.avatar)
		}
	};
};
