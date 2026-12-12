import type { NMessage, Token } from '$lib/data/types';
import type { getMessages } from '$lib/supabase-server';
import type { getTokensParams } from './indexer';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { parseCollectionId } from './loungeIds.ts';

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

	const id = parseCollectionId(cid);
	if (id === null) return [];
	const collectionId = String(id);
	if (!walletId || !isValid) return getMessages(collectionId, messageId, false, walletId, limit);

	const tokens = await getTokens({ owner: walletId, contractId: collectionId });
	return getMessages(collectionId, messageId, tokens.length > 0, walletId, limit);
}
