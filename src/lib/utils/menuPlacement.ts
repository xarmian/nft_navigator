// Calculate the horizontal shift that keeps a menu within the viewport margins.
export function clampMenuShift(
	left: number,
	width: number,
	viewportWidth: number,
	margin = 8
): number {
	if (![left, width, viewportWidth, margin].every(Number.isFinite)) return 0;
	if (left < margin || width > viewportWidth - 2 * margin) return margin - left;
	return Math.min(0, viewportWidth - margin - (left + width));
}
