import type { ICollection, ISale, ITransfer } from '$lib/utils/mimir';
import type { CollectionRow, Piece } from './piece';
import type { Unit } from './price';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { holderCount, isArt, isNameToken, pieceKey, plain, topCollections } from './piece.ts';
export { holderCount };
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { parseMetadataObject } from '../utils/collectionSort.ts';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { tabFromSubpage } from '../utils/collectionTabs.ts';

// ---- The index of collections ----

export const SIZES = {
	sets: '10 pieces or more',
	small: '2 to 9 pieces',
	single: 'Single works',
	other: 'Names and badges'
} as const;

export type SizeGroup = keyof typeof SIZES;

export const INDEX_SORTS = {
	holders: 'Most holders',
	pieces: 'Most pieces',
	forsale: 'Most for sale',
	price: 'Lowest price',
	newest: 'Newest',
	name: 'Name'
} as const;

export type IndexSort = keyof typeof INDEX_SORTS;

export type CollectionEntry = CollectionRow & { round: number; group: SizeGroup };

export type IndexState = {
	size: SizeGroup | null;
	sort: IndexSort;
	query: string;
	forSale: boolean;
};

type State = { key: string; value: unknown }[] | null | undefined;

function stateNumber(state: State, key: string): number {
	const value = Number(state?.find((entry) => entry.key === key)?.value);
	return Number.isFinite(value) ? value : 0;
}

/** Collections that stand for names, badges or locked balances have no art to show. */
function isRegistry(collection: ICollection): boolean {
	const contractId = Number(collection.contractId);
	const { name, image } = parseMetadataObject(collection.firstToken?.metadata);
	return (
		!isArt(contractId) ||
		(!name && !image && !collection.name && !collection.imageUrl) ||
		isNameToken({ contractId, name: typeof name === 'string' ? name : '' }) ||
		stateNumber(collection.globalState, 'achievement_token') === 1
	);
}

function groupOf(pieces: number): SizeGroup {
	return pieces >= 10 ? 'sets' : pieces > 1 ? 'small' : 'single';
}

/** Every collection that still has a piece, with the group it is listed under. */
export function collectionEntries(
	collections: ICollection[],
	listed: Piece[] | null
): CollectionEntry[] {
	const known = new Map(collections.map((c) => [Number(c.contractId), c]));
	return topCollections(collections, listed, collections.length)
		.filter((row) => row.pieces > 0)
		.map((row) => {
			const collection = known.get(row.contractId)!;
			return {
				...row,
				holders: holderCount(collection),
				round: Number(collection.mintRound) || 0,
				group: isRegistry(collection) ? 'other' : groupOf(row.pieces)
			};
		});
}

export function readIndex(params: URLSearchParams): IndexState {
	const size = params.get('size') ?? '';
	const sort = params.get('sort') ?? '';
	return {
		size: Object.hasOwn(SIZES, size) ? (size as SizeGroup) : null,
		sort: Object.hasOwn(INDEX_SORTS, sort) ? (sort as IndexSort) : 'holders',
		query: params.get('q') ?? '',
		forSale: params.get('forsale') === '1'
	};
}

export function indexUrl(state: IndexState): string {
	const params = new URLSearchParams();
	if (state.size) params.set('size', state.size);
	if (state.query.trim()) params.set('q', state.query.trim());
	if (state.forSale) params.set('forsale', '1');
	if (state.sort !== 'holders') params.set('sort', state.sort);
	const query = params.toString();
	return query ? `/collection?${query}` : '/collection';
}

const byName = (a: CollectionEntry, b: CollectionEntry) =>
	a.name.localeCompare(b.name, 'en', { sensitivity: 'base', numeric: true });

