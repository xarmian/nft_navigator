export type WalletRef = {
	address: string;
	walletId: string;
	isWatch: boolean;
	authenticated: boolean;
};

export function toWalletRef(
	account:
		| { address: string; walletId: string; isWatch?: boolean; authenticated?: boolean }
		| null
		| undefined
): WalletRef | null {
	if (!account) return null;
	const { address, walletId, isWatch = false, authenticated = false } = account;
	return { address, walletId, isWatch, authenticated };
}

export function signerOf(ref: WalletRef | null): { address: string; walletId: string } | null {
	if (!ref || ref.isWatch) return null;
	return { address: ref.address, walletId: ref.walletId };
}

export function pickerInstanceFor(viewportWidth: number): 'header' | 'menu' {
	return viewportWidth < 1024 ? 'menu' : 'header';
}
