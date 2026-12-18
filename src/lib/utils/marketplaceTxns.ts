import algosdk from 'algosdk';
import { abi, arc72, CONTRACT } from 'ulujs';
import { NAUTILUS_CONTRACT_ID as marketplaceId, zeroAddress } from '$lib/data/constants';
import type { Token } from '$lib/data/types';
import { ulujsAlgodClient, algodIndexer } from './algod';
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
		new CONTRACT(id, ulujsAlgodClient, algodIndexer, spec, acc, true, false, true);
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
	const group = new CONTRACT(marketplaceId, ulujsAlgodClient, algodIndexer, abi.custom, acc);
	group.setFee(1000);
	group.setEnableGroupResourceSharing(true);
	group.setExtraTxns(extra);
	return await group.custom();
}

function buildApprovalClear(token: Token, seller: string) {
	const acc = { addr: seller, sk: new Uint8Array(0) };
	const opts = { acc, formatBytes: false, simulate: true };
	const nft = new arc72(Number(token.contractId), ulujsAlgodClient, algodIndexer, opts);
	// ulujs declares a number here but encodes a bigint exactly.
	return nft.arc72_approve(
		zeroAddress,
		exactTokenId(token.tokenId) as unknown as number,
		true,
		true
	);
}

export function decodeTransactions(txns: string[]) {
	return txns.map((txn) => algosdk.decodeUnsignedTransaction(Buffer.from(txn, 'base64')));
}

export async function prepareMarketplaceCancel(token: Token, seller: string) {
	if (token.approved !== algosdk.getApplicationAddress(marketplaceId).toString()) return null;
	const plan = await planCancel({
		findIds: (signal) => openListingIds(token, seller, signal),
		buildCancel: (ids) => buildMarketplaceDeletes(token, seller, ids, true),
		buildApproval: () => buildApprovalClear(token, seller)
	});
	if (!plan) return null;
	try {
		const txns = decodeTransactions(plan.txns);
		const approval = txns.find((tx) => tx.applicationCall?.appIndex === BigInt(token.contractId));
		if (!approval) return null;
		if (txns.length > 1) {
			if (!approval.group) return null;
			const group = Buffer.from(approval.group);
			if (!txns.every((tx) => tx.group && group.equals(tx.group))) return null;
		}
		return { txns, deletedIds: plan.deletedIds, approvalTxId: approval.txID() };
	} catch {
		return null;
	}
}
