import type { Transaction } from 'algosdk';
import {
	signAndSendTransactions,
	uiStore,
	walletStore,
	type TransactionSigner
} from 'avm-wallet-svelte';
import { toStore, type Readable } from 'svelte/store';
import { outcomeFromError, outcomeFromResult, type SignOutcome } from './utils/signOutcome';
import { pickerInstanceFor, toWalletRef, type WalletRef } from './utils/walletRef';

export { Web3Wallet, verifyToken } from 'avm-wallet-svelte';
export { signerOf, type WalletRef } from './utils/walletRef';

export function getSelectedWallet(): WalletRef | null {
	return toWalletRef(walletStore.selectedAccount);
}

export const selectedWallet: Readable<WalletRef | null> = toStore(getSelectedWallet);
export const connectedWallets: Readable<WalletRef[]> = toStore(() =>
	walletStore.accounts.map((account) => toWalletRef(account)!)
);

export function openWalletPicker(): void {
	uiStore.openWalletList(pickerInstanceFor(window.innerWidth));
}

export async function signAndSendGroup(
	txns: Transaction[],
	signer: { address: string; walletId: string },
	message?: string
): Promise<SignOutcome> {
	try {
		// Wallet IDs come from the package's connected accounts.
		const result = await signAndSendTransactions(
			[txns],
			signer as TransactionSigner,
			message ? { message } : undefined
		);
		return outcomeFromResult(result);
	} catch (err) {
		const outcome = outcomeFromError(err);
		if (!outcome) throw err;
		return outcome;
	}
}
