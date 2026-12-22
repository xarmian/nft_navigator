import type { Collection } from '$lib/data/types';

type SortableCollection = Partial<
	Pick<Collection, 'highforgeData' | 'firstToken' | 'mintRound' | 'popularity'>
>;

/**
 * Parses a token's metadata string. Anything that is not a JSON object (missing, malformed,
 * an HTML error page, `null`, an array or a primitive) gives an empty object, so callers never throw.
 */
export function parseMetadataObject(raw: string | null | undefined): Record<string, unknown> {
	if (!raw) return {};
	try {
		const parsed: unknown = JSON.parse(raw);
		return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)
			? (parsed as Record<string, unknown>)
			: {};
	} catch {
		return {};
	}
}

/**
 * The metadata of a piece with an empty name, image or description where that is no text, because
 * pages write these out as they are. Everything else stays as published: a listing is refused when
 * the royalties cannot be read, so they must not change here.
 */
export function shownAsText<T>(metadata: T): T {
	if (metadata === null || typeof metadata !== 'object') return metadata;
	const odd = Object.entries(metadata).filter(
		([key, value]) =>
			['name', 'image', 'description'].includes(key) && value != null && typeof value !== 'string'
	);
	return odd.length
		? { ...metadata, ...Object.fromEntries(odd.map(([key]) => [key, ''])) }
		: metadata;
}

export function collectionTitle(c: Pick<Collection, 'highforgeData' | 'firstToken'>): string {
	// Same precedence as the card: a Highforge title, even an empty one, wins over the metadata name.
	const title = c.highforgeData?.title;
	if (title !== null && title !== undefined) return typeof title === 'string' ? title : '';

	const name = parseMetadataObject(c.firstToken?.metadata).name;
	return typeof name === 'string' ? name.replace(/[1#]/g, '') : '';
}

export function sortCollections<T extends SortableCollection>(
	list: readonly T[],
	by: string,
	direction: string,
	random: () => number = Math.random
): T[] {
	let sorted: T[];
	if (by === 'Name') {
		sorted = list
			.map((item) => ({ item, title: collectionTitle(item) }))
			.sort(({ title: a }, { title: b }) => {
				if (!a || !b) return Number(!a) - Number(!b);
				return a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true });
			})
			.map(({ item }) => item);
	} else {
		sorted = [...list];
		if (by === 'Randomize') {
			for (let i = sorted.length - 1; i > 0; i--) {
				const j = Math.floor(random() * (i + 1));
				[sorted[i], sorted[j]] = [sorted[j], sorted[i]];
			}
			return sorted;
		}
		if (by === 'Mint') {
			sorted.sort((a, b) => {
				const left = Number(a.mintRound ?? NaN);
				const right = Number(b.mintRound ?? NaN);
				if (!Number.isFinite(left)) return Number.isFinite(right) ? 1 : 0;
				if (!Number.isFinite(right)) return -1;
				return left - right;
			});
		} else if (by === 'Popularity') {
			sorted.sort((a, b) => (a.popularity ?? 0) - (b.popularity ?? 0));
		}
	}

	return direction === 'Descending' ? sorted.reverse() : sorted;
}
