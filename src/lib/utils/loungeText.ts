import { Lexer } from 'marked';
import type { IPoll } from '$lib/data/types';

/**
 * Where a link in a post may lead: a web page, a mail address or a page of this site. Anything
 * else is shown as plain words.
 */
export function safeLink(href: unknown): string | null {
	if (typeof href !== 'string') return null;
	const text = href.trim();
	if (/^\/(?![/\\])[^\s\\]*$/.test(text)) return text;
	if (!/^(https?:\/\/|mailto:)/i.test(text)) return null;
	try {
		return new URL(text).href;
	} catch {
		return null;
	}
}

/** Pictures come from web addresses only. */
export function safeImage(href: unknown): string | null {
	const link = safeLink(href);
	return link && /^https?:/.test(link) ? link : null;
}

/** Reading the marks of a longer post can take seconds. */
const MOST_CHARACTERS = 4000;
/** Every level is a component in a component, and too many of them end the page. */
const MOST_LEVELS = 40;

type Node = Record<string, unknown>;

/** The parts of a post, or null when it has to be shown as it was typed. */
export function readPost(source: string): Node[] | null {
	if (source.length > MOST_CHARACTERS) return null;
	let tokens: Node[];
	try {
		// Without mangle: it writes mail addresses as HTML entities, which are shown as text here.
		tokens = new Lexer({ gfm: true, mangle: false }).lex(source) as unknown as Node[];
	} catch {
		return null;
	}
	let level: unknown[] = tokens;
	for (let depth = 0; level.length; depth++) {
		if (depth > MOST_LEVELS) return null;
		level = level.flatMap((node) =>
			node && typeof node === 'object'
				? Object.values(node).filter((value) => value && typeof value === 'object')
				: []
		);
	}
	return tokens;
}

/** The poll of a post, or undefined when what was stored is not one. */
export function readPoll(poll: IPoll | null | undefined): IPoll | undefined {
	return poll && poll.options && typeof poll.options === 'object' ? poll : undefined;
}
