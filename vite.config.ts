import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig, type Plugin } from 'vite';

const WALLET_DIALOGS = /\/node_modules\/(@blockshake\/defly-connect|@perawallet\/connect)\//;

/**
 * The Defly and Pera packages ask Google for fonts as soon as a page loads, even when nobody opens
 * their dialogs. This takes out the `@import` lines in their styles, and empties the address of the
 * stylesheet that newer versions of Pera add to the page. A link with no address loads nothing.
 */
function withoutGoogleFonts(): Plugin {
	return {
		name: 'wallet-dialogs-without-google-fonts',
		transform(code, id) {
			if (!WALLET_DIALOGS.test(id) || !code.includes('fonts.googleapis.com')) return;
			return {
				code: code
					.replace(/@import url\("https:\/\/fonts\.googleapis\.com\/[^"]*"\);/g, '')
					.replace(/"https:\/\/fonts\.googleapis\.com\/[^"]*"/g, '""'),
				map: null
			};
		}
	};
}

export default defineConfig({
	plugins: [withoutGoogleFonts(), sveltekit()],
	define: { global: "globalThis", },
	ssr: {
		noExternal: ['three', 'arcpay-sdk', 'algosdk','@txnlab/use-wallet']
	},
	/* optimizeDeps: {
		include: ['avm-wallet-svelte']
	},*/
});
