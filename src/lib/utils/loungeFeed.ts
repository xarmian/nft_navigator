import type { NMessage, Token } from '$lib/data/types';
import type { getMessages } from '$lib/supabase-server';
import type { getTokensParams } from './indexer';

type LoungeFeed = {
	cid: string;
	messageId: string | null;
	walletId: string | undefined;
	isValid: boolean;
	limit: number;
};

type Readers = {
	getTokens: (params: getTokensParams) => Promise<Pick<Token, 'contractId'>[]>;
	getMessages: (...args: Parameters<typeof getMessages>) => Promise<NMessage[]>;
};

export async function readLoungeMessages(
	{ cid, messageId, walletId, isValid, limit }: LoungeFeed,
	{ getTokens, getMessages }: Readers
): Promise<NMessage[]> {
	if (cid === 'all') return getMessages(null, null, false, walletId, limit);
	if (cid === '0') return [];

	if (cid === 'myfeed') {
		if (!walletId) return [];
		const tokens = await getTokens({ owner: walletId });
		if (!tokens.length) return [];
		const collectionIds = [...new Set(tokens.map((token) => String(token.contractId)))];
		return getMessages(collectionIds, null, isValid, walletId, limit);
	}

	if (!walletId || !isValid) return getMessages(cid, messageId, false, walletId, limit);

	// The collection cache can include tokens owned by other wallets.
	const tokens = await getTokens({ owner: walletId, contractId: cid, invalidate: true });
	return getMessages(cid, messageId, tokens.length > 0, walletId, limit);
}
