<script module lang="ts">
	import TxLink from '$lib/component/token/TxLink.svelte';
	import TxPiece from '$lib/component/token/TxPiece.svelte';
	import TxSteps from '$lib/component/token/TxSteps.svelte';
	import TxWait from '$lib/component/token/TxWait.svelte';
	import WalletWarning from '$lib/component/token/WalletWarning.svelte';
	import { FOOT, PRIMARY, SECONDARY } from '$lib/component/token/buttons';
	import { priceText } from '$lib/component/token/priceText';
</script>

<script lang="ts">
	import type { Currency, Listing, Token } from '$lib/data/types';
    import { pollUntil, classifyBuyerOwner, nextBuyView, planStop, stopSummary, sharedTxGate } from '$lib/utils/txFlow';
    import Modal from './Modal.svelte';
    import { reformatTokenName, getTokens } from "$lib/utils/indexer";
    import { mp } from 'ulujs';
    import { algodClient, algodIndexer } from '$lib/utils/algod';
    import { selectedWallet, signerOf, signAndSendGroup } from '$lib/wallet';
    import algosdk from 'algosdk';
	import { getWalletBalance, getCurrency } from '$lib/utils/currency';
	import { Breadcrumb, BreadcrumbItem } from 'flowbite-svelte';
	import { showConfetti } from '../../../stores/collection';
	import { toast } from '@zerodevx/svelte-toast';
	import type { NFTIndexerListingI } from 'ulujs/types/mp';
	import { invalidate, invalidateAll } from '$app/navigation';
	import { onDestroy, onMount } from 'svelte';
    import { WVOI2_CONTRACT_ID as TOKEN_WVOI2} from '$lib/data/constants';

    export let showModal: boolean;
    export let token: Token;
    export let listing: Listing;
    export let fromAddr: string;

    export let onClose: () => void = () => {};
    export let onAfterSend: (t: Token) => void = () => {};

    const SendingView = {
        Confirm: "confirm",
        Sending: "sending",
        Waiting: "waiting",
        Pending: "pending",
        Error: "error",
        Sent: "sent",
    } as const;

    let sendingView: typeof SendingView[keyof typeof SendingView] = SendingView.Confirm;
    let tokenName = reformatTokenName(token.metadata?.name??'', token.tokenId);

    let walletBalance: number;
    let run = 0;
    const gate = sharedTxGate;
    let inFlight = false;
    let stoppedWaiting = false;
    let myRunActive = false;
    let walletOpen = false;
    let submitted = false;
    let closed = false;
    let refreshOnClose = false;
    onMount(() => { const unsubscribe = gate.subscribe(busy => { inFlight = busy; }); return () => { stopRun(); unsubscribe(); }; });
    let sendingError: string = '';
    let transactionId: string = '';
    let listingCurrency: Currency | null = null;
    let buyCurrency: Currency | null = null;

    $: imageUrl = (token && token.metadataURI) ? `https://prod.cdn.highforge.io/i/${encodeURIComponent(token.metadataURI)}?w=240` : token?.metadata?.image ?? '';
    $: if (listing) {
        getCurrency(listing.currency).then((c) => {
            listingCurrency = c;
        });

        getCurrency(listing.currency, true).then((c) => {
            buyCurrency = c;
        });
    }

    const unsub = selectedWallet.subscribe(async (wallet) => {
        if (wallet && listing) {
            walletBalance = await getWalletBalance(wallet.address, (listing.currency === TOKEN_WVOI2 ? 0 : listing.currency));
        }
    });

    onDestroy(() => {
        unsub();
        refreshAfterClose();
    });

    function refreshAfterClose() {
        closed = true;
        if (!refreshOnClose) return;
        refreshOnClose = false;
        invalidateAll();
    }

    async function buyToken() {
        const signer = signerOf($selectedWallet);
        if (!signer) {
            sendingError = 'Connect a wallet that can sign transactions.';
            sendingView = SendingView.Error;
            return;
        }
        const ticket = gate.tryStart();
        if (ticket === null) return;
        inFlight = true;
        const myRun = ++run;
        myRunActive = true;
        const shouldStop = () => myRun !== run || !gate.isCurrent(ticket);
        const purchasedToken = token;
        const purchaseListing = listing;
        const buyer = fromAddr;
        const reportPurchase = onAfterSend;
        const initialOwner = purchasedToken.owner;
        try {
            sendingView = SendingView.Sending;
            const c = { 
                ...buyCurrency, 
                symbol: (buyCurrency?.unitName??''), 
                tokenId: (purchaseListing.currency === TOKEN_WVOI2 ? 0 : purchaseListing.currency).toString()
            };

            const resp = await mp.buy(
                buyer,  // Address of buyer
                {
                    ...purchaseListing,
                    token: {
                        ...purchaseListing.token,
                        metadata: (typeof purchaseListing.token?.metadata === 'object' ? JSON.stringify(purchaseListing.token.metadata) : purchaseListing.token?.metadata) ?? ''
                    }
                } as Listing,
                c, // ARC200IndexerToken
                {
                    paymentTokenId: purchaseListing.currency === 0 ? TOKEN_WVOI2 : purchaseListing.currency, // which token to use for payment with network token as wrapped network
                    wrappedNetworkTokenId: TOKEN_WVOI2, // which token to use for wrapped network token
                    extraTxns: [], // optional extra transactions to include in the atomic transfer such voi swap to payment token if available
                    algodClient,
                    indexerClient: algodIndexer,
                    skipEnsure: false
                },
            );
            if (myRun !== run || !gate.isCurrent(ticket)) return;

            if (!resp || !resp.success) {
                sendingError = typeof resp?.error === 'string' && resp.error.trim() ? resp.error : 'Could not prepare the transaction.';
                sendingView = SendingView.Error;
                return;
            }

            const txnsForSigning = resp.txns;
            const decodedTxns: algosdk.Transaction[] = [];

            // base64 decode signed transactions
            for (let i = 0; i < txnsForSigning.length; i++) {
                const bytes = Buffer.from(txnsForSigning[i],'base64');
                let tx = algosdk.decodeUnsignedTransaction(bytes);
                transactionId = tx.txID();
                decodedTxns.push(tx);
            }

            const { contractId, tokenId } = purchasedToken;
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
            const result = await pollUntil({
                read: async () => (await getTokens({contractId, tokenId, invalidate: true}))[0],
                isDone: (t) => !!t && t.owner !== initialOwner,
                attempts: 30,
                delayMs: 1000,
                shouldStop,
            });
            if (myRun !== run || !gate.isCurrent(ticket)) return;

            const next = nextBuyView(myRun === run && gate.isCurrent(ticket), classifyBuyerOwner(initialOwner, result.value?.owner, buyer));
            switch (next) {
                case 'sent':
                    sendingView = SendingView.Sent;
                    // Refreshing active listings can remove the card hosting the completion view.
                    if (closed) invalidateAll();
                    else refreshOnClose = true;
                    reportPurchase(result.value!);
                    break;
                case 'error':
                    sendingError = 'The token owner changed to an address other than the buyer. Check the transaction in the explorer.';
                    sendingView = SendingView.Error;
                    break;
                case 'pending':
                    sendingView = SendingView.Pending;
                    break;
                case 'none':
                    break;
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
        sendingView = SendingView.Confirm;
    }

    function close() {
        stopRun();
        showModal = false;
        sendingError = '';
        sendingView = SendingView.Confirm;
    }

    function afterClose() {
        stopRun();
        if (stoppedWaiting) toast.push(stopSummary({ landed: 0, total: 1, promptOpen: true, doneWord: 'done' }), { duration: 12000 });
        console.log('afterClose');
        refreshAfterClose();
        reset();
        onClose();
    }
</script>
<Modal title="Buy this piece" bind:showModal onClose={afterClose} showTopCloseButton={true} showBottomCloseButton={false}>
	<TxSteps
		steps={['Confirm', 'Sign', 'Done']}
		current={sendingView === SendingView.Sent
			? 2
			: sendingView === SendingView.Sending ||
				  sendingView === SendingView.Waiting ||
				  sendingView === SendingView.Pending
				? 1
				: 0}
	/>
	{#if sendingView === "confirm" && listingCurrency}
		<TxPiece {token} collection={listing.collection?.name ?? ''} large />
		<dl class="mt-5 border-t border-ink tabular-nums">
			<div class="flex items-baseline justify-between gap-4 border-b border-rule py-3">
				<dt>Price</dt>
				<dd class="text-right text-2xl font-semibold">{priceText(listing.price, listingCurrency)}</dd>
			</div>
			<div class="flex items-baseline justify-between gap-4 border-b border-rule py-3">
				<dt class="shrink-0">You pay</dt>
				<dd class="text-right">{priceText(listing.price, listingCurrency)} and the network fee</dd>
			</div>
			<div class="flex items-baseline justify-between gap-4 border-b border-rule py-3">
				<dt>You have</dt>
				<dd class="text-right">{walletBalance === undefined ? 'Checking' : priceText(walletBalance, listingCurrency)}</dd>
			</div>
		</dl>
		{#if walletBalance == 0}
			<p role="alert" class="mt-4 text-bad">This wallet has no {listingCurrency.unitName}.</p>
		{:else if walletBalance < listing.price}
			<p role="alert" class="mt-4 text-bad">This wallet has less than the price.</p>
		{/if}
		{#if inFlight || stoppedWaiting}
			<WalletWarning busy={inFlight} onstop={() => { stoppedWaiting = true; sharedTxGate.abandon(); }} />
		{/if}
		<div class="h-5 shrink-0"></div>
		<div class={FOOT}>
			<button type="button" on:click={close} class={SECONDARY}>Close</button>
			<button type="button" on:click={buyToken} disabled={inFlight} class={PRIMARY}>Buy</button>
		</div>
	{:else if sendingView === "confirm"}
		<TxWait title="Reading the price" />
		<div class={FOOT}>
			<button type="button" on:click={close} class={SECONDARY}>Close</button>
		</div>
	{:else if sendingView === "sending"}
		<TxPiece {token} collection={listing.collection?.name ?? ''} />
		<TxWait title="Waiting for your wallet">Sign the transaction in your wallet to buy this piece.</TxWait>
		<div class={FOOT}>
			<button type="button" on:click={reset} class={SECONDARY}>Cancel</button>
		</div>
	{:else if sendingView === "waiting"}
		<TxPiece {token} collection={listing.collection?.name ?? ''} />
		<TxWait title="Signed and sent">Waiting for the network to confirm it. This usually takes a few seconds.</TxWait>
	{:else if sendingView === "sent"}
		<div role="status">
			<TxPiece {token} collection={listing.collection?.name ?? ''} large>
				<p class="mt-1 text-good">It is yours now.</p>
			</TxPiece>
		</div>
		<p class="mb-5 mt-5 text-sm text-ink-2">Transaction <TxLink id={transactionId} /></p>
		<div class={FOOT}>
			<button type="button" on:click={close} class={PRIMARY}>Close</button>
		</div>
	{:else if sendingView === "pending"}
		<div role="status">
			<p class="text-xl">Sent, not confirmed yet</p>
			<p class="mt-1.5">The transaction was signed and sent, but the purchase has not been confirmed yet. It may still complete. Check the transaction before trying again.</p>
		</div>
		<p class="mb-5 mt-4 text-sm text-ink-2">Transaction <TxLink id={transactionId} /></p>
		<div class={FOOT}>
			<button type="button" on:click={close} class={PRIMARY}>Close</button>
		</div>
	{:else if sendingView === "error"}
		<div role="alert" class="mb-5">
			<p class="text-xl">Something went wrong with the purchase</p>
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
