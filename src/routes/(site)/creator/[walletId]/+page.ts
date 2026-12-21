import { redirect } from '@sveltejs/kit';
import { walletPath } from '$lib/market/wallets';

/** A creator is a wallet that made something, so both share one page. */
export const load = ({ params }: { params: { walletId: string } }) => {
	throw redirect(308, walletPath(params.walletId, 'created'));
};
