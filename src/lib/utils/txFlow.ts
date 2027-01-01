export function hasArcpayResult(result: unknown): result is string {
	return typeof result === 'string' && result.trim().length > 0;
}

export function isArcpayBid(listing: { source: string | null; type: string | null } | null | undefined): boolean {
	return listing?.source === 'arcpay' && listing?.type === 'auction';
}

export type PollResult<T> = { done: boolean; stopped: boolean; value: T | undefined; reads: number };

export async function pollUntil<T>(opts: {
	read: () => Promise<T>;
	isDone: (value: T) => boolean;
	attempts: number;
	delayMs: number;
	sleep?: (ms: number) => Promise<void>;
	shouldStop?: () => boolean;
}): Promise<PollResult<T>> {
	const sleep = opts.sleep ?? ((ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms)));
	let value: T | undefined;
	let reads = 0;
	for (let i = 0; i < opts.attempts; i++) {
		if (opts.shouldStop?.()) return { done: false, stopped: true, value, reads };
		await sleep(opts.delayMs);
		if (opts.shouldStop?.()) return { done: false, stopped: true, value, reads };
		reads++;
		try {
			value = await opts.read();
		} catch {
			continue;
		}
		if (opts.isDone(value)) return { done: true, stopped: false, value, reads };
	}
	return { done: false, stopped: false, value, reads };
}

export function classifyChange(initial: string, observed: string | undefined): 'confirmed' | 'pending' {
	return observed !== undefined && observed !== initial ? 'confirmed' : 'pending';
}

export function classifyTarget(initial: string, observed: string | undefined, expected: string | undefined): 'confirmed' | 'unexpected' | 'pending' {
	if (expected === undefined || expected.trim().length === 0 || observed === undefined || observed === initial) return 'pending';
	return observed === expected ? 'confirmed' : 'unexpected';
}

export function summarizeTargets(initial: string[], observed: (string | undefined)[], expected: (string | undefined)[]): { confirmed: number; pending: number; unexpected: number; total: number } {
	let confirmed = 0, pending = 0, unexpected = 0;
	for (let i = 0; i < initial.length; i++) {
		const result = classifyTarget(initial[i], observed[i], expected[i]);
		if (result === 'confirmed') confirmed++;
		else if (result === 'unexpected') unexpected++;
		else pending++;
	}
	return { confirmed, pending, unexpected, total: initial.length };
}

export function classifyOwner(initial: string, observed: string | undefined, expected?: string): 'confirmed' | 'unexpected' | 'pending' {
	if (observed === undefined || observed === initial) return 'pending';
	if (expected !== undefined && observed !== expected) return 'unexpected';
	return 'confirmed';
}

export function classifyBuyerOwner(initial: string, observed: string | undefined, buyer: string | undefined): 'confirmed' | 'unexpected' | 'pending' {
	if (buyer === undefined || buyer.trim().length === 0) return 'pending';
	return classifyOwner(initial, observed, buyer);
}

export const walletBusyNotice = 'Another transaction is still waiting on your wallet. Wait for it to finish, then try again.';
export const stoppedWaitingNotice = 'Stopped waiting. A wallet request may still be in progress. Check your wallet and the explorer before trying again.';
export const listingMismatchNotice = 'This listing does not match the token shown. Reload the page and try again.';

export function nautilusPurchase<
	T extends { contractId: number | string; tokenId: number | string },
	L extends { collectionId: number | string; tokenId: number | string; source: string | null }
>(token: T, listing: L | null | undefined) {
	if (!listing || listing.source === 'arcpay') return null;
	if (!sameTokenKey(token, { contractId: listing.collectionId, tokenId: listing.tokenId })) return listingMismatchNotice;
	return { token, listing };
}

export function arcpayTokenNotice(
	current: { contractId: number; tokenId: string },
	captured: { contractId: number; tokenId: string; metadata?: { name?: string } },
	message: string,
	formatName: (name: string, tokenId: string) => string
): string {
	if (sameTokenKey(current, captured)) return message;
	const name = captured.metadata?.name?.trim();
	const label = name ? formatName(name, captured.tokenId) : `Token ${captured.tokenId}`;
	return `${label}: ${message}`;
}

type ArcpayBuyResult<T> =
	| { status: 'stopped' }
	| { status: 'not-submitted'; notice: string }
	| { status: 'bid-submitted'; notice: string }
	| { status: 'confirmed'; token: T }
	| { status: 'unexpected'; token: T; notice: string }
	| { status: 'pending'; token: T | undefined; notice: string };

