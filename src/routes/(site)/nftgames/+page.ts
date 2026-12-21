import { redirect } from '@sveltejs/kit';

/** The page of an event that has ended. */
export const load = () => {
	redirect(308, '/activity');
};
