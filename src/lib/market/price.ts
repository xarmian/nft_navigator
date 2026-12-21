export type Unit = { symbol: string; decimals: number };

export const VOI: Unit = { symbol: 'VOI', decimals: 6 };

/** An exact amount with thousands separators and no trailing zeros: 1234500000 is `1,234.5`. */
export function formatAmount(atomic: number | string | bigint, decimals = VOI.decimals): string {
	let digits: string;
	try {
		digits = BigInt(atomic).toString();
	} catch {
		return '';
	}
	const negative = digits.startsWith('-');
	if (negative) digits = digits.slice(1);
	digits = digits.padStart(decimals + 1, '0');
	const whole = digits.slice(0, digits.length - decimals).replace(/\B(?=(\d{3})+$)/g, ',');
	const fraction = digits.slice(digits.length - decimals).replace(/0+$/, '');
	return (negative ? '-' : '') + whole + (fraction ? '.' + fraction : '');
}

export function formatPrice(atomic: number | string | bigint, unit: Unit = VOI): string {
	return `${formatAmount(atomic, unit.decimals)} ${unit.symbol}`;
}

/**
 * A price for a card, a row or a figure, where an exact one can be too long: whole from a thousand
 * up, at most two decimals from one up, and three digits after the zeros below one. `full` is the
 * exact price when rounding changed it.
 */
export function shortPrice(
	atomic: number | string | bigint,
	unit: Unit = VOI
): { text: string; full: string | undefined } {
	const exact = formatPrice(atomic, unit);
	let value: bigint;
	try {
		value = BigInt(atomic);
	} catch {
		return { text: exact, full: undefined };
	}
	const one = 10n ** BigInt(unit.decimals);
	const dropped =
		value >= 1000n * one
			? unit.decimals
			: value >= one
				? unit.decimals - 2
				: value.toString().length - 3;
	const step = 10n ** BigInt(Math.max(0, dropped));
	const text = formatPrice(((value + step / 2n) / step) * step, unit);
	return { text, full: text === exact ? undefined : exact };
}

/** Reads a typed budget in whole VOI, with or without separators. Anything unusable is null. */
export function parseBudget(value: string | null | undefined): number | null {
	const text = (value ?? '').replace(/[,\s]/g, '');
	if (!/^\d+(\.\d{1,6})?$/.test(text)) return null;
	const amount = Number(text);
	return amount > 0 && amount <= 10_000_000_000 ? amount : null;
}

/** Budgets people can pick without typing, in VOI. */
export const BUDGET_STOPS = [250, 500, 1000, 10000] as const;

/**
 * How far along the budget scale an amount falls, from 0 to 1. Every step between stops has the
 * same width, and the last step stands for everything above the highest stop.
 */
export function budgetPosition(
	max: number | null,
	stops: readonly number[] = BUDGET_STOPS
): number {
	const steps = stops.length + 1;
	if (max === null) return 1;
	let low = 0;
	for (let i = 0; i < stops.length; i++) {
		if (max <= stops[i]) return (i + (max - low) / (stops[i] - low)) / steps;
		low = stops[i];
	}
	return (stops.length + 0.5) / steps;
}

/** How many VOI prices fit each stop. */
export function countWithin(prices: number[], stops: readonly number[] = BUDGET_STOPS): number[] {
	return stops.map((stop) => prices.filter((price) => price <= stop * 1e6).length);
}
