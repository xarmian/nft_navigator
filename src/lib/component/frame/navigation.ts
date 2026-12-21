export type Place = { label: string; href: string; icon?: string };

const EXPLORE: Place = { label: 'Explore', href: '/', icon: 'explore' };
const COLLECTIONS: Place = { label: 'Collections', href: '/collection', icon: 'collections' };
const FOR_SALE: Place = { label: 'For sale', href: '/forsale', icon: 'sale' };
const ACTIVITY: Place = { label: 'Activity', href: '/analytics' };
const LOUNGE: Place = { label: 'Lounge', href: '/lounge', icon: 'lounge' };
export const YOU: Place = { label: 'You', href: '/portfolio', icon: 'you' };

export const HEADER_PLACES = [EXPLORE, COLLECTIONS, FOR_SALE, ACTIVITY, LOUNGE];
export const PHONE_PLACES = [EXPLORE, COLLECTIONS, FOR_SALE, LOUNGE, YOU];

export const FOOTER_PLACES: Place[] = [
	{ label: 'About ARC-72', href: '/blog/arc72' },
	ACTIVITY,
	{ label: 'Random sales tool', href: '/tools/randomSales' },
	{ label: 'Randomizer tool', href: '/tools/randomizer' },
	{ label: 'Wheel tool', href: '/tools/wheel' }
];

/** True when the page belongs to this place, including the pages below it. */
export function isCurrent(place: Place, pathname: string): boolean {
	if (place.href === '/') return pathname === '/';
	return pathname === place.href || pathname.startsWith(place.href + '/');
}
