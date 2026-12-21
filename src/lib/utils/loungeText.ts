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
