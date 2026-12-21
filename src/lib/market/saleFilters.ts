import type { Piece } from './piece';
// @ts-expect-error Node's direct TypeScript runner requires the .ts extension.
import { parseBudget } from './price.ts';

export const SALE_SORTS = {
	newest: 'Newest listing',
	oldest: 'Oldest listing',
	'price-low': 'Lowest price',
	'price-high': 'Highest price'
} as const;

export type SaleSort = keyof typeof SALE_SORTS;

export type SaleFilters = {
	/** Budget in VOI. */
	max: number | null;
	collection: number | null;
	query: string;
	sort: SaleSort;
};

export const NO_FILTERS: SaleFilters = { max: null, collection: null, query: '', sort: 'newest' };

export function readFilters(params: URLSearchParams): SaleFilters {
	const collection = params.get('collection') ?? '';
	const sort = params.get('sort') ?? '';
	return {
		max: parseBudget(params.get('max')),
		collection: /^\d{1,15}$/.test(collection) ? Number(collection) : null,
		query: params.get('q') ?? '',
		sort: Object.hasOwn(SALE_SORTS, sort) ? (sort as SaleSort) : 'newest'
	};
}

export function saleUrl(filters: SaleFilters): string {
	const params = new URLSearchParams();
	if (filters.max !== null) params.set('max', String(filters.max));
	if (filters.collection !== null) params.set('collection', String(filters.collection));
	if (filters.query.trim()) params.set('q', filters.query.trim());
	if (filters.sort !== 'newest') params.set('sort', filters.sort);
	const query = params.toString();
	return query ? `/forsale?${query}` : '/forsale';
}

export function isFiltered(filters: SaleFilters): boolean {
	return filters.max !== null || filters.collection !== null || filters.query.trim() !== '';
}

function matcher(query: string): (piece: Piece) => boolean {
	const words = query.toLowerCase().split(/\s+/).filter(Boolean);
	if (!words.length) return () => true;
	return (piece) => {
		const text = [piece.name, piece.collection, ...(piece.traits ?? [])].join('\n').toLowerCase();
		return words.every((word) => text.includes(word));
	};
}

function priced(piece: Piece): boolean {
	return piece.unit === undefined;
}

// Amounts in different currencies cannot be compared, so pieces not priced in VOI go last.
function byPrice(direction: 1 | -1) {
	return (a: Piece, b: Piece) =>
		Number(priced(b)) - Number(priced(a)) || direction * ((a.price ?? 0) - (b.price ?? 0));
}

const sorters: Record<SaleSort, (a: Piece, b: Piece) => number> = {
	newest: (a, b) => (b.listedAt ?? 0) - (a.listedAt ?? 0),
	oldest: (a, b) => (a.listedAt ?? 0) - (b.listedAt ?? 0),
	'price-low': byPrice(1),
	'price-high': byPrice(-1)
};

export function filterPieces(pieces: readonly Piece[], filters: SaleFilters): Piece[] {
	const matches = matcher(filters.query);
	const limit = filters.max === null ? null : Math.round(filters.max * 1e6);
	return pieces
		.filter(
			(piece) =>
				(limit === null || (priced(piece) && (piece.price ?? 0) <= limit)) &&
				(filters.collection === null || piece.contractId === filters.collection) &&
				matches(piece)
		)
		.sort(sorters[filters.sort]);
}

/** Collections with something for sale, by name, with how many pieces each has. */
export function saleCollections(
	pieces: readonly Piece[]
): { contractId: number; name: string; count: number }[] {
	const found = new Map<number, { contractId: number; name: string; count: number }>();
	for (const piece of pieces) {
		const entry = found.get(piece.contractId);
		if (entry) entry.count++;
		else {
			found.set(piece.contractId, {
				contractId: piece.contractId,
				name: piece.collection,
				count: 1
			});
		}
	}
	return [...found.values()].sort((a, b) =>
		a.name.localeCompare(b.name, 'en', { sensitivity: 'base', numeric: true })
	);
}