const indexSorters: Record<IndexSort, (a: CollectionEntry, b: CollectionEntry) => number> = {
	holders: (a, b) => b.holders - a.holders,
	pieces: (a, b) => b.pieces - a.pieces,
	forsale: (a, b) => (b.forSale ?? 0) - (a.forSale ?? 0),
	// Collections with nothing priced in VOI have no lowest price, so they go last.
	price: (a, b) =>
		Number(a.from === null) - Number(b.from === null) || (a.from ?? 0) - (b.from ?? 0),
	newest: (a, b) => b.round - a.round,
	name: byName
};

/** The matches in order, whatever size is chosen: the size counts need all of them. */
export function findCollections(entries: CollectionEntry[], state: IndexState): CollectionEntry[] {
	const words = state.query.toLowerCase().split(/\s+/).filter(Boolean);
	return entries
		.filter(
			(entry) =>
				(!state.forSale || !!entry.forSale) &&
				words.every((word) => entry.name.toLowerCase().includes(word))
		)
		.sort((a, b) => indexSorters[state.sort](a, b) || byName(a, b));
}

// ---- The views of one collection ----

export const VIEWS = {
	pieces: 'Pieces',
	forsale: 'For sale',
	holders: 'Holders',
	activity: 'Activity'
} as const;

export type View = keyof typeof VIEWS;

export function viewPath(contractId: number | string, view: View): string {
	return `/collection/${contractId}${view === 'pieces' ? '' : '/' + view}`;
}

/** Which view an address opens. Addresses of the tabs this page used to have lead to theirs. */
export function openSubpage(
	contractId: number | string,
	subpage: string | undefined
): { view: View } | { redirect: string } {
	if (!subpage) return { view: 'pieces' };
	if (subpage !== 'pieces' && Object.hasOwn(VIEWS, subpage)) return { view: subpage as View };
	const base = viewPath(contractId, 'pieces');
	switch (tabFromSubpage(subpage)) {
		case 'mine':
			return { redirect: `${base}?show=mine` };
		case 'burned':
			return { redirect: `${base}?show=burned` };
		case 'ranking':
			return { redirect: `${base}?order=rarity` };
		case 'collectors':
			return { redirect: viewPath(contractId, 'holders') };
		case 'transactions':
		case 'analytics':
			return { redirect: viewPath(contractId, 'activity') };
		case 'feed':
			return { redirect: `/lounge/${contractId}` };
		default:
			return { redirect: base };
	}
}

export type PieceShow = 'all' | 'mine' | 'burned';

export type PieceQuery = {
	text: string;
	traits: Record<string, string>;
	show: PieceShow;
	rarity: boolean;
	page: number;
};

export const PAGE_SIZE = 48;
const TRAIT = 'trait.';

function readPage(params: URLSearchParams): number {
	const page = params.get('page') ?? '';
	return /^[1-9]\d{0,5}$/.test(page) ? Number(page) : 1;
}

export function readPieceQuery(params: URLSearchParams): PieceQuery {
	const show = params.get('show');
	return {
		text: (params.get('q') ?? '').trim(),
		traits: Object.fromEntries(
			[...params]
				.filter(([key, value]) => key.startsWith(TRAIT) && key !== TRAIT && value)
				.map(([key, value]) => [key.slice(TRAIT.length), value])
		),
		show: show === 'mine' || show === 'burned' ? show : 'all',
		rarity: params.get('order') === 'rarity',
		page: readPage(params)
	};
}

export function piecesUrl(contractId: number, query: PieceQuery): string {
	const params = new URLSearchParams();
	if (query.text.trim()) params.set('q', query.text.trim());
	for (const [name, value] of Object.entries(query.traits)) {
		if (value) params.set(TRAIT + name, value);
	}
	if (query.show !== 'all') params.set('show', query.show);
	if (query.rarity) params.set('order', 'rarity');
	if (query.page > 1) params.set('page', String(query.page));
	const search = params.toString();
	return viewPath(contractId, 'pieces') + (search ? `?${search}` : '');
}

