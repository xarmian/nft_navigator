import type { Piece, SaleRow } from './piece';

/** Small seeded generator, so a selection stays the same for a whole day and on every server. */
function seeded(seed: number): () => number {
	let state = seed >>> 0;
	return () => {
		state = (state + 0x6d2b79f5) >>> 0;
		let t = state;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

function shuffle<T>(list: readonly T[], random: () => number): T[] {
	const result = [...list];
	for (let i = result.length - 1; i > 0; i--) {
		const j = Math.floor(random() * (i + 1));
		[result[i], result[j]] = [result[j], result[i]];
	}
	return result;
}

export function daySeed(now: number): number {
	return Math.floor(now / 86_400_000);
}

/**
 * Pieces from as many collections as possible. Collections take turns, whatever their size, and
 * none gives more than `perCollection`, so one large seller cannot fill the page.
 */
export function mixPieces(
	pieces: readonly Piece[],
	{ count, perCollection, seed }: { count: number; perCollection: number; seed: number }
): Piece[] {
	const random = seeded(seed);
	const groups = new Map<number, Piece[]>();
	for (const piece of pieces) {
		const group = groups.get(piece.contractId);
		if (group) group.push(piece);
		else groups.set(piece.contractId, [piece]);
	}
	// Order by ID first: the result must not depend on the order the listings arrived in.
	const order = [...groups.entries()]
		.sort(([a], [b]) => a - b)
		.map(([, group]) => [...group].sort((a, b) => (a.tokenId < b.tokenId ? -1 : 1)));
	const turns = shuffle(order, random).map((group) => shuffle(group, random));
	const picked: Piece[] = [];
	for (let turn = 0; turn < perCollection && picked.length < count; turn++) {
		for (const group of turns) {
			if (picked.length === count) break;
			if (group[turn]) picked.push(group[turn]);
		}
	}
	return picked;
}

export type SaleGroup = SaleRow & { others: number };

/**
 * One line per purchase. Somebody who buys eight pieces of a collection at one price, minutes
 * apart, gets one line that says so instead of eight.
 */
export function groupSales(sales: readonly SaleRow[], limit: number): SaleGroup[] {
	const groups: SaleGroup[] = [];
	for (const sale of [...sales].sort((a, b) => b.soldAt - a.soldAt)) {
		const same = groups.find(
			(group) =>
				group.buyer === sale.buyer &&
				group.piece.contractId === sale.piece.contractId &&
				group.price === sale.price &&
				group.unit?.symbol === sale.unit?.symbol &&
				group.soldAt - sale.soldAt < 3600
		);
		if (same) same.others++;
		else groups.push({ ...sale, others: 0 });
	}
	return groups.slice(0, limit);
}
