import type { PageServerLoad } from './$types';
import { getMessages, postMessage, postComment, getMessage, saveAction, postReaction, postPollVote, storeMessageImage, deleteFile, getAction } from '$lib/supabase-server';
import { verifyToken } from 'avm-wallet-svelte';
import { isWalletVerified } from '$lib/utils/walletAuth';
import { getTokens } from '$lib/utils/indexer';
import { readLoungeMessages } from '$lib/utils/loungeFeed';
import { messageHasComment, parseCollectionId, parseCommentId } from '$lib/utils/loungeIds';
import { savePost } from '$lib/utils/loungeWrites';
import { picturesError } from '$lib/market/lounge';
import { error, redirect } from '@sveltejs/kit';
import type { IPoll } from '$lib/data/types';
import { v4 as uuidv4 } from 'uuid';

export const load: PageServerLoad = async ({ params, cookies }) => {
  const [cid, messageId = null] = params.cid.split('/');
  if (cid === '' || cid === 'undefined') redirect(307, '/lounge/all');

  const limit = 100;

  // get token from cookie avm-wallet-token
  const walletId = cookies.get('avm-wallet');
  const token = cookies.get(`avm-wallet-token-${walletId}`);

  // validate user's wallet token
  const isValid = await isWalletVerified(walletId, token, verifyToken);

  const messages = await readLoungeMessages(
    { cid, messageId, walletId, isValid, limit },
    { getTokens, getMessages }
  );

  return {
    server_data: { collectionId: cid, messageId, messages, nfds: [] },
  }
}

