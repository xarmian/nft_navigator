const dateFormat = new Intl.DateTimeFormat('en-US', {
	month: 'short',
	day: 'numeric',
	year: 'numeric',
	timeZone: 'UTC'
});

function ago(count: number, unit: string): string {
	return `${count} ${unit}${count === 1 ? '' : 's'} ago`;
}

/**
 * How long ago something happened, or its date after a month. Both times are given, so the server
 * and the browser write the same words. `seconds` is a block timestamp, `now` is in milliseconds.
 */
export function when(seconds: number, now: number): string {
	const minutes = Math.floor((now / 1000 - seconds) / 60);
	if (minutes < 1) return 'Just now';
	if (minutes < 60) return ago(minutes, 'minute');
	if (minutes < 60 * 24) return ago(Math.floor(minutes / 60), 'hour');
	const days = Math.floor(minutes / 60 / 24);
	return days <= 30 ? ago(days, 'day') : dateFormat.format(seconds * 1000);
}