export async function runArcpayBuy<T extends { owner: string }>(opts: {
	buy: () => Promise<string | undefined>;
	bid?: boolean;
	read: () => Promise<T | undefined>;
	initialOwner: string;
	buyer: string | undefined;
	onSubmitted: () => void;
	shouldStop: () => boolean;
	sleep?: (ms: number) => Promise<void>;
}): Promise<ArcpayBuyResult<T>> {
	const txId = await opts.buy();
	if (opts.shouldStop()) return { status: 'stopped' };
	if (!hasArcpayResult(txId)) return { status: 'not-submitted', notice: 'No transaction was submitted.' };
	if (opts.bid) {
		return {
			status: 'bid-submitted',
			notice: 'Your auction transaction was submitted. The token goes to the winning bidder when the auction closes.'
		};
	}

	opts.onSubmitted();
	const { stopped, value: token } = await pollUntil({
		attempts: 12,
		delayMs: 2000,
		sleep: opts.sleep,
		shouldStop: opts.shouldStop,
		read: opts.read,
		isDone: t => !!t && t.owner !== opts.initialOwner
	});
	if (stopped || opts.shouldStop()) return { status: 'stopped' };

	const status = classifyBuyerOwner(opts.initialOwner, token?.owner, opts.buyer);
	if (token && status === 'confirmed') return { status, token };
	if (token && status === 'unexpected') {
		// The Arcpay window has its own account picker, so the buyer may not be the connected wallet.
		const owner = `${token.owner.slice(0, 8)}...${token.owner.slice(-8)}`;
		return { status, token, notice: `The token now belongs to ${owner}, not to the wallet connected here. If you chose that account in the Arcpay window, the purchase is complete. If not, check the transaction in the explorer.` };
	}
	return { status: 'pending', token, notice: 'The purchase has not been confirmed yet. It may still complete.' };
}

export function countPending(initial: string[], observed: (string | undefined)[]): number {
	return initial.filter((value, i) => classifyChange(value, observed[i]) === 'pending').length;
}

export function createRunGate(): { tryStart(label?: string): number | null; end(ticket: number): void; subscribe(fn: (busy: boolean) => void): () => void; abandon(): void; wasAbandoned(label: string): boolean; isCurrent(ticket: number): boolean; readonly busy: boolean } {
	let latest = 0;
	let active = false;
	let activeLabel: string | undefined;
	const abandonedLabels = new Set<string>();
	const subscribers = new Set<(busy: boolean) => void>();
	const notify = () => subscribers.forEach(fn => fn(active));
	return {
		tryStart(label?: string) {
			if (active) return null;
			active = true;
			activeLabel = label;
			notify();
			return ++latest;
		},
		end(ticket: number) {
			if (ticket === latest && active) {
				active = false;
				activeLabel = undefined;
				notify();
			}
		},
		subscribe(fn: (busy: boolean) => void) {
			subscribers.add(fn);
			fn(active);
			return () => subscribers.delete(fn);
		},
		abandon() {
			if (!active) return;
			if (activeLabel !== undefined) abandonedLabels.add(activeLabel);
			active = false;
			activeLabel = undefined;
			latest++;
			notify();
		},
		wasAbandoned(label: string) { return abandonedLabels.has(label); },
		isCurrent(ticket: number) { return active && ticket === latest; },
		get busy() { return active; },
	};
}

export function planSendRange(sentCount: number, total: number, retry: boolean): { start: number; end: number } {
	if (!retry) return { start: 0, end: total };
	const end = Math.max(0, total);
	return { start: Math.min(end, Math.max(0, sentCount)), end };
}

export function planStop(s: { runActive: boolean; submitted: boolean; walletOpen: boolean; landed: number; sentCount: number; total: number }): { stop: boolean; view: 'keep' | 'confirm' | 'partial'; warn: boolean; skipped?: { start: number; end: number } } {
	if (!s.runActive) return { stop: true, view: 'keep', warn: false };
	if (s.submitted) return { stop: false, view: 'keep', warn: false };
	if (s.landed > 0 && s.sentCount < s.total) return { stop: true, view: 'partial', warn: s.walletOpen, skipped: { start: s.sentCount, end: s.total } };
	return { stop: true, view: 'confirm', warn: s.walletOpen };
}

