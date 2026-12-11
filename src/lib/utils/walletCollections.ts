export type WalletQueryStatus = 'idle' | 'loading' | 'loaded' | 'error';
export type MineTabView = 'connect' | 'loading' | 'error' | 'empty' | 'results';

/** Decide what the directory's Mine tab shows for the wallet's collections query. */
export function mineTabView(state: { hasWallet: boolean; status: WalletQueryStatus; count: number }): MineTabView {
	if (!state.hasWallet) return 'connect';
	switch (state.status) {
		case 'error':
			return 'error';
		case 'loaded':
			return state.count > 0 ? 'results' : 'empty';
		default:
			return 'loading';
	}
}

/**
 * Tracks the newest wallet query so a response for an older request, or for a wallet
 * that is no longer selected, is ignored.
 */
export function createWalletRequestGuard(): {
	begin(address: string | null): number;
	accepts(ticket: number, currentAddress: string | null): boolean;
} {
	let current = 0;
	let currentFor: string | null = null;
	return {
		begin(address) {
			current += 1;
			currentFor = address;
			return current;
		},
		accepts(ticket, currentAddress) {
			return ticket === current && currentFor !== null && currentFor === currentAddress;
		}
	};
}
