/**
 * Pairs each item with a key for a keyed `{#each}` block.
 *
 * Svelte throws in production when a keyed each block repeats a key, and list
 * data from APIs can repeat an id (one address owning two names, one
 * transaction carrying two transfers). An item keeps its own id as its key, so
 * keys stay with items when the list is sorted or filtered; only a later
 * occurrence of an id already used gets a numbered suffix.
 *
 * Use with destructuring so the block body is unchanged:
 * `{#each withEachKeys(list, (x) => x.id) as { item, key } (key)}`
 */
export function withEachKeys<T>(
	list: readonly T[] | null | undefined,
	getId: (item: T) => unknown
): { item: T; key: string }[] {
	const used = new Set<string>();
	const repeats = new Map<string, number>();
	const rows: { item: T; key: string }[] = [];
	for (const item of list ?? []) {
		const base = String(getId(item));
		let key = base;
		if (used.has(key)) {
			let n = repeats.get(base) ?? 0;
			do {
				n += 1;
				key = `${base}#${n}`;
			} while (used.has(key));
			repeats.set(base, n);
		}
		used.add(key);
		rows.push({ item, key });
	}
	return rows;
}