export function isPieceFiltered(query: PieceQuery): boolean {
	return query.text !== '' || query.show !== 'all' || Object.values(query.traits).some(Boolean);
}

/** The page numbers to offer: the ends, the current page and its neighbors. Null is a gap. */
export function pageNumbers(page: number, pages: number): (number | null)[] {
	const wanted = [1, page - 1, page, page + 1, pages].filter((n) => n >= 1 && n <= pages);
	const numbers = [...new Set(wanted)].sort((a, b) => a - b);
	return numbers.flatMap((n, i) => (i && n - numbers[i - 1] > 1 ? [null, n] : [n]));
}

export type TraitCounts = Record<string, Record<string, number>>;

/** Trait counts for a collection that does not publish its own. */
export function countTraits(tokens: { metadata?: unknown }[]): TraitCounts {
	// Trait names come from token data, so a plain object could be made to misbehave.
	const counts = new Map<string, Map<string, number>>();
	for (const token of tokens) {
		const metadata =
			typeof token.metadata === 'string' ? parseMetadataObject(token.metadata) : token.metadata;
		const properties = (metadata as { properties?: unknown } | null)?.properties;
		if (properties === null || typeof properties !== 'object' || Array.isArray(properties))
			continue;
		for (const [name, value] of Object.entries(properties)) {
			const values = counts.get(name) ?? new Map<string, number>();
			const text = plain(value);
			counts.set(name, values.set(text, (values.get(text) ?? 0) + 1));
		}
	}
	return Object.fromEntries(
		[...counts].map(([name, values]) => [name, Object.fromEntries(values)])
	);
}

export type Minting = { done: number; max: number; price: number; ends: number | null };

/** How far a mint that is open now has come, or null when there is none. */
export function mintingNow(state: State, now: number): Minting | null {
	const seconds = now / 1000;
	const done = stateNumber(state, 'totalMinted');
	const max = stateNumber(state, 'maxSupply');
	const starts = stateNumber(state, 'launchStart');
	const ends = stateNumber(state, 'launchEnd');
	if (!max || done >= max || stateNumber(state, 'launchPaused')) return null;
	if (seconds < starts || (ends && seconds > ends)) return null;
	return { done, max, price: stateNumber(state, 'price'), ends: ends || null };
}

export type OutsideLink = { label: string; href: string };

/** People enter the same page twice, and a list on a page may show each address once. */
export function uniqueLinks<T extends { href: string }>(links: T[]): T[] {
	return links.filter((link, index) => links.findIndex(({ href }) => href === link.href) === index);
}

/** A value of a profile, which can be anything, when it is text. */
const written = (value: unknown) => (typeof value === 'string' ? value : '');

