import type { PageLoadEvent } from './$types';
import { VIEWS } from '$lib/market/collections';

/** Adds the view to the page title, which the layout cannot know. */
export const load = async ({ data, parent }: PageLoadEvent) => {
	const { pageMetaTags } = await parent();
	const title =
		data.view === 'pieces' || data.view === 'none'
			? pageMetaTags.title
			: `${VIEWS[data.view]} | ${pageMetaTags.title}`;
	return { ...data, pageMetaTags: { ...pageMetaTags, title } };
};
