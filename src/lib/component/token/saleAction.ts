export type SaleAction = 'list' | 'price' | 'cancel';

/** Arcpay cannot change a listing: its seller cancels it and lists the piece again. */
export function saleAction(open: { source?: string | null } | null): SaleAction {
	if (!open) return 'list';
	return open.source === 'arcpay' ? 'cancel' : 'price';
}
