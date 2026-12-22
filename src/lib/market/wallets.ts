import type { IToken, ITransfer, ISale } from '$lib/utils/mimir';
import type { Token } from '$lib/data/types';
import type { Piece } from './piece';
import type { Unit } from './price';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { isArt, pieceFromToken, plain } from './piece.ts';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { parseMetadataObject } from '../utils/collectionSort.ts';

const NOBODY = 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAY5HFKQ';

export const WALLET_VIEWS = {
	holdings: 'Holdings',
	forsale: 'For sale',
	created: 'Created',
	activity: 'Activity'
} as const;

export type WalletView = keyof typeof WALLET_VIEWS;

/** Sections the page used to have. Their addresses open the section that replaced them. */
const OLD_VIEWS: Record<string, WalletView> = {
	analytics: 'holdings',
	collections: 'holdings',
	gallery: 'holdings',
	settings: 'holdings'
};

export function isWalletAddress(value: string | null | undefined): value is string {
	return /^[A-Z2-7]{58}$/.test(value ?? '');
}

/** Reads the part of the address after `/portfolio/`. The wallet is optional, and so is the view. */
export function readWalletPath(path: string): {
	wallet: string | null;
	view: WalletView | null;
} {
	const parts = path.split('/').filter(Boolean);
	const last = parts.at(-1) ?? '';
	const view = Object.hasOwn(OLD_VIEWS, last)
		? OLD_VIEWS[last]
		: Object.hasOwn(WALLET_VIEWS, last)
			? (last as WalletView)
			: null;
	const rest = view ? parts.slice(0, -1) : parts;
	return { wallet: rest.length ? rest.join('/') : null, view };
}

export function walletPath(wallet: string, view: WalletView = 'holdings'): string {
	return `/portfolio/${wallet}${view === 'holdings' ? '' : '/' + view}`;
}

/** A piece somebody holds, with what a transfer of it needs. */
export type HeldPiece = Piece & { approved: string; mintRound: number };

export function heldPiece(token: IToken): HeldPiece {
	return {
		...pieceFromToken(token, Number(token.contractId), token.tokenId, {
			name: token.collectionName
		}),
		approved: token.approved,
		mintRound: Number(token['mint-round']) || 0
	};
}

/** The token record the send dialog works with. */
export function tokenToSend(piece: HeldPiece, owner: string): Token {
	return {
		contractId: piece.contractId,
		tokenId: piece.tokenId,
		owner,
		approved: piece.approved,
		mintRound: piece.mintRound,
		metadataURI: piece.metadataURI,
		metadata: { name: piece.name, image: piece.image } as Token['metadata'],
		rank: null,
		isBurned: 'false'
	};
}

export const HOLDING_SORTS = {
	collection: 'By collection',
	newest: 'Newest first',
	oldest: 'Oldest first',
	name: 'Name'
} as const;

export type HoldingSort = keyof typeof HOLDING_SORTS;

export function filterHoldings<T extends Piece & { mintRound?: number }>(
	pieces: readonly T[],
	query: string,
	sort: HoldingSort
): T[] {
	const words = query.toLowerCase().split(/\s+/).filter(Boolean);
	const found = pieces.filter((piece) => {
		if (!words.length) return true;
		const text = [piece.name, piece.collection, ...(piece.traits ?? [])].join(' ').toLowerCase();
		return words.every((word) => text.includes(word));
	});
	const byName = (a: T, b: T) => a.name.localeCompare(b.name, 'en-US', { numeric: true });
	if (sort === 'newest') return found.sort((a, b) => (b.mintRound ?? 0) - (a.mintRound ?? 0));
	if (sort === 'oldest') return found.sort((a, b) => (a.mintRound ?? 0) - (b.mintRound ?? 0));
	return found.sort(byName);
}

export type HoldingGroup<T> = { contractId: number; name: string; pieces: T[] };

