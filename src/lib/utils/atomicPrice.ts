export function toAtomicPrice(price: number, decimals: number): string {
	if (!Number.isFinite(price) || price <= 0) {
		throw new Error('Enter a price greater than zero.');
	}
	if (!Number.isSafeInteger(decimals) || decimals < 0) {
		throw new Error('Currency details are unavailable. Please try again.');
	}

	// Move the decimal point in the number binding's shortest decimal representation.
	const [coefficient, exponent = '0'] = price.toString().split('e');
	const [whole, fraction = ''] = coefficient.split('.');
	const zeros = decimals + Number(exponent) - fraction.length;
	if (zeros < 0) {
		throw new Error(`Prices can have at most ${decimals} decimal places.`);
	}
	return (whole + fraction + '0'.repeat(zeros)).replace(/^0+(?=\d)/, '');
}
