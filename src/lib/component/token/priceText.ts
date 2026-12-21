import { formatPrice } from '$lib/market/price';

/** An exact price in its own currency. Prices from outside can carry a rounding error. */
export function priceText(
	atomic: number,
	currency: { unitName: string; decimals: number }
): string {
	return formatPrice(Math.round(atomic), {
		symbol: currency.unitName,
		decimals: currency.decimals
	});
}