/** Largest group first. Names and locked balances follow the art, however many there are. */
export function groupHoldings<T extends Piece>(pieces: readonly T[]): HoldingGroup<T>[] {
	const groups = new Map<number, HoldingGroup<T>>();
	for (const piece of pieces) {
		const group = groups.get(piece.contractId);
		if (group) group.pieces.push(piece);
		else {
			groups.set(piece.contractId, {
				contractId: piece.contractId,
				name: piece.collection,
				pieces: [piece]
			});
		}
	}
	return [...groups.values()].sort(
		(a, b) =>
			Number(isArt(b.contractId)) - Number(isArt(a.contractId)) ||
			b.pieces.length - a.pieces.length ||
			a.name.localeCompare(b.name, 'en-US')
	);
}

export type LogKind = 'minted' | 'burned' | 'sold' | 'sent';

export type LogEntry = {
	kind: LogKind;
	contractId: number;
	tokenId: string;
	from: string;
	to: string;
	price?: number;
	currency?: number;
	/** Set only when the price is not in VOI. Null means the currency could not be read. */
	unit?: Unit | null;
	at: number;
	round: number;
	transactionId: string;
};

/** Transfers, newest first, with the price of those that were sales. */
export function logEntries(transfers: ITransfer[], sales: ISale[]): LogEntry[] {
	const key = (id: string, contractId: number | string, tokenId: string) =>
		`${id}_${contractId}_${tokenId}`;
	const sold = new Map(
		sales.map((sale) => [key(sale.transactionId, sale.collectionId, sale.tokenId), sale])
	);
	return transfers
		.map((transfer): LogEntry => {
			const sale = sold.get(key(transfer.transactionId, transfer.contractId, transfer.tokenId));
			return {
				kind:
					transfer.fromAddr === NOBODY
						? 'minted'
						: transfer.toAddr === NOBODY
							? 'burned'
							: sale
								? 'sold'
								: 'sent',
				contractId: Number(transfer.contractId),
				tokenId: String(transfer.tokenId),
				from: transfer.fromAddr,
				to: transfer.toAddr,
				...(sale ? { price: Number(sale.price), currency: Number(sale.currency) } : {}),
				at: Number(transfer.timestamp),
				round: Number(transfer.round),
				transactionId: transfer.transactionId
			};
		})
		.sort((a, b) => b.at - a.at || b.round - a.round);
}

export type LogGroup<T> = { first: T; entries: T[] };

/** One line for pieces of a collection that moved together, between the same wallets. */
export function groupLog<T extends LogEntry>(entries: readonly T[]): LogGroup<T>[] {
	const groups: LogGroup<T>[] = [];
	for (const entry of entries) {
		const last = groups.at(-1);
		const first = last?.first;
		if (
			last &&
			first &&
			first.kind === entry.kind &&
			first.contractId === entry.contractId &&
			first.from === entry.from &&
			first.to === entry.to &&
			first.price === entry.price &&
			first.currency === entry.currency &&
			first.at - entry.at < 3600
		) {
			last.entries.push(entry);
		} else {
			groups.push({ first: entry, entries: [entry] });
		}
	}
	return groups;
}

export type WalletAction = 'minted' | 'bought' | 'sold' | 'received' | 'sent' | 'burned';

/** What an entry was from one wallet's side. */
export function walletAction(entry: LogEntry, wallet: string): WalletAction {
	if (entry.kind === 'minted' || entry.kind === 'burned') return entry.kind;
	const incoming = entry.to === wallet;
	if (entry.kind === 'sold') return incoming ? 'bought' : 'sold';
	return incoming ? 'received' : 'sent';
}

export type TraitCount = Record<string, Record<string, number>>;
export type Trait = { name: string; value: string; count: number | null; share: number | null };

const isRecord = (value: unknown): value is Record<string, unknown> =>
	value !== null && typeof value === 'object' && !Array.isArray(value);

/**
 * The trait counts that come with some collections, with only what can be counted, because anyone
 * can write anything there. Null when a collection has none.
 */
