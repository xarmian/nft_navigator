import type { ServerLoadEvent } from '@sveltejs/kit';
import {
	loadCollections,
	loadForSale,
	loadNewPieces,
	loadSales,
	nameOwners,
	orNull,
	unitReader
} from '$lib/market/load';
import { collectionEntries } from '$lib/market/collections';
import { closestToSquare, pictureRatio } from '$lib/market/picture';
import {
	collectionName,
	isArt,
	isHidden,
	saleRow,
	topCollections,
	type Piece
} from '$lib/market/piece';
import { BUDGET_STOPS, countWithin } from '$lib/market/price';
import { daySeed, groupSales, mixPieces } from '$lib/market/selection';

/** Cards do not show traits, and leaving them out keeps the page small. */
const card = (piece: Piece): Piece => ({ ...piece, traits: undefined });

export const load = async ({ fetch }: ServerLoadEvent) => {
	const now = Date.now();
	// Everything at once. A part that fails is null, and the page says so in that part alone.
	const [listed, collections, sales, fresh] = await Promise.all([
		orNull(loadForSale(fetch)),
		orNull(loadCollections(fetch)),
		orNull(loadSales(fetch, 80)),
		orNull(
			loadNewPieces(fetch, { count: 6, perCollection: 1 }).then(async (pieces) => {
				await nameOwners(pieces);
				return pieces;
			})
		)
	]);

	const known = new Map(collections?.map((c) => [Number(c.contractId), c]));
	const inCollection = (piece: Piece): Piece => ({
		...card(piece),
		collection: collectionName(known.get(piece.contractId), piece.collection, piece.contractId)
	});
	const unitOf = await unitReader(sales?.map((sale) => Number(sale.currency)) ?? []);
	const wall = mixPieces(
		listed?.filter((piece) => isArt(piece.contractId) && piece.image) ?? [],
		{ count: 9, perCollection: 1, seed: daySeed(now) }
	).map(card);
	// The large slot is square, so it goes to the piece that fills it best.
	const ratios = await Promise.all(wall.map((piece) => pictureRatio(fetch, piece.image)));
	const lead = closestToSquare(ratios);
	const prices = listed?.filter((p) => p.unit === undefined).map((p) => p.price ?? 0) ?? [];

	return {
		pageMetaTags: {
			title: 'Art for sale on Voi',
			description: 'Look at, buy and manage NFTs on the Voi network.'
		},
		now,
		collectionCount: collections && collectionEntries(collections, null).length,
		market: listed && {
			wall: wall.length ? [wall[lead], ...wall.filter((_, index) => index !== lead)] : [],
			leadRatio: ratios[lead] ?? null,
			total: listed.length,
			collections: new Set(listed.map((piece) => piece.contractId)).size,
			budget: [...countWithin(prices, BUDGET_STOPS), listed.length]
		},
		sales:
			sales &&
			groupSales(
				sales
					.filter((sale) => !isHidden(Number(sale.collectionId)))
					.map((sale) => {
						const row = saleRow(sale, known.get(Number(sale.collectionId)));
						const unit = unitOf(Number(sale.currency));
						return { ...row, piece: card(row.piece), ...(unit === undefined ? {} : { unit }) };
					}),
				8
			),
		fresh: fresh?.map(inCollection) ?? null,
		top: collections && topCollections(collections, listed, 10)
	};
};
