<script module lang="ts">
	import TxLink from '$lib/component/token/TxLink.svelte';
	import TxPiece from '$lib/component/token/TxPiece.svelte';
	import TxSteps from '$lib/component/token/TxSteps.svelte';
	import TxWait from '$lib/component/token/TxWait.svelte';
	import WalletWarning from '$lib/component/token/WalletWarning.svelte';
	import { FOOT, PRIMARY, REMOVING, SECONDARY } from '$lib/component/token/buttons';
	import { priceText } from '$lib/component/token/priceText';
	import { royaltyPercent, tokenTitle } from '$lib/market/wallets';
</script>

<script lang="ts">
	import type { Currency, Listing, Token } from '$lib/data/types';
    import { arcpayRefusal } from '$lib/utils/arcpayLookup';
    import { toAtomicPrice } from '$lib/utils/atomicPrice';
    import { exactTokenId } from '$lib/utils/tokenId';
    import { classifyListing, confirmsListing, findConfirmedListing, listingIndexed, reloadThenReport, tokenForConfirmedListing } from '$lib/utils/listingConfirm';
    import { planListing } from '$lib/utils/openListings';
    import { buildMarketplaceDeletes, decodeTransactions, openListingIds, prepareMarketplaceCancel } from '$lib/utils/marketplaceTxns';
    import { getListings } from '$lib/utils/mimir';
    import { pollUntil, classifyTarget, planStop, stopSummary, sharedTxGate } from '$lib/utils/txFlow';
    import Modal from './Modal.svelte';
    import { reformatTokenName, getTokens } from "$lib/utils/indexer";
    import { arc72, mp } from 'ulujs';
    import { algodClient, algodIndexer } from '$lib/utils/algod';
    import { selectedWallet, signerOf, signAndSendGroup } from '$lib/wallet';
    import algosdk from 'algosdk';
	import { getWalletBalance, getCurrency } from '$lib/utils/currency';
	import { Breadcrumb, BreadcrumbItem } from 'flowbite-svelte';
	import { showConfetti } from '../../../stores/collection';
	import type { NFTIndexerListingI, NFTIndexerTokenI } from 'ulujs/types/mp';
	import { invalidateAll } from '$app/navigation';
	import { zeroAddress, NAUTILUS_CONTRACT_ID as ctcInfoMp206, WVOI2_CONTRACT_ID as TOKEN_WVOI2, TOKEN_NAUT_VOI_STAKING } from '$lib/data/constants';
    import Share from './Share.svelte';
    import { listingMetadata, shouldEnforceRoyalties } from '$lib/utils/listingMetadata';
    import { onMount } from 'svelte';
    import { toast } from '@zerodevx/svelte-toast';
    export let showModal: boolean;
    export let token: Token;
    export let fromAddr: string;
    export let listing: Listing | null = null;
    /** Arcpay could not be checked, or not yet, so an older listing there may still be open. */
    export let mayHaveArcpayListing = false;

    export let onClose: () => void = () => {};
    export let onAfterSend: (t: Token) => void = () => {};

    const SendingView = {
        Presend: "presend",
        Confirm: "confirm",
        Sending: "sending",
        Waiting: "waiting",
        Updating: "updating",
        Pending: "pending",
        Error: "error",
        Listed: "listed",
        Deleted: "deleted",
        Cleared: "cleared",
    } as const;

    let sendingView: typeof SendingView[keyof typeof SendingView] = SendingView.Presend;
    let tokenName = reformatTokenName(token.metadata?.name??'', token.tokenId);

    let walletBalance: number;
    let run = 0;
    const gate = sharedTxGate;
    let inFlight = false;
    let stoppedWaiting = false;
    let myRunActive = false;
    let walletOpen = false;
    let submitted = false;
    let sendingError: string = '';
    let transactionId: string = '';
    let destroyed = false;
    let latestToken: Token | undefined;

    let salePrice: number | null = null;
    let cancelling = false;
    let clearing = false;
    let listingsRemain = false;
    let refreshOnClose = false;
    let returnToPriceEntry = false;

    $: imageUrl = (token && token.metadataURI) ? `https://prod.cdn.highforge.io/i/${encodeURIComponent(token.metadataURI)}?w=240` : token?.metadata?.image ?? '';

    let listingCurrency: Currency | null = null;

    getCurrency(0).then((currency) => {
        listingCurrency = currency;
        if ($selectedWallet && listingCurrency) {
            getWalletBalance($selectedWallet.address, listingCurrency?.assetId).then((balance) => {
                walletBalance = balance;
            });
        }
    });

    onMount(() => {
        const unsubscribe = gate.subscribe(busy => { inFlight = busy; });
        return () => {
            destroyed = true;
            stopRun();
            unsubscribe();
            // The parent can unmount the modal before the dialog fires its close event.
            reportListing();
            refreshAfterClear();
        };
    });

    function reportListing() {
        if (sendingView !== SendingView.Listed || !latestToken) return;
        const listedToken = latestToken;
        latestToken = undefined;
        onAfterSend(listedToken);
    }

    // The page reloads only after the modal closes: a token with no listing can leave the page's
    // list, and that would close the modal before the user can list again.
    function refreshAfterClear() {
        if (!refreshOnClose) return;
        refreshOnClose = false;
        invalidateAll();
    }

    function validatePrice() {
        try {
            if (!listingCurrency) throw new Error('Currency details are unavailable. Please try again.');
            return toAtomicPrice(salePrice ?? NaN, listingCurrency.decimals);
        } catch (err) {
            returnToPriceEntry = true;
            sendingError = err instanceof Error ? err.message : 'Enter a valid price.';
            sendingView = SendingView.Error;
        }
    }

    function confirmPrice() {
        cancelling = false;
        if (validatePrice() !== undefined) {
            sendingView = SendingView.Confirm;
        }
    }

    async function listToken() {
        const refusal = arcpayRefusal(listing);
        if (refusal) {
            sendingError = refusal;
            sendingView = SendingView.Error;
            return;
        }
        const signer = signerOf($selectedWallet);
        if (!signer) {
            sendingError = 'Connect a wallet that can sign transactions.';
            sendingView = SendingView.Error;
            return;
        }
        const abandonKey = 'list:' + token.contractId + '-' + token.tokenId;
        const ticket = gate.tryStart(abandonKey);
        if (ticket === null) return;
        const afterAbandon = gate.wasAbandoned(abandonKey);
        inFlight = true;
        const myRun = ++run;
        myRunActive = true;
        const shouldStop = () => myRun !== run || !gate.isCurrent(ticket);
        try {
            sendingView = SendingView.Sending;
            clearing = false;
            let decodedTxns: algosdk.Transaction[];
            let deletedIds: bigint[] = [];
            const doDelete = cancelling;
            const listingAtSubmit = listing;
            let salePriceAU: string | undefined;
            const submittedToken = token;
            const { contractId, tokenId } = submittedToken;
            const seller = fromAddr;

            if (doDelete) {
                if (!listingAtSubmit) {
                    returnToPriceEntry = true;
                    sendingError = 'This listing no longer exists.';
                    sendingView = SendingView.Error;
                    return;
                }

                const cancel = await prepareMarketplaceCancel(submittedToken, seller);
                if (shouldStop()) return;
                if (cancel) {
                    decodedTxns = cancel.txns;
                } else {
                    const opts = {
                        acc: { addr: seller, sk: new Uint8Array(0) },
                        formatBytes: false,
                        simulate: true,
                    };
                    const ctc = new arc72(contractId, algodClient, algodIndexer, opts);
                    // Keep token IDs as bigint at runtime despite ulujs's number types for approve and list.
                    const resp = await ctc.arc72_approve(zeroAddress, exactTokenId(tokenId) as unknown as number, true, true);
                    if (shouldStop()) return;
                    if (!resp || !resp.success) {
                        sendingError = typeof resp?.error === 'string' && resp.error.trim() ? resp.error : 'Could not prepare the transaction.';
                        sendingView = SendingView.Error;
                        return;
                    }
                    decodedTxns = decodeTransactions(resp.txns);
                }
            }
            else {
                const price = validatePrice();
                if (price === undefined) return;
                salePriceAU = price;

                let ids: bigint[];
                try {
                    ids = await openListingIds(submittedToken, seller, AbortSignal.timeout(15000));
                } catch {
                    if (shouldStop()) return;
                    sendingError = 'Your existing listings for this token could not be checked, so nothing was sent to your wallet. Please try again.';
                    sendingView = SendingView.Error;
                    return;
                }
                if (shouldStop()) return;

                const enforceRoyalties = shouldEnforceRoyalties(contractId, [TOKEN_NAUT_VOI_STAKING]);
                const listingToken: NFTIndexerTokenI = {
                    contractId: Number(contractId),
                    tokenId: exactTokenId(tokenId) as unknown as number,
                    owner: submittedToken.owner,
                    metadata: listingMetadata(submittedToken.metadata, enforceRoyalties),
                    metadataURI: submittedToken.metadataURI,
                    "mint-round": Number(submittedToken.mintRound),
                    approved: submittedToken.approved,
                };

                const plan = await planListing({
                    ids,
                    buildListing: batch => mp.list(seller, listingToken, price, listingCurrency, {
                        algodClient,
                        indexerClient: algodIndexer,
                        paymentTokenId: 0,
                        wrappedNetworkTokenId: TOKEN_WVOI2,
                        mpContractId: ctcInfoMp206,
                        extraTxns: [],
                        enforceRoyalties,
                        skipEnsure: true,
                        // ulujs reads only the ID and its note, but declares full numeric listing records.
                        listingsToDelete: batch.map(id => ({ mpListingId: id, listId: id })) as unknown as NFTIndexerListingI[],
                    }),
                    buildDeletes: batch => buildMarketplaceDeletes(submittedToken, seller, batch),
                });
                if (shouldStop()) return;
                if (plan.kind === 'error') {
                    sendingError = plan.error;
                    sendingView = SendingView.Error;
                    return;
                }
                clearing = plan.kind === 'clear';
                deletedIds = plan.deletedIds;
                listingsRemain = deletedIds.length < ids.length;
                decodedTxns = decodeTransactions(plan.txns);
            }

            transactionId = decodedTxns[decodedTxns.length - 1].txID();
            const initialApproved = submittedToken.approved;
            const expectedApproved = doDelete ? zeroAddress : algosdk.getApplicationAddress(ctcInfoMp206).toString();
            const submittedListing = clearing || salePriceAU === undefined ? null : {
                collectionId: contractId, tokenId, seller, mpContractId: ctcInfoMp206,
                price: salePriceAU, firstRound: Math.min(...decodedTxns.map(tx => Number(tx.firstValid))),
                replacedListingIds: deletedIds,
            };
            walletOpen = true;
            const outcome = await signAndSendGroup(decodedTxns, signer);
            walletOpen = false;
            if (myRun !== run || !gate.isCurrent(ticket)) { if (!outcome.submitted) stoppedWaiting = false; return; }
            if (!outcome.submitted) {
                sendingError = 'The node rejected the transaction.' + (outcome.message ? ' ' + outcome.message : '');
                sendingView = SendingView.Error;
                return;
            }
            submitted = true;
            sendingView = SendingView.Waiting;
            if (clearing) {
                const result = await pollUntil({
                    read: () => openListingIds(submittedToken, seller, AbortSignal.timeout(15000)),
                    isDone: ids => !deletedIds.some(id => ids.includes(id)),
                    attempts: 30,
                    delayMs: 1000,
                    shouldStop,
                });
                if (shouldStop()) return;
                if (result.done && result.value?.length) listingsRemain = true;
                sendingView = result.done ? SendingView.Cleared : SendingView.Pending;
                if (result.done) {
                    if (destroyed) invalidateAll();
                    else refreshOnClose = true;
                }
                return;
            }

            let refreshedToken: Token | undefined;
            const approvals: ReturnType<typeof classifyTarget>[] = [];
            const result = await pollUntil({
                read: async () => {
                    const [[current], listings] = await Promise.all([
                        getTokens({ contractId, tokenId, invalidate: true }),
                        doDelete ? [] : getListings({ collectionId: contractId, tokenId, active: true }),
                    ]);
                    if (shouldStop()) return;
                    if (current) {
                        refreshedToken = current;
                        if (!doDelete) approvals.push(classifyTarget(initialApproved, current.approved, expectedApproved));
                    }
                    const matched = !!submittedListing && !!findConfirmedListing(listings, submittedListing);
                    const indexed = !!submittedListing && listingIndexed(listings, submittedListing, current?.approved, expectedApproved);
                    return { current, matched, indexed };
                },
                isDone: (state) => !!state && (doDelete
                    ? !!state.current && state.current.approved !== initialApproved
                    : classifyListing(approvals, state.matched, false) === 'confirmed'),
                attempts: 30,
                delayMs: 1000,
                shouldStop,
            });
            if (myRun !== run || !gate.isCurrent(ticket)) return;

            const classification = doDelete
                ? classifyTarget(initialApproved, result.value?.current?.approved, expectedApproved)
                : classifyListing(approvals, !!result.value?.matched, true);
            if (classification === 'confirmed' && !confirmsListing(classification, !!result.value?.matched, afterAbandon)) {
                sendingView = SendingView.Pending;
                return;
            }
            if (classification === 'pending') {
                sendingView = SendingView.Pending;
                return;
            }
            if (classification === 'unexpected') {
                sendingError = 'The approval changed to a different address than the one expected. Check the transaction in the explorer.';
                sendingView = SendingView.Error;
                return;
            }
            latestToken = doDelete ? refreshedToken : tokenForConfirmedListing(submittedToken, refreshedToken, expectedApproved);
            if (!destroyed && latestToken) token = latestToken;
            sendingView = SendingView.Updating;

            // Give the index 5 seconds to catch up, unless the last read already shows the whole change.
            if (!result.value?.indexed) await new Promise(r => setTimeout(r, 5000));
            if (myRun !== run || !gate.isCurrent(ticket)) return;

            if (doDelete) {
                sendingView = SendingView.Deleted;
                invalidateAll();
            }
            else {
                sendingView = SendingView.Listed;
                const confirmedToken = latestToken;
                void reloadThenReport(invalidateAll, confirmedToken, onAfterSend);
            }
        }
        catch(err: any) {
            if (myRun !== run || !gate.isCurrent(ticket)) return;
            sendingError = typeof err?.message === 'string' ? err.message : 'Unknown error';
            sendingView = SendingView.Error;
        }
        finally {
            const wasCurrent = gate.isCurrent(ticket) && myRun === run;
            gate.end(ticket);
            inFlight = gate.busy;
            if (wasCurrent) stoppedWaiting = false;
            if (wasCurrent && destroyed) reportListing();
            walletOpen = false;
            submitted = false;
            myRunActive = false;
        }
    }

    function stopRun() {
        const plan = planStop({ runActive: myRunActive, submitted, walletOpen, landed: 0, sentCount: 0, total: 1 });
        if (!plan.stop) return;
        run++;
        if (plan.warn) stoppedWaiting = true;
    }

    function reset() {
        stopRun();
        sendingError = '';
        if (returnToPriceEntry) {
            cancelling = false;
            returnToPriceEntry = false;
            sendingView = SendingView.Presend;
        } else {
            sendingView = SendingView.Confirm;
        }
    }

    function close() {
        stopRun();
        showModal = false;
        sendingError = '';
    }

    function afterClose() {
        stopRun();
        if (stoppedWaiting) toast.push(stopSummary({ landed: 0, total: 1, promptOpen: true, doneWord: 'done' }), { duration: 12000 });
        reportListing();
        refreshAfterClear();
        reset();
        onClose();
    }