export function traitCountOf(metadata: string | null | undefined): TraitCount | null {
	const published = parseMetadataObject(metadata).traitCount;
	if (!isRecord(published)) return null;
	const counts = Object.entries(published).flatMap(([name, values]) => {
		if (!isRecord(values)) return [];
		const known = Object.entries(values)
			.filter(([, amount]) => typeof amount === 'number' || typeof amount === 'string')
			.map(([value, amount]): [string, number] => [value, Number(amount)])
			.filter(([, amount]) => Number.isFinite(amount));
		return known.length ? [[name, Object.fromEntries(known)] as const] : [];
	});
	return counts.length ? Object.fromEntries(counts) : null;
}

/** The traits of one piece, with how many pieces of the collection share each. */
export function traitList(
	metadata: unknown,
	counts: TraitCount | null = null,
	supply = 0
): Trait[] {
	if (metadata === null || typeof metadata !== 'object') return [];
	const { properties, attributes } = metadata as { properties?: unknown; attributes?: unknown };
	const pairs: [string, unknown][] =
		properties !== null && typeof properties === 'object' && !Array.isArray(properties)
			? Object.entries(properties)
			: Array.isArray(attributes)
				? attributes
						.filter((entry) => entry !== null && typeof entry === 'object')
						.map((entry): [string, unknown] => [plain(entry.trait_type ?? ''), entry.value])
				: [];
	return pairs
		.filter(([, value]) => value !== null && value !== undefined && value !== '')
		.map(([name, raw]) => {
			const value = plain(raw);
			const count = Number(counts?.[name]?.[value]);
			const known = Number.isFinite(count) && count > 0 && count <= supply;
			return { name, value, count: known ? count : null, share: known ? count / supply : null };
		});
}

/** 0.107 is `11%`. Small shares keep one digit, so a single piece never reads as zero. */
export function formatShare(share: number): string {
	const percent = share * 100;
	if (percent >= 10 || Number.isInteger(percent)) return `${Math.round(percent)}%`;
	return percent < 0.1 ? 'under 0.1%' : `${percent.toFixed(1)}%`;
}

/** The share of a sale that goes to the creators, in percent. The first two bytes hold the points. */
export function royaltyPercent(royalties: unknown): number {
	if (typeof royalties !== 'string' || !royalties) return 0;
	try {
		const bytes = atob(royalties);
		if (bytes.length < 2) return 0;
		return ((bytes.charCodeAt(0) << 8) | bytes.charCodeAt(1)) / 100;
	} catch {
		return 0;
	}
}

type Titled = Pick<Token, 'contractId' | 'tokenId' | 'metadata' | 'metadataURI' | 'owner'>;

/** The name a piece goes by across the site. */
export function tokenTitle(
	token: Titled,
	collection?: { name?: string | null; metadata?: string | null } | null
): string {
	return token.metadata?.envoiName || tokenPiece(token, collection).name;
}

export function tokenPiece(
	token: Titled,
	collection?: { name?: string | null; metadata?: string | null } | null
): Piece {
	// A page's token has its metadata parsed already, which the reader accepts too.
	return pieceFromToken(
		token as unknown as IToken,
		Number(token.contractId),
		String(token.tokenId),
		collection
	);
}

/** Only web addresses may become links. Anything else a wallet has written is plain text. */
export function webUrl(value: unknown): string | null {
	const text = typeof value === 'string' ? value.trim() : '';
	if (!/^https?:\/\//i.test(text)) return null;
	try {
		return new URL(text).href;
	} catch {
		return null;
	}
}

/** A handle from what people write in a profile: a handle, a handle with @, or a full address. */
export function profileHandle(value: unknown): string {
	const text = (typeof value === 'string' ? value : '')
		.trim()
		.replace(/[?#].*$/, '')
		.replace(/\/+$/, '');
	const handle = text.replace(/^https?:\/\/[^/]+\//i, '').replace(/^@/, '');
	return /^[\w.-]+$/.test(handle) ? handle : '';
}
