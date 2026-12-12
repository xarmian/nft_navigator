import algosdk from 'algosdk';
import { abi, CONTRACT } from 'ulujs';
import { NAUTILUS_CONTRACT_ID as marketplaceId, zeroAddress } from '$lib/data/constants';
import type { Token } from '$lib/data/types';
import { algodClient, algodIndexer } from './algod';
import { mimirBaseURL } from './mimir';
import { findOpenListingIds, planCancel } from './openListings';
import { exactTokenId } from './tokenId';

export function openListingIds(token: Token, seller: string, signal: AbortSignal) {
	return findOpenListingIds({
		baseUrl: mimirBaseURL,
		marketplaceId,
		collectionId: token.contractId,
		tokenId: token.tokenId,
		seller,
		fetch,
		signal
	});
}

export async function buildMarketplaceDeletes(
	token: Token,
	seller: string,
	ids: bigint[],
	clearApproval = false
) {
	const acc = { addr: seller, sk: new Uint8Array(0) };
	const builder = (id: number, spec: typeof abi.mp) =>
		new CONTRACT(id, algodClient, algodIndexer, spec, acc, true, false, true);
	const extra = [];
	if (clearApproval) {
		const nft = builder(Number(token.contractId), abi.arc72);
		const approval = await nft.arc72_approve(zeroAddress, exactTokenId(token.tokenId));
		extra.push({ ...approval.obj });
	}
	const market = builder(marketplaceId, abi.mp);
	for (const id of ids) {
		const removal = await market.a_sale_deleteListing(id);
		extra.push({ ...removal.obj, fee: 2000 });
	}
	const group = new CONTRACT(marketplaceId, algodClient, algodIndexer, abi.custom, acc);
	group.setFee(1000);
	group.setEnableGroupResourceSharing(true);
	group.setExtraTxns(extra);
	return await group.custom();
}

export function decodeTransactions(txns: string[]) {
	return txns.map((txn) => algosdk.decodeUnsignedTransaction(Buffer.from(txn, 'base64')));
}

export async function prepareMarketplaceCancel(token: Token, seller: string) {
	if (token.approved !== algosdk.getApplicationAddress(marketplaceId)) return null;
	const plan = await planCancel({
		findIds: (signal) => openListingIds(token, seller, signal),
		buildCancel: (ids) => buildMarketplaceDeletes(token, seller, ids, true)
	});
	if (!plan) return null;
	try {
		const txns = decodeTransactions(plan.txns);
		const approval = txns.find((tx) => tx.appIndex === Number(token.contractId));
		if (!approval?.group) return null;
		const group = Buffer.from(approval.group);
		if (!txns.every((tx) => tx.group && group.equals(tx.group))) return null;
		return { txns, deletedIds: plan.deletedIds, approvalTxId: approval.txID() };
	} catch {
		return null;
	}
}
