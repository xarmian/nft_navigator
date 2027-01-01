import type { IPoll } from '$lib/data/types';

/** The order is what the server stores, so new ones can only go at the end. */
export const REACTIONS = ['👍', '👎', '😂', '😢', '🔥', '❤️'];
export const REACTION_NAMES = ['Thumbs up', 'Thumbs down', 'Laughing', 'Sad', 'Fire', 'Heart'];

export const EMOJI = [
	...['😀', '😂', '🤣', '😊', '😍', '😎', '🤔', '😅', '😢', '😭', '😡', '🤯', '🥳', '😴'],
	...['👍', '👎', '👏', '🙌', '🙏', '💪', '👀', '👋', '🤝', '❤️', '💔', '🔥', '✨', '🎉'],
	...['🚀', '🌊', '⛵', '🎨', '🖼️', '💎', '🏆', '🎁', '✅', '❌', '⚡', '🌙', '☀️', '🐸']
];

export const MAX_IMAGES = 3;

export const PICTURES_REFUSED = 'Pictures are public, so only a post for everybody can have them.';

/** What stops a post from having its pictures, or null. */
export function picturesError(isPrivate: boolean, images: number): string | null {
	return isPrivate && images > 0 ? PICTURES_REFUSED : null;
}

export type Feed = { kind: 'all' | 'mine' } | { kind: 'collection'; contractId: number } | null;

/** Which posts an address asks for. Null when it names no lounge. */
export function readFeed(path: string): Feed {
	const [id] = path.split('/');
	if (id === 'all') return { kind: 'all' };
	if (id === 'myfeed') return { kind: 'mine' };
	const contractId = /^[1-9]\d{0,15}$/.test(id) ? Number(id) : NaN;
	return Number.isSafeInteger(contractId) ? { kind: 'collection', contractId } : null;
}

export type PollView = {
	options: { index: number; label: string; votes: number; share: number; wins: boolean }[];
	total: number;
	ended: boolean;
};

/** Counts per option. Options with the most votes win once the poll is over, also when tied. */
export function pollView(poll: IPoll, now: number): PollView {
	const votes = (index: number) => Math.max(0, Number(poll.votes?.[index]) || 0);
	const indexes = Object.keys(poll.options ?? {}).map(Number);
	const total = indexes.reduce((sum, index) => sum + votes(index), 0);
	const most = Math.max(0, ...indexes.map(votes));
	const ended = !!poll.endTime && Date.parse(poll.endTime) <= now;
	return {
		total,
		ended,
		options: indexes.map((index) => ({
			index,
			label: String(poll.options[index]),
			votes: votes(index),
			share: total ? votes(index) / total : 0,
			wins: ended && most > 0 && votes(index) === most
		}))
	};
}

export type Draft = {
	text: string;
	images: number;
	/** Null when the post has no poll. The end is local time, as its field gives it. */
	poll: { options: string[]; end: string; anyone: boolean } | null;
	isPrivate: boolean;
};

/** What stops a post from being sent, or null. */
export function draftError(draft: Draft, now: number): string | null {
	if (!draft.text.trim() && !draft.images) {
		if (draft.poll) return 'Write the question of the poll.';
		return draft.isPrivate ? 'Write something.' : 'Write something or add a picture.';
	}
	const refused = picturesError(draft.isPrivate, draft.images);
	if (refused) return refused;
	if (!draft.poll) return null;
	if (draft.poll.options.filter((option) => option.trim()).length < 2) {
		return 'Give the poll at least two answers.';
	}
	const end = Date.parse(draft.poll.end);
	return end > now ? null : 'Let the poll end at a later time.';
}

/** The poll as the server stores it. Only holders see a private post, so only they can vote. */
export function draftPoll(draft: Draft): IPoll | null {
	if (!draft.poll) return null;
	const { options, end, anyone } = draft.poll;
	return {
		options: Object.fromEntries(
			options.map((option, index) => [index, option.trim()]).filter(([, option]) => option)
		),
		endTime: new Date(end).toISOString(),
		voteWeight: 'wallet',
		publicVoting: anyone && !draft.isPrivate
	};
}

/** The reason the server gave, from either shape it answers in. */
export async function refusal(response: Response): Promise<string> {
	const body = await response.json().catch(() => null);
	const reason = body?.error?.message ?? body?.message;
	return typeof reason === 'string' && reason
		? reason
		: 'That did not work. Try again in a moment.';
}
