type WriteResult = PromiseLike<{ error: unknown }>;

type LoungeClient = {
	from(table: 'messages'): {
		insert(message: object): {
			select(): PromiseLike<{ data: { id?: number }[] | null; error: unknown }>;
		};
	};
	from(table: 'comments'): { insert(comment: object): WriteResult };
	rpc(name: 'handle_reaction_json', args: object): WriteResult;
};

export async function insertMessage(client: LoungeClient, message: object): Promise<number | null> {
	const { data, error } = await client.from('messages').insert(message).select();
	if (error) {
		console.error('Error inserting message:', error);
		return null;
	}
	return data?.[0]?.id ?? null;
}

export async function insertComment(client: LoungeClient, comment: object): Promise<boolean> {
	const { error } = await client.from('comments').insert(comment);
	if (error) {
		console.error('postComment', error);
		return false;
	}
	return true;
}

export async function sendReaction(
	client: LoungeClient,
	messageId: number,
	commentId: number | null,
	walletId: string,
	reaction: number
): Promise<boolean> {
	const { error } = await client.rpc('handle_reaction_json', {
		p_message_id: messageId,
		p_comment_id: commentId,
		p_wallet_id: walletId,
		p_reaction: reaction
	});
	if (error) {
		console.error('postReaction', error);
		return false;
	}
	return true;
}
