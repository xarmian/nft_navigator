import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getMessages, postMessage, getMessage, saveAction, getAction, storeMessageImage, deleteFile } from '$lib/supabase-server';
import { verifyToken } from 'avm-wallet-svelte';
import { isWalletVerified } from '$lib/utils/walletAuth';
import { getTokens } from '$lib/utils/indexer';
import { parseCollectionId } from '$lib/utils/loungeIds';
import { savePost } from '$lib/utils/loungeWrites';
import { picturesError } from '$lib/market/lounge';
import { error } from '@sveltejs/kit';
import { v4 as uuidv4 } from 'uuid';
import type { IPoll } from '$lib/data/types';
import { getNFD } from '$lib/utils/nfd';

export const GET: RequestHandler = async ({ params, cookies, url }) => {
    const cid = parseCollectionId(params.cid);
    if (cid === null) {
        throw error(400, 'Invalid collection ID');
    }
    const limit = 100;

    // Get token from cookie avm-wallet-token
    const walletId = cookies.get('avm-wallet');
    const token = cookies.get(`avm-wallet-token-${walletId}`);

    // Validate user's wallet token
    const isValid = await isWalletVerified(walletId, token, verifyToken);

    // Validate user can access collection
    const ownsToken = walletId ? (await getTokens({ owner: walletId, contractId: cid })).length > 0 : false;

    // Fetch messages from supabase
    const messages = await getMessages(String(cid), null, (isValid && ownsToken), walletId, limit);

    // Get NFD data for all wallets in messages
    const wallets = Array.from(new Set(messages.map(m => m.walletId).concat(messages.flatMap(m => m.comments?.map(c => c.walletId) ?? []))));
    const nfds = await getNFD(wallets);

    return json({
        messages,
        nfds
    });
};

export const POST: RequestHandler = async ({ request, params, cookies, locals }) => {
    const cid = parseCollectionId(params.cid);
    if (cid === null) {
        throw error(400, 'Invalid collection ID');
    }
    const formData = await request.formData();

    // Get token from cookie avm-wallet-token
    const walletId = cookies.get('avm-wallet');
    const token = cookies.get(`avm-wallet-token-${walletId}`);

    // Validate user's wallet token
    const isValid = await isWalletVerified(walletId, token, verifyToken);

    // Validate user can access collection
    const ownsToken = walletId ? (await getTokens({ owner: walletId, contractId: cid })).length > 0 : false;

    if (!isValid || !ownsToken || !walletId) {
        throw error(401, 'Invalid authorization token. Please re-authenticate and try again.');
    }

    let postPoll: IPoll | undefined;
    const poll: string | undefined = formData.get('poll')?.toString() ?? undefined;
    if (poll !== '' && poll !== undefined) {
        try {
            postPoll = JSON.parse(poll);
        } catch (e) {
            postPoll = undefined;
        }
    }

    const files = formData.getAll('image') as File[];
    const imageIds = [];

    // Generate a uuid for each file
    for (let i = 0; i < files.length; i++) {
        const uuid = uuidv4();
        imageIds.push(uuid);
    }

    const message = {
        collectionId: cid,
        walletId: walletId,
        message: formData.get('message')?.toString() ?? '',
        private: formData.get('privacy') === 'Private',
        poll: postPoll,
        images: imageIds,
    };

    const refused = picturesError(message.private, files.length);
    if (refused) {
        throw error(400, refused);
    }

    // Post message and its pictures to supabase
    const result = await savePost(imageIds, {
        store: (key, idx) => storeMessageImage(key, idx, 'messages-images', files[idx], 480, 480),
        remove: (key) => deleteFile('messages-images', key),
        insert: () => postMessage(message),
    });
    if (result === 'pictures not stored') {
        throw error(500, 'A picture could not be saved, so nothing was posted. Try again, or remove the picture.');
    }
    if (result === 'post not saved') {
        throw error(500, 'Your post was not saved. Try again in a moment.');
    }

    const actionType = (message.private ? 'post_private' : 'post_public');

    const action = {
        action: actionType,
        address: walletId,
        description: `Posted a ${actionType} message in collection ${cid}`,
        ip: locals.ipAddress,
    };

    const isFirstAction = ((await getAction(actionType, walletId) ?? []).length === 0);

    await saveAction(action);

    return json({ success: true, isFirstAction });
}; 