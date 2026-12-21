import { redirect } from '@sveltejs/kit';

/** There is no account to sign in to. Wallets connect from the header of every page. */
export const load = () => {
	redirect(308, '/');
};