/** Links a creator added to their enVoi name. The values are free text, so they are checked. */
export function creatorLinks(metadata: Record<string, string | undefined> | undefined) {
	const links: OutsideLink[] = [];
	const site = written(metadata?.url).trim();
	try {
		const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(site) ? site : `https://${site}`);
		if (/^https?:$/.test(url.protocol) && url.hostname.includes('.')) {
			links.push({ label: url.hostname.replace(/^www\./, ''), href: url.href });
		}
	} catch {
		// Not an address.
	}
	const handle = (value: string | undefined, host: RegExp) => {
		const name = written(value).trim().replace(host, '').replace(/^@/, '').replace(/\/$/, '');
		return /^[\w-]{1,40}$/.test(name) ? name : null;
	};
	const x = handle(metadata?.['com.twitter'], /^(https?:\/\/)?(www\.)?(twitter|x)\.com\//i);
	if (x) links.push({ label: `@${x} on X`, href: `https://x.com/${x}` });
	const github = handle(metadata?.['com.github'], /^(https?:\/\/)?(www\.)?github\.com\//i);
	if (github) links.push({ label: `${github} on GitHub`, href: `https://github.com/${github}` });
	return uniqueLinks(links);
}

/**
 * Links an artist put in the data of their collection. Anyone can write anything there, so only
 * whole https addresses count, and each is named after the host it really opens.
 */
export function artistLinks(metadata: Record<string, unknown>): OutsideLink[] {
	const links = new Map<string, OutsideLink>();
	for (const field of ['website', 'twitter', 'discord']) {
		const value = metadata[field];
		if (typeof value !== 'string' || !/^\s*https:\/\/[^\s\\]+\s*$/i.test(value)) continue;
		try {
			const { href, host, hostname, username, password } = new URL(value);
			// A name before an @ can pass for the host, and a public site has a name and no port.
			const plain = host === hostname && !username && !password;
			if (!plain || !/\.[a-z][a-z\d-]*$/.test(hostname)) continue;
			links.set(href, { label: hostname.replace(/^www\./, ''), href });
		} catch {
			// Not an address.
		}
	}
	return [...links.values()];
}

/** Whether a piece that was looked up by its number belongs in the view it was searched from. */
export function belongsInView(
	token: { isBurned: unknown; owner: string },
	show: string,
	owner?: string
): boolean {
	if ((show === 'burned') !== (String(token.isBurned) === 'true')) return false;
	return show !== 'mine' || token.owner === owner;
}

// ---- Holders ----

export type Holder = { address: string; name?: string; pieces: number; rank: number };

/** Most pieces first. Holders with the same number of pieces share a rank. */
export function rankHolders(
	collectors: { owner: string; tokenCount: number }[],
	names: Record<string, string>
): Holder[] {
	const holders: Holder[] = [];
	const sorted = collectors
		.map(({ owner, tokenCount }) => ({ owner, count: Number(tokenCount) }))
		.sort((a, b) => b.count - a.count);
	sorted.forEach(({ owner, count }, index) => {
		const above = holders[index - 1];
		holders.push({
			address: owner,
			...(names[owner] ? { name: names[owner] } : {}),
			pieces: count,
			rank: above?.pieces === count ? above.rank : index + 1
		});
	});
	return holders;
}

export function share(part: number, whole: number): string {
	if (!whole) return '';
	const percent = (part / whole) * 100;
	return percent > 0 && percent < 0.1 ? 'under 0.1%' : `${Number(percent.toFixed(1))}%`;
}

/** A name that starts like a formula would run as one in a spreadsheet. */
export function csvCell(value: string | number): string {
	const text = String(value).replace(/^(?=[=+\-@\t\r])/, "'");
	return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function holdersCsv(holders: Holder[]): string {
	return [
		['Address', 'NFD', 'TokenCount'],
		...holders.map((holder) => [holder.address, holder.name ?? '', holder.pieces])
	]
		.map((row) => row.map(csvCell).join(','))
		.join('\n');
}

// ---- Activity ----

export type CollectionSale = {
	id: string;
	contractId: number;
	tokenId: string;
	from: string;
	to: string;
	at: number;
	price: number;
	/** Set only when the price is not in VOI. Null means the currency could not be read. */
	unit?: Unit | null;
};

export type LogEntry = Omit<CollectionSale, 'price'> & {
	kind: 'sale' | 'mint' | 'burn' | 'transfer';
	price?: number;
};

export function collectionSale(sale: ISale, unit: Unit | null | undefined): CollectionSale {
	return {
		id: sale.transactionId,
		contractId: Number(sale.collectionId),
		tokenId: String(sale.tokenId),
		from: sale.seller,
		to: sale.buyer,
		at: Number(sale.timestamp),
		price: Number(sale.price),
		...(unit === undefined ? {} : { unit })
	};
}

/** Transfers as a log. One made by a purchase is shown as the sale it belongs to. */
export function logEntries(
	transfers: ITransfer[],
	sales: CollectionSale[],
	zeroAddress: string
): LogEntry[] {
	const sold = new Map(sales.map((sale) => [`${sale.id}_${pieceKey(sale)}`, sale]));
	return transfers.map((transfer) => {
		const contractId = Number(transfer.contractId);
		const tokenId = String(transfer.tokenId);
		const sale = sold.get(`${transfer.transactionId}_${pieceKey({ contractId, tokenId })}`);
		if (sale) return { ...sale, kind: 'sale' };
		const { fromAddr: from, toAddr: to } = transfer;
		return {
			id: transfer.transactionId,
			contractId,
			tokenId,
			from,
			to,
			at: Number(transfer.timestamp),
			kind: from === zeroAddress ? 'mint' : to === zeroAddress ? 'burn' : 'transfer'
		};
	});
}

export type LogGroup = LogEntry & { others: LogEntry[] };

/** Somebody who mints or buys ten pieces in one go gets one line that holds all ten. */
export function groupLog(entries: LogEntry[]): LogGroup[] {
	const groups: LogGroup[] = [];
	for (const entry of entries) {
		const last = groups.at(-1);
		if (
			last?.kind === entry.kind &&
			last.contractId === entry.contractId &&
			last.from === entry.from &&
			last.to === entry.to &&
			last.price === entry.price &&
			last.unit?.symbol === entry.unit?.symbol &&
			last.at - entry.at < 3600
		) {
			last.others.push(entry);
		} else groups.push({ ...entry, others: [] });
	}
	return groups;
}

/** `volume` is in millionths of a VOI, and leaves out sales in another currency. */
export type Month = { month: string; sales: number; volume: number };

const monthOf = (seconds: number) => new Date(seconds * 1000).toISOString().slice(0, 7);

/** Every month from the first sale to now, including the ones without a sale. */
export function salesByMonth(sales: CollectionSale[], now: number): Month[] {
	if (!sales.length) return [];
	const months = new Map<string, Month>();
	const last = monthOf(Math.max(now / 1000, ...sales.map((sale) => sale.at)));
	let [year, month] = monthOf(Math.min(...sales.map((sale) => sale.at)))
		.split('-')
		.map(Number);
	for (let key = ''; key !== last; month === 12 ? (year++, (month = 1)) : month++) {
		key = `${year}-${String(month).padStart(2, '0')}`;
		months.set(key, { month: key, sales: 0, volume: 0 });
	}
	for (const sale of sales) {
		const entry = months.get(monthOf(sale.at))!;
		entry.sales++;
		if (sale.unit === undefined) entry.volume += sale.price;
	}
	return [...months.values()];
}

export type SalesFigures = {
	sales: number;
	volume: number;
	middle: number | null;
	highest: number | null;
	last: number;
};

export function salesFigures(sales: CollectionSale[]): SalesFigures | null {
	if (!sales.length) return null;
	const prices = sales
		.filter((sale) => sale.unit === undefined)
		.map((sale) => sale.price)
		.sort((a, b) => a - b);
	const half = prices.length / 2;
	const middle =
		half % 1 ? prices[Math.floor(half)] : Math.round((prices[half - 1] + prices[half]) / 2);
	return {
		sales: sales.length,
		volume: prices.reduce((sum, price) => sum + price, 0),
		middle: prices.length ? middle : null,
		highest: prices.at(-1) ?? null,
		last: Math.max(...sales.map((sale) => sale.at))
	};
}

export function readActivity(params: URLSearchParams): { salesOnly: boolean; page: number } {
	return { salesOnly: params.get('show') === 'sales', page: readPage(params) };
}

/** Without a collection, the address of the log of all of them. */
export function activityUrl(contractId: number | null, salesOnly: boolean, page = 1): string {
	const params = new URLSearchParams();
	if (salesOnly) params.set('show', 'sales');
	if (page > 1) params.set('page', String(page));
	const search = params.toString();
	const path = contractId === null ? '/activity' : viewPath(contractId, 'activity');
	return path + (search ? `?${search}` : '');
}
