import { redirect } from '@sveltejs/kit';
import { oldAnalyticsPath } from '$lib/market/activity';

/** The figures of this page are on the activity page now, and on that of each collection. */
export const load = ({ params }: { params: { collection?: string } }) => {
	redirect(308, oldAnalyticsPath(params.collection));
};