export const actions = {
  postMessage: async ({ request, params, cookies, locals }) => {
    const cid = parseCollectionId(params.cid.split('/')[0]);
    if (cid === null) {
      error(400, { message: 'Invalid collection ID.' });
    }
    const formData = await request.formData();

    // get token from cookie avm-wallet-token
    const walletId = cookies.get('avm-wallet');
    const token = cookies.get(`avm-wallet-token-${walletId}`);

    // validate user's wallet token
    const isValid = await isWalletVerified(walletId, token, verifyToken);

    // validate user can access collection
    const ownsToken = walletId ? (await getTokens({ owner: walletId, contractId: cid })).length > 0 : false;

    if (!isValid || !ownsToken || !walletId) {
      error(401, { message: 'Invalid authorization token. Please re-authenticate and try again.' });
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

    // generate a uuid for each file
    for (let i = 0; i < files.length; i++) {
      const uuid = uuidv4();
      imageIds.push(uuid);
    }

    const message = {
      collectionId: cid,
      walletId: walletId,
      message: formData.get('message')?.toString() ?? '',
      private: formData.get('privacy') === 'Private',
      poll: postPoll, // JSON
      images: imageIds,
    };

    const refused = picturesError(message.private, files.length);
    if (refused) {
      error(400, { message: refused });
    }

    // post message and its pictures to supabase
    const result = await savePost(imageIds, {
      store: (key, idx) => storeMessageImage(key, idx, 'messages-images', files[idx], 480, 480),
      remove: (key) => deleteFile('messages-images', key),
      insert: () => postMessage(message),
    });
    if (result === 'pictures not stored') {
      error(500, { message: 'A picture could not be saved, so nothing was posted. Try again, or remove the picture.' });
    }
    if (result === 'post not saved') {
      error(500, { message: 'Your post was not saved. Try again in a moment.' });
    }

    const actionType = (message.private ? 'post_private' : 'post_public')

    const action = {
      action: actionType,
      address: walletId,
      description: `Posted a ${actionType} message in collection ${cid}`,
      ip: locals.ipAddress,
    }

    const isFirstAction = ((await getAction(actionType, walletId)??[]).length === 0);

    await saveAction(action);

    return { success: true, isFirstAction };
  },
  postComment: async ({ request, cookies, locals }) => {
    const formData = await request.formData();
    const messageId = Number(formData.get('messageId')?.toString()) ?? null;
    const comment = formData.get('comment')?.toString() ?? '';

    if (messageId === null || comment === '') {
      error(400, { message: 'Invalid comment data. Please try again.' });
    }

    // get token from cookie avm-wallet-token
    const walletId = cookies.get('avm-wallet');
    const token = cookies.get(`avm-wallet-token-${walletId}`);

    // validate user's wallet token
    const isValid = await isWalletVerified(walletId, token, verifyToken);

    const message = await getMessage(messageId);
    const cid = message?.collectionId;

    // validate user can access collection
    const ownsToken = (walletId && cid) ? (await getTokens({ owner: walletId, contractId: cid })).length > 0 : false;

    if (!isValid || !ownsToken || !walletId) {
      error(401, { message: 'Invalid authorization token. Please re-authenticate and try again.' });
    }

    const c = {
      parent_message_id: messageId,
      walletId: walletId,
      comment: comment,
    };

    // post comment to supabase
    const status = await postComment(c);
    if (!status) {
      error(500, { message: 'Your reply was not saved. Try again in a moment.' });
    }

    const action = {
      action: 'post_comment',
      address: walletId,
      description: `Posted a comment in message ${messageId}`,
      ip: locals.ipAddress,
    }

    const isFirstAction = ((await getAction('post_comment', walletId)??[]).length === 0);

    await saveAction(action);

    return { success: true, isFirstAction };
  },
  postReaction: async ({ request, cookies, locals }) => {
    const formData = await request.formData();
    const messageId = Number(formData.get('messageId')?.toString()) ?? 0;
    const commentId = parseCommentId(formData.get('commentId'));
    const reaction = formData.get('reaction')?.toString() || undefined;

    if (messageId === 0 || commentId === undefined || !reaction) {
      error(400, { message: 'Invalid reaction data. Please try again.' });
    }

    // get token from cookie avm-wallet-token
    const walletId = cookies.get('avm-wallet');
    const token = cookies.get(`avm-wallet-token-${walletId}`);

    // validate user's wallet token
    const isValid = await isWalletVerified(walletId, token, verifyToken);

    const message = await getMessage(messageId);
    const cid = message?.collectionId;

    // validate user can access collection
    const ownsToken = (walletId && cid) ? (await getTokens({ owner: walletId, contractId: cid })).length > 0 : false;

    if (!isValid || !ownsToken || !walletId) {
      error(401, { message: 'Invalid authorization token. Please re-authenticate and try again.' });
    }

    if (commentId !== null && !messageHasComment(message, commentId)) {
      error(400, { message: 'Invalid reaction data. Please try again.' });
    }

   // post reaction to supabase
    const status = await postReaction(messageId, commentId, walletId, parseInt(reaction));
    if (!status) {
      error(500, { message: 'Your reaction was not saved. Try again in a moment.' });
    }

    const action = {
      action: 'post_reaction',
      address: walletId,
      description: `Posted reaction ${reaction} in message ${messageId}, comment ${commentId}`,
      ip: locals.ipAddress,
    }

    await saveAction(action);

    const isFirstAction = ((await getAction('post_reaction', walletId)??[]).length) === 0;

    return { success: true, isFirstAction };
  },
  postPollVote: async ({ request, cookies, locals }) => {
    const formData = await request.formData();
    const messageId = Number(formData.get('messageId')?.toString()) ?? 0;
    const vote = formData.get('vote')?.toString()??'';

    if (messageId === 0 || vote === '') {
      error(400, { message: 'Invalid poll vote data. Please try again.' });
    }

    // get token from cookie avm-wallet-token
    const walletId = cookies.get('avm-wallet');
    const token = cookies.get(`avm-wallet-token-${walletId}`);

    // validate user's wallet token
    const isValid = await isWalletVerified(walletId, token, verifyToken);

    const message = await getMessage(messageId);
    const cid = message?.collectionId;

    // check if we are past the end time of the poll
    if (new Date() > new Date(message?.poll?.endTime ?? 0)) {
      error(400, { message: 'Poll has ended. Please try again.' });
    }
    
    if (!isValid || !walletId) {
      error(401, { message: 'Invalid authorization token. Please re-authenticate and try again.' });
    }

    if ((message?.poll?.publicVoting??false) === false) {
      // validate user can access collection
      const ownsToken = (walletId && cid) ? (await getTokens({ owner: walletId, contractId: cid })).length > 0 : false;

      if (!ownsToken) {
        error(401, { message: 'This poll does not allow public voting, and the selected wallet does not own a token in the collection.' });
      }
    }

    // post poll vote to supabase
    const status = await postPollVote(messageId, walletId, Number(vote));

    if (status) {
      const action = {
        action: 'post_poll_vote',
        address: walletId,
        description: `Voted in poll in message ${messageId}`,
        ip: locals.ipAddress,
      }

      const isFirstAction = ((await getAction('post_poll_vote', walletId)??[]).length == 0);

      await saveAction(action);

      return { success: true, isFirstAction };
    }
    else {
      error(401, { message: 'Error posting poll vote. Please try again.' });
    }
  },
};