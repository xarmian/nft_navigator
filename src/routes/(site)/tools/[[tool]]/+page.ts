import { redirect } from '@sveltejs/kit';
import { TOOLS, type Tool } from '$lib/market/draw';

export const load = ({ params }: { params: { tool?: string } }) => {
	const tool = params.tool ?? 'wheel';
	if (!Object.hasOwn(TOOLS, tool)) redirect(307, '/tools');
	return {
		tool: tool as Tool,
		pageMetaTags: {
			title: params.tool ? `${TOOLS[tool as Tool]} | Tools` : 'Tools',
			description: 'Draw a winner from a list of names or from the sales of a day.'
		}
	};
};
