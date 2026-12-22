import type { Token } from '$lib/data/types';
import { getImageUrl, getTokenImageUrl } from '$lib/utils/functions';

/** The addresses to try for a picture, best first: resized where the host can, then the original. */
export function artSources(art: { image: string; metadataURI?: string }, width: number): string[] {
	const token = { metadataURI: art.metadataURI ?? '', metadata: { image: art.image } } as Token;
	const sources = art.metadataURI
		? [getTokenImageUrl(token, width), getImageUrl(art.image)]
		: [getImageUrl(art.image, width), getImageUrl(art.image)];
	return [...new Set(sources.filter((url): url is string => !!url))];
}