export function stopSummary(s: { landed: number; total: number; promptOpen: boolean; doneWord: string }): string {
	if (s.landed === 0 && s.promptOpen) return 'A wallet request from this send may still be in progress. Check your wallet and the explorer before trying again.';
	if (s.landed === 0 && !s.promptOpen) return '';
	if (s.promptOpen) return `${s.landed} of ${s.total} tokens were submitted before this was stopped. The other ${s.total - s.landed} are not ${s.doneWord} yet. A wallet request from this send may still be in progress. Check your wallet and the explorer before trying again. The submitted transactions have not been checked yet.`;
	return `${s.landed} of ${s.total} tokens were submitted before this was stopped and ${s.total - s.landed} were not ${s.doneWord}. The submitted transactions have not been checked yet. Check them in your wallet or the explorer before trying again.`;
}

export function planClosePartial(s: { view: string; landed: number; sentCount: number; total: number; handled: boolean }): { start: number; end: number } | null {
	return s.view === 'error' && s.landed > 0 && s.sentCount < s.total && !s.handled ? { start: s.sentCount, end: s.total } : null;
}

export function errorChoices(s: { landed: number; sentCount: number; total: number }): { startOver: boolean; restStays: boolean } {
	return { startOver: s.landed === 0, restStays: planClosePartial({ ...s, view: 'error', handled: false }) !== null };
}

export function sameTokenKey(a: { contractId: number | string; tokenId: number | string }, b: { contractId: number | string; tokenId: number | string }): boolean {
	return String(a.contractId) === String(b.contractId) && String(a.tokenId) === String(b.tokenId);
}

export function toggleByKey<T extends { contractId: number | string; tokenId: number | string }>(list: T[], item: T): T[] {
	if (list.some(existing => sameTokenKey(existing, item))) return list.filter(existing => !sameTokenKey(existing, item));
	return [...list, item];
}

// A finished run reports the token it was for. Keep the page's current token unless it is that same token.
export function tokenAfterSend<T extends { contractId: number | string; tokenId: number | string }>(current: T, result: T): T {
	return sameTokenKey(current, result) ? result : current;
}

export function createRunSwitch(): { begin(): number; stop(): void; isLive(id: number): boolean } {
	let latest = 0;
	let stopped = true;
	return {
		begin() { stopped = false; return ++latest; },
		stop() { stopped = true; },
		isLive(id: number) { return !stopped && id === latest; },
	};
}

export function skipGroup(sentCount: number, total: number, groupSize: number): { skipped: { start: number; end: number }; next: number } {
	const start = Math.min(Math.max(sentCount, 0), total);
	const end = Math.min(start + groupSize, total);
	return { skipped: { start, end }, next: end };
}

export function splitSkipped(total: number, skipped: { start: number; end: number }[]): { sendIndices: number[]; skippedIndices: number[] } {
	const skippedIndices: number[] = [];
	const sendIndices: number[] = [];
	for (let i = 0; i < total; i++) {
		if (skipped.some(range => i >= Math.max(0, range.start) && i < Math.min(total, range.end))) skippedIndices.push(i);
		else sendIndices.push(i);
	}
	return { sendIndices, skippedIndices };
}

export function finalSendView(skippedCount: number, summary: { confirmed: number; pending: number; unexpected: number }): 'unexpected' | 'pending' | 'partial' | 'sent' {
	if (summary.unexpected > 0) return 'unexpected';
	if (summary.pending > 0) return 'pending';
	if (skippedCount > 0) return 'partial';
	return 'sent';
}

export function nextBuyView(live: boolean, classification: 'confirmed' | 'unexpected' | 'pending'): 'sent' | 'error' | 'pending' | 'none' {
	if (!live) return 'none';
	if (classification === 'confirmed') return 'sent';
	if (classification === 'unexpected') return 'error';
	return 'pending';
}

export async function runGroups(opts: { start: number; end: number; groupSize: number; sendGroup: (groupStart: number, groupEnd: number) => Promise<boolean>; isCurrent: () => boolean }): Promise<{ status: 'done' | 'failed' | 'stale'; failedAt?: number; groupsSent?: number }> {
	let groupsSent = 0;
	for (let groupStart = opts.start; groupStart < opts.end; groupStart += opts.groupSize) {
		if (!opts.isCurrent()) return { status: 'stale' };
		const sent = await opts.sendGroup(groupStart, Math.min(groupStart + opts.groupSize, opts.end));
		if (!opts.isCurrent()) return { status: 'stale' };
		if (!sent) return { status: 'failed', failedAt: groupStart, groupsSent };
		groupsSent++;
	}
	return { status: 'done', groupsSent };
}

// Used from event handlers and from component init after a click; never at module load, and the modals render only after a click, so SSR is unaffected.
export const sharedTxGate = createRunGate();

