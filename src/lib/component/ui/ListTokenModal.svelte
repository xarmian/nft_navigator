<script lang="ts">
	import type { Currency, Listing, Token } from '$lib/data/types';
    import { toAtomicPrice } from '$lib/utils/atomicPrice';
    import { exactTokenId } from '$lib/utils/tokenId';
    import { classifyListing, confirmsListing, findConfirmedListing, reloadThenReport, tokenForConfirmedListing } from '$lib/utils/listingConfirm';
    import { planListing } from '$lib/utils/openListings';
    import { buildMarketplaceDeletes, decodeTransactions, openListingIds, prepareMarketplaceCancel } from '$lib/utils/marketplaceTxns';
    import { getListings } from '$lib/utils/mimir';
    import { pollUntil, classifyTarget, planStop, stopSummary, sharedTxGate } from '$lib/utils/txFlow';
    import Modal from './Modal.svelte';
    import { reformatTokenName, getTokens } from "$lib/utils/indexer";
    import { arc72, mp } from 'ulujs';
    import { ulujsAlgodClient, algodIndexer } from '$lib/utils/algod';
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
                    const ctc = new arc72(contractId, ulujsAlgodClient, algodIndexer, opts);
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
                        algodClient: ulujsAlgodClient,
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
                    return { current, matched };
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

            // wait 5 seconds for indexer to update
            await new Promise(r => setTimeout(r, 5000));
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
<Modal title="List NFT For Sale" bind:showModal onClose={afterClose} showTopCloseButton={true} showBottomCloseButton={false}>
    <Breadcrumb class="w-full">
        <BreadcrumbItem><span class={sendingView === SendingView.Confirm ? 'font-bold underline text-orange-500' : ''}>Confirm</span></BreadcrumbItem>
        <span class="mx-2">&gt;</span>
        <BreadcrumbItem><span class={sendingView === SendingView.Sending || sendingView === SendingView.Waiting ? 'font-bold underline text-orange-500' : ''}>Sign</span></BreadcrumbItem>
        <span class="mx-2">&gt;</span>
        <BreadcrumbItem><span class={sendingView === SendingView.Listed ? 'font-bold underline text-orange-500' : ''}>Complete</span></BreadcrumbItem>
    </Breadcrumb>
    <div class="min-h-96 flex items-center w-full">
        <div class="flex flex-col w-full">
            {#if sendingView === "presend"}
                <div class="flex flex-col items-center m-2">
                    <img src={imageUrl} alt={token.metadata?.name} class="h-20 w-20 object-contain rounded-md"/>
                    <div class="text-xl font-bold">{tokenName}</div>
                    <div class="text-sm text-gray-400">{token.contractId}</div>
                </div>
                <div class="flex flex-col items-center mt-4">
                    {#if listing}
                        <div class="text-xl font-bold">Update Sale Price on Nautilus</div>
                    {:else}
                        <div class="text-xl font-bold">List token for Sale on Nautilus</div>
                    {/if}
                    <input type="number" bind:value={salePrice} placeholder="Enter price in VOI" class="w-64 h-10 dark:bg-gray-900 rounded-md p-2"/>
                </div>
                <div class="flex flex-row justify-between mt-4 space-x-2">
                    <button on:click={() => showModal = false} class="w-52 h-10 bg-blue-500 text-white rounded-md">Cancel</button>
                    <button on:click={confirmPrice} class="w-52 h-10 bg-blue-500 text-white rounded-md {(salePrice??0) <= 0 ? 'bg-gray-400 cursor-default' : ''}">Next</button>
                </div>
                {#if listing}
                    <div class="flex justify-center mt-4">
                        <button on:click={() => { cancelling = true; sendingView = SendingView.Confirm; }} class="w-52 h-10 bg-red-500 text-white rounded-md">Cancel Listing</button>
                    </div>
                {/if}
            {:else if sendingView === "confirm"}
                {#if !cancelling && listingCurrency && salePrice != null && salePrice > 0}
                    <div class="flex flex-col items-center m-2">
                        <div class="text-lg font-bold">Please confirm the following transaction:</div>
                        <div class="mt-2 flex flex-col items-center">
                            <img src={imageUrl} alt={token.metadata?.name} class="h-20 w-20 object-contain rounded-md"/>
                            <div class="text-sm text-gray-800 dark:text-gray-200">Selling {tokenName}</div>
                            <br/>
                            <div class="text-lg text-gray-800 dark:text-gray-200">Price: {salePrice} {listingCurrency.unitName}</div>
                        </div>
                    </div>
                    <div class="flex flex-row justify-center">
                        <div class="m-1 p-3">
                            <div class="text-sm font-bold">Your {listingCurrency?.unitName} Balance:</div>
                            <div class="text-sm text-gray-400">{(walletBalance / Math.pow(10,listingCurrency.decimals))}</div>
                        </div>
                    </div>
                    {#if walletBalance == 0}
                        <div class="flex flex-col items-center">
                            <div class="text-xl font-bold text-red-500">Warning!</div>
                            <div class="text-sm text-gray-400">The selected address has no Voi. Please verify before sending.</div>
                        </div>
                    {/if}
                {:else if cancelling}
                    <div class="flex flex-col items-center m-2">
                        <div class="text-lg font-bold">Please confirm the following transaction:</div>
                        <div class="mt-2 flex flex-col items-center">
                            <img src={imageUrl} alt={token.metadata?.name} class="h-20 w-20 object-contain rounded-md"/>
                            <div class="text-sm text-gray-800 dark:text-gray-200">Canceling Listing for:</div>
                            <div class="">{tokenName}</div>
                        </div>
                    </div>
                {/if}
                {#if sendingView === "confirm" && (inFlight || stoppedWaiting)}
                    <div class="mt-2 text-gray-400">A wallet request from this send may still be in progress. Check your wallet and the explorer before trying again.</div>
                    {#if inFlight}<button type="button" class="mt-2 text-sm text-gray-500 underline" on:click={() => { stoppedWaiting = true; sharedTxGate.abandon(); }}>Stop waiting</button>{/if}
                {/if}
                <div class="flex flex-row justify-between mt-4 space-x-2">
                    <button on:click={close} class="w-52 h-10 bg-blue-500 text-white rounded-md">Close</button>
                    <button on:click={listToken} disabled={inFlight} class="w-52 h-10 bg-blue-500 text-white rounded-md disabled:opacity-50 disabled:cursor-not-allowed">Submit</button>
                </div>
            {:else if sendingView === "sending"}
                <div class="flex flex-col items-center m-2 h-full place-content-center">
                    <div class="text-xl font-bold">Processing Transaction</div>
                    <div class="mt-2">
                        <svg class="animate-spin h-5 w-5 text-gray-400" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l1.414-1.414C2.56 15.88 1.5 14.02 1.5 12H4c0 1.116.224 2.195.668 3.207l1.414-1.414zM12 20c-3.042 0-5.824-1.135-7.938-3l1.414-1.414C9.12 16.56 10.98 15.5 13 15.5V18c-1.116 0-2.195.224-3.207.668l-1.414-1.414A7.962 7.962 0 0112 20zm5.291-6H12v-2h5.291l1.414 1.414-1.414 1.414zM12 4c3.042 0 5.824 1.135 7.938 3l-1.414 1.414C14.88 7.44 13.02 6.5 11 6.5V4c1.116 0 2.195.224 3.207.668l1.414-1.414A7.962 7.962 0 0012 4zm-5.291 6H12V8H6.709l-1.414 1.414L6.709 11zM12 12c-1.116 0-2.195-.224-3.207-.668l-1.414 1.414A7.962 7.962 0 0012 12zm0-8c1.116 0 2.195.224 3.207.668l1.414-1.414A7.962 7.962 0 0012 4zm0 16c-3.042 0-5.824-1.135-7.938-3l1.414-1.414C7.44 16.88 6.5 15.02 6.5 13H4c0 1.116.224 2.195.668 3.207l1.414-1.414A7.962 7.962 0 0112 20zm5.291-6H12v-2h5.291l1.414 1.414-1.414 1.414z"></path>
                        </svg>
                    </div>
                    <div class="mt-2 text-gray-400">Please sign the transaction in your wallet.{clearing ? ' It removes old listings first.' : ''}</div>
                    <div class="flex flex-col items-center mt-4">
                        <button on:click={reset} class="w-64 h-10 bg-blue-500 text-white rounded-md">Cancel</button>
                    </div>
                </div>
            {:else if sendingView === "waiting"}
                <div class="flex flex-col items-center m-2 h-full place-content-center">
                    <div class="text-xl font-bold">Waiting for Confirmation</div>
                    <div class="mt-2">
                        <svg class="animate-spin h-5 w-5 text-gray-400" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l1.414-1.414C2.56 15.88 1.5 14.02 1.5 12H4c0 1.116.224 2.195.668 3.207l1.414-1.414zM12 20c-3.042 0-5.824-1.135-7.938-3l1.414-1.414C9.12 16.56 10.98 15.5 13 15.5V18c-1.116 0-2.195.224-3.207.668l-1.414-1.414A7.962 7.962 0 0112 20zm5.291-6H12v-2h5.291l1.414 1.414-1.414 1.414zM12 4c3.042 0 5.824 1.135 7.938 3l-1.414 1.414C14.88 7.44 13.02 6.5 11 6.5V4c1.116 0 2.195.224 3.207.668l1.414-1.414A7.962 7.962 0 0012 4zm-5.291 6H12V8H6.709l-1.414 1.414L6.709 11zM12 12c-1.116 0-2.195-.224-3.207-.668l-1.414 1.414A7.962 7.962 0 0012 12zm0-8c1.116 0 2.195.224 3.207.668l1.414-1.414A7.962 7.962 0 0012 4zm0 16c-3.042 0-5.824-1.135-7.938-3l1.414-1.414C7.44 16.88 6.5 15.02 6.5 13H4c0 1.116.224 2.195.668 3.207l1.414-1.414A7.962 7.962 0 0112 20zm5.291-6H12v-2h5.291l1.414 1.414-1.414 1.414z"></path>
                        </svg>
                    </div>
                    <div class="mt-2 text-gray-400">Transaction signed, awaiting confirmation.</div>
                </div>
            {:else if sendingView === "updating"}
                <div class="flex flex-col items-center m-2 h-full place-content-center">
                    <div class="text-xl font-bold">Updating Token Details</div>
                    <div class="mt-2">
                        <svg class="animate-spin h-5 w-5 text-gray-400" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l1.414-1.414C2.56 15.88 1.5 14.02 1.5 12H4c0 1.116.224 2.195.668 3.207l1.414-1.414zM12 20c-3.042 0-5.824-1.135-7.938-3l1.414-1.414C9.12 16.56 10.98 15.5 13 15.5V18c-1.116 0-2.195.224-3.207.668l-1.414-1.414A7.962 7.962 0 0112 20zm5.291-6H12v-2h5.291l1.414 1.414-1.414 1.414zM12 4c3.042 0 5.824 1.135 7.938 3l-1.414 1.414C14.88 7.44 13.02 6.5 11 6.5V4c1.116 0 2.195.224 3.207.668l1.414-1.414A7.962 7.962 0 0012 4zm-5.291 6H12V8H6.709l-1.414 1.414L6.709 11zM12 12c-1.116 0-2.195-.224-3.207-.668l-1.414 1.414A7.962 7.962 0 0012 12zm0-8c1.116 0 2.195.224 3.207.668l1.414-1.414A7.962 7.962 0 0012 4zm0 16c-3.042 0-5.824-1.135-7.938-3l1.414-1.414C7.44 16.88 6.5 15.02 6.5 13H4c0 1.116.224 2.195.668 3.207l1.414-1.414A7.962 7.962 0 0112 20zm5.291-6H12v-2h5.291l1.414 1.414-1.414 1.414z"></path>
                        </svg>
                    </div>
                    <div class="mt-2 text-gray-400">Transaction Confirmed, updating token and listing details</div>
                </div>
            {:else if sendingView === "listed"}
                <div class="flex flex-col items-center m-2">
                    <div class="text-xl font-bold">Token Listing Complete</div>
                    <div class="mt-2 text-gray-400 flex flex-col justify-center">
                        <div class="font-bold">Transaction ID</div>
                        <a href={"https://explorer.voi.network/explorer/transaction/" + transactionId} target="_blank" class="text-xs underline break-all text-blue-500 hover:text-blue-600">{transactionId}</a>
                    </div>
                    <div class="mt-2 text-gray-400 flex flex-col">
                        <div class="relative">
                            <Share url={`https://nftnavigator.xyz/collection/${token.contractId}/token/${token.tokenId}`} text={`Check out this sweet ${tokenName} I just listed on Voi Network for ${salePrice} VOI! #Voiagers #VoiNFTs`} />
                        </div>
                    </div>
                    <div class="flex flex-row items-center mt-4 space-x-4">
                        <button on:click={close} class="w-64 h-10 bg-blue-500 text-white rounded-md">Close</button>
                    </div>
                </div>
            {:else if sendingView === 'cleared'}
                <div class="flex flex-col items-center m-2">
                    <div class="text-xl font-bold">Older Listings Removed</div>
                    <div class="mt-2 text-gray-400">
                        This token had more old listings than one transaction can replace.
                        {listingsRemain ? 'Some old listings have been removed' : 'They have been removed'}, but the token is not listed at the new price yet. Press List Again to continue.
                    </div>
                    <div class="mt-2 text-gray-400 flex flex-col">
                        <div class="font-bold">Transaction ID</div>
                        <a href={"https://explorer.voi.network/explorer/transaction/" + transactionId} target="_blank" class="text-xs underline break-all text-blue-500 hover:text-blue-600">{transactionId}</a>
                    </div>
                    <div class="flex flex-row justify-center w-full mt-4 space-x-4">
                        <button on:click={confirmPrice} class="w-52 h-10 bg-blue-500 text-white rounded-md">List Again</button>
                        <button on:click={close} class="w-52 h-10 bg-blue-500 text-white rounded-md">Close</button>
                    </div>
                </div>
            {:else if sendingView === 'deleted'}
                <div class="flex flex-col items-center m-2">
                    <div class="text-xl font-bold">Listing Canceled</div>
                    <div class="mt-2 text-gray-400">
                        This token is no longer for sale.
                    </div>
                    <div class="mt-2 text-gray-400 flex flex-col">
                        <div class="font-bold">Transaction ID</div>
                        <a href={"https://explorer.voi.network/explorer/transaction/" + transactionId} target="_blank" class="text-xs underline break-all text-blue-500 hover:text-blue-600">{transactionId}</a>
                    </div>
                    <div class="flex flex-row items-center mt-4 space-x-4">
                        <button on:click={close} class="w-64 h-10 bg-blue-500 text-white rounded-md">Close</button>
                    </div>
                </div>
            {:else if sendingView === "pending"}
                <div class="flex flex-col items-center m-2">
                    <div class="text-xl font-bold">Transaction Submitted</div>
                    <div class="mt-2 text-gray-400">The transaction was signed and sent, but the listing change has not been confirmed yet. It may still complete. Check the transaction before trying again.</div>
                    <div class="mt-2 text-gray-400 flex flex-col">
                        <div class="font-bold">Transaction ID</div>
                        <a href={"https://explorer.voi.network/explorer/transaction/" + transactionId} target="_blank" class="text-xs underline break-all text-blue-500 hover:text-blue-600">{transactionId}</a>
                    </div>
                    <div class="flex flex-col items-center mt-4">
                        <button on:click={close} class="w-64 h-10 bg-blue-500 text-white rounded-md">Close</button>
                    </div>
                </div>
            {:else if sendingView === "error"}
                <div class="flex flex-col items-center m-2">
                    <div class="text-xl font-bold">Error Listing Token</div>
                    <div class="mt-2 text-gray-400">There was an error listing the token.</div>
                    <div class="max-w-96">
                        <div class="mt-2 text-gray-400">{sendingError}</div>
                    </div>
                    <div class="flex flex-col items-center mt-4">
                        <button on:click={reset} disabled={inFlight} class="w-64 h-10 bg-blue-500 text-white rounded-md disabled:opacity-50 disabled:cursor-not-allowed">Start Over</button>
                    </div>
                </div>
            {/if}
        </div>
    </div>
</Modal>