</script>
<Modal title={sendingView === SendingView.Listed ? 'Listed' : sendingView === SendingView.Deleted ? 'Listing canceled' : listing ? 'Change the listing' : 'List for sale'} bind:showModal onClose={afterClose} showTopCloseButton={true} showBottomCloseButton={false}>
	<TxSteps
		steps={['Price', 'Confirm', 'Sign', 'Done']}
		current={sendingView === SendingView.Listed || sendingView === SendingView.Deleted || sendingView === SendingView.Cleared
			? 3
			: sendingView === SendingView.Sending ||
				  sendingView === SendingView.Waiting ||
				  sendingView === SendingView.Updating ||
				  sendingView === SendingView.Pending
				? 2
				: sendingView === SendingView.Confirm || sendingView === SendingView.Error
					? 1
					: 0}
	/>
	{#if (sendingView === "presend" || sendingView === "confirm") && arcpayRefusal(listing)}
		<TxPiece {token} large />
		<p role="alert" class="mb-5 mt-5 border-t border-ink pt-4">{arcpayRefusal(listing)}</p>
		<div class={FOOT}>
			<button type="button" on:click={close} class={PRIMARY}>Close</button>
		</div>
	{:else if sendingView === "presend"}
		<TxPiece {token} collection={listing?.collection?.name ?? ''} large>
			{#if listing}
				{#await getCurrency(Number(listing.currency)) then currency}
					{#if currency}<p class="mt-1 tabular-nums">For sale at {priceText(listing.price, currency)}</p>{/if}
				{/await}
			{/if}
		</TxPiece>
		<label class="mb-5 mt-6 block">
			<span class="mb-1.5 block">{listing ? 'New price on Nautilus' : 'Price on Nautilus'}</span>
			<span class="relative block">
				<input type="number" bind:value={salePrice} min="0" step="any" inputmode="decimal" class="field h-14 pr-16 text-2xl tabular-nums" />
				<span class="pointer-events-none absolute inset-y-0 right-4 flex items-center text-ink-2">VOI</span>
			</span>
		</label>
		{#if listing}
			<div class="mb-5 border-t border-rule pt-5">
				<button type="button" on:click={() => { cancelling = true; sendingView = SendingView.Confirm; }} class="{REMOVING} w-full">Cancel the listing instead</button>
			</div>
		{/if}
		<div class={FOOT}>
			<button type="button" on:click={() => showModal = false} class={SECONDARY}>Close</button>
			<button type="button" on:click={confirmPrice} disabled={(salePrice ?? 0) <= 0} class={PRIMARY}>Next</button>
		</div>
	{:else if sendingView === "confirm"}
		<TxPiece {token} collection={listing?.collection?.name ?? ''} large />
		{#if !cancelling && listingCurrency && salePrice != null && salePrice > 0}
			<dl class="mt-5 border-t border-ink tabular-nums">
				<div class="flex items-baseline justify-between gap-4 border-b border-rule py-3">
					<dt>Price</dt>
					<dd class="text-right text-2xl font-semibold">{salePrice.toLocaleString('en-US', { maximumFractionDigits: 6 })} {listingCurrency.unitName}</dd>
				</div>
				{#if royaltyPercent(token.metadata?.royalties) > 0}
					<div class="flex items-baseline justify-between gap-4 border-b border-rule py-3">
						<dt>Creator royalties</dt>
						<dd class="text-right">{royaltyPercent(token.metadata?.royalties)}%</dd>
					</div>
				{/if}
				<div class="flex items-baseline justify-between gap-4 border-b border-rule py-3">
					<dt>You have</dt>
					<dd class="text-right">{walletBalance === undefined ? 'Checking' : priceText(walletBalance, listingCurrency)}</dd>
				</div>
			</dl>
			{#if walletBalance == 0}
				<p role="alert" class="mt-4 text-bad">This wallet has no {listingCurrency.unitName}. Listing needs a little for the network fee.</p>
			{/if}
		{:else if cancelling}
			<p class="mt-5 border-t border-ink pt-4">This takes the piece off the market. It stays in your wallet.</p>
		{/if}
		{#if inFlight || stoppedWaiting}
			<WalletWarning busy={inFlight} onstop={() => { stoppedWaiting = true; sharedTxGate.abandon(); }} />
		{/if}
		{#if mayHaveArcpayListing && !cancelling}
			<p class="mt-4">This piece may still have an older Arcpay listing. Listing it here replaces the permission that listing needs, so it can no longer sell there.</p>
		{/if}
		<div class="h-5 shrink-0"></div>
		<div class={FOOT}>
			<button type="button" on:click={close} class={SECONDARY}>Close</button>
			<button type="button" on:click={listToken} disabled={inFlight} class={cancelling ? REMOVING : PRIMARY}>
				{cancelling ? 'Cancel the listing' : listing ? 'Change the price' : 'List for sale'}
			</button>
		</div>
	{:else if sendingView === "sending"}
		<TxPiece {token} />
		<TxWait title="Waiting for your wallet">Sign the transaction in your wallet.{clearing ? ' It removes old listings first.' : ''}</TxWait>
		<div class={FOOT}>
			<button type="button" on:click={reset} class={SECONDARY}>Cancel</button>
		</div>
	{:else if sendingView === "waiting"}
		<TxPiece {token} />
		<TxWait title="Signed and sent">Waiting for the network to confirm it. This usually takes a few seconds.</TxWait>
	{:else if sendingView === "updating"}
		<TxPiece {token} />
		<TxWait title="Confirmed">Updating the piece and its listing.</TxWait>
	{:else if sendingView === "listed"}
		<div role="status">
			<TxPiece {token} large>
				<p class="mt-1 text-good">For sale at {salePrice?.toLocaleString('en-US', { maximumFractionDigits: 6 })} VOI</p>
			</TxPiece>
		</div>
		<p class="mt-5 text-sm text-ink-2">Transaction <TxLink id={transactionId} /></p>
		<div class="mb-5 mt-4">
			<Share url={`https://nftnavigator.xyz/collection/${token.contractId}/token/${token.tokenId}`} text={`${tokenTitle(token)} is for sale on Voi for ${salePrice} VOI. #Voiagers #VoiNFTs`} />
		</div>
		<div class={FOOT}>
			<button type="button" on:click={close} class={PRIMARY}>Close</button>
		</div>
	{:else if sendingView === 'cleared'}
		<div role="status">
			<p class="text-xl">Older listings removed</p>
			<p class="mt-1.5">
				This piece had more old listings than one transaction can replace.
				{listingsRemain ? 'Some old listings have been removed' : 'They have been removed'}, but the piece is not listed at the new price yet. List it again to continue.
			</p>
		</div>
		<p class="mb-5 mt-4 text-sm text-ink-2">Transaction <TxLink id={transactionId} /></p>
		<div class={FOOT}>
			<button type="button" on:click={close} class={SECONDARY}>Close</button>
			<button type="button" on:click={confirmPrice} class={PRIMARY}>List again</button>
		</div>
	{:else if sendingView === 'deleted'}
		<div role="status">
			<TxPiece {token} large>
				<p class="mt-1">No longer for sale.</p>
			</TxPiece>
		</div>
		<p class="mb-5 mt-5 text-sm text-ink-2">Transaction <TxLink id={transactionId} /></p>
		<div class={FOOT}>
			<button type="button" on:click={close} class={PRIMARY}>Close</button>
		</div>
	{:else if sendingView === "pending"}
		<div role="status">
			<p class="text-xl">Sent, not confirmed yet</p>
			<p class="mt-1.5">The transaction was signed and sent, but the listing change has not been confirmed yet. It may still complete. Check the transaction before trying again.</p>
		</div>
		<p class="mb-5 mt-4 text-sm text-ink-2">Transaction <TxLink id={transactionId} /></p>
		<div class={FOOT}>
			<button type="button" on:click={close} class={PRIMARY}>Close</button>
		</div>
	{:else if sendingView === "error"}
		<div role="alert" class="mb-5">
			<p class="text-xl">Something went wrong with the listing</p>
			<p class="mt-1.5 break-words text-bad">{sendingError}</p>
			{#if transactionId && sendingError.includes('explorer')}
				<p class="mt-4 text-sm text-ink-2">Transaction <TxLink id={transactionId} /></p>
			{/if}
		</div>
		<div class={FOOT}>
			<button type="button" on:click={reset} disabled={inFlight} class={PRIMARY}>Start over</button>
		</div>
	{/if}
</Modal>
