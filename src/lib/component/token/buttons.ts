const BASE =
	'inline-flex min-h-[48px] items-center justify-center border px-5 text-center font-medium disabled:cursor-not-allowed disabled:border-rule disabled:bg-water disabled:text-ink-2';

/** The one thing a panel or a dialog is for. */
export const PRIMARY = `${BASE} border-magenta bg-magenta text-magenta-contrast enabled:hover:bg-ground enabled:hover:text-magenta`;

/** The way back, or another choice. */
export const SECONDARY = `${BASE} border-ink bg-ground text-ink enabled:hover:border-magenta enabled:hover:text-magenta`;

/** Undoes something, like taking a listing down. */
export const REMOVING = `${BASE} border-bad bg-ground text-bad enabled:hover:bg-bad enabled:hover:text-ground`;

/** The row of buttons at the foot of a dialog. It stays in view while the rest scrolls. */
export const FOOT =
	'sticky bottom-0 -mx-4 mt-auto flex gap-3 border-t border-rule bg-ground px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom,0px))] sm:-mx-6 sm:px-6 [&>*]:flex-1';
