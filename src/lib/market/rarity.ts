import type { Token } from '$lib/data/types';
import type { IToken } from '$lib/utils/mimir';
import type { TraitCounts } from './collections';
import RarityWorker from './rarity.worker?worker';
import type { RankRequest } from './rarity.worker';

/** The pieces with their rank, rarest first, worked out while the page stays usable. */
export function rankTokens(tokens: IToken[], traits: TraitCounts): Promise<Token[]> {
	const worker = new RarityWorker();
	return new Promise<Token[]>((resolve, reject) => {
		worker.onmessage = ({ data }: MessageEvent<Token[]>) => resolve(data);
		worker.onerror = (event) => reject(new Error(event.message || 'The ranking stopped.'));
		worker.onmessageerror = () => reject(new Error('The ranking could not be read.'));
		worker.postMessage({ tokens, traits } satisfies RankRequest);
	}).finally(() => worker.terminate());
}
