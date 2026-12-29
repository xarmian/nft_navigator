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

type PostSteps = {
	store(key: string, index: number): Promise<void>;
	remove(key: string): Promise<void>;
	insert(): Promise<number | null>;
};

/** Stores the pictures of a post, and then the post, so that no post is shown without them. */
export async function savePost(
	pictures: string[],
	{ store, remove, insert }: PostSteps
): Promise<'saved' | 'pictures not stored' | 'post not saved'> {
	const failed = (await Promise.allSettled(pictures.map(store))).filter(
		(result) => result.status === 'rejected'
	);
	if (failed.length) {
		for (const { reason } of failed) console.error('Error storing picture:', reason);
		// An upload that reported an error may still have arrived, so every picture is removed.
		const removals = await Promise.allSettled(pictures.map(remove));
		for (const removal of removals) {
			if (removal.status === 'rejected') console.error('Error removing picture:', removal.reason);
		}
		return 'pictures not stored';
	}
	// The pictures stay when this fails: the post may be saved even though its answer was lost.
	return (await insert()) === null ? 'post not saved' : 'saved';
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
