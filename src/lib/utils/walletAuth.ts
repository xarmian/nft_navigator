// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { zeroAddress } from '../data/constants.ts';

export async function isWalletVerified(
	walletId: string | undefined,
	token: string | undefined,
	verifyToken: (walletId: string, token: string) => Promise<boolean>
): Promise<boolean> {
	if (!walletId || !token || walletId === zeroAddress) return false;

	try {
		return (await verifyToken(walletId, token)) === true;
	} catch (error) {
		const message = error instanceof Error ? error.message : 'Wallet verification failed';
		console.error(message.replaceAll(token, '[redacted]'));
		return false;
	}
}
