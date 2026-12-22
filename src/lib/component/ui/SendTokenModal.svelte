<script module lang="ts">
	import TxLink from '$lib/component/token/TxLink.svelte';
	import TxPiece from '$lib/component/token/TxPiece.svelte';
	import TxSteps from '$lib/component/token/TxSteps.svelte';
	import TxWait from '$lib/component/token/TxWait.svelte';
	import WalletWarning from '$lib/component/token/WalletWarning.svelte';
	import { FOOT, PRIMARY, REMOVING, SECONDARY } from '$lib/component/token/buttons';
	import { tokenTitle } from '$lib/market/wallets';
</script>

<script lang="ts">
	import type { Token } from '$lib/data/types';
    import { pollUntil, summarizeTargets, planSendRange, runGroups, createRunSwitch, skipGroup, splitSkipped, finalSendView, planStop, stopSummary, planClosePartial, sharedTxGate } from '$lib/utils/txFlow';
    import Modal from './Modal.svelte';
    import { reformatTokenName, getTokens } from "$lib/utils/indexer";
    import { exactTokenId } from '$lib/utils/tokenId';
    import { prepareMarketplaceCancel } from '$lib/utils/marketplaceTxns';
    import WalletSearch from '../WalletSearch.svelte';
    import { arc72 as Contract } from 'ulujs';
    import { algodClient, algodIndexer } from '$lib/utils/algod';
    import { selectedWallet, signerOf, signAndSendGroup } from '$lib/wallet';
    import algosdk from 'algosdk';
	import { getWalletBalance } from '$lib/utils/currency';
	import { zeroAddress } from '$lib/data/constants';
    import { getNFD } from '$lib/utils/nfd';
	import { Breadcrumb, BreadcrumbItem } from 'flowbite-svelte';
	import { showConfetti } from '../../../stores/collection';
	import { toast } from '@zerodevx/svelte-toast';
	import { invalidateAll } from '$app/navigation';
    import { searchEnvoi, type EnvoiSearchResult } from '$lib/utils/envoi';
    import { onMount, onDestroy } from 'svelte';

    export let showModal: boolean;
    export let token: Token | null = null;
    export let tokens: Token[] = [];
    export let fromAddr: string;
    export let type: string = 'send'; // send or approve or revoke

    export let onClose: () => void = () => {};
    export let onAfterSend: (t: Token, unsent?: Token[]) => void = () => {};

    const SendingView = {
        Presend: "presend",
        Confirm: "confirm",
        Sending: "sending",
        Waiting: "waiting",
        Pending: "pending",
        Error: "error",
        Sent: "sent",
        Partial: "partial",
    } as const;

    const MAX_GROUP_SIZE = 16; // Maximum number of transactions in a group

    let sendingView: typeof SendingView[keyof typeof SendingView] = SendingView.Presend;
    const hasPageToken = !!token; // a token page passes `token`; the portfolio passes only `tokens`
    if (tokens.length == 0 && token) tokens = [token];
    
    let transferTo = '';
    let transferToNFD = '';
    let tokenName = (tokens[0]) ? reformatTokenName(tokens[0].metadata?.name??'', tokens[0].tokenId) : ``;
    let isIndividualMode = false; // Toggle for individual sending mode
    let individualAddresses: { [key: string]: string } = {}; // Store addresses for individual tokens
    let individualNFDs: { [key: string]: string } = {}; // Store NFDs for individual addresses
    let pastedAddresses: string[] = []; // Store list of pasted addresses

    let selectedVoiBalance: number;
    let selectedNFTCount: number;
    let sendingError: string = '';
    let transactionId: string = '';
    let transactionIds: string[] = [];
    let tokenTransactions: { tokenId: string; txId: string; contractId: number }[] = [];
    let sentCount = 0;
    let landedCount = 0;
    let skippedRanges: { start: number; end: number }[] = [];
    $: split = splitSkipped(tokens.length, skippedRanges);
    let myRunActive = false;
    const runSwitch = createRunSwitch();
    let unconfirmedCount = 0;
    let unconfirmedTotal = 0;
    const gate = sharedTxGate;
    let inFlight = false;
    let stoppedWaiting = false;
    let walletOpen = false;
    let allSubmitted = false;
    let stopHandled = false;
    let stoppedPartial = false;
    let destroyed = false;
    $: doneWord = type == 'send' ? 'sent' : type == 'approve' ? 'approved' : 'revoked';
    let noRetry = false;
    $: imageUrl = (tokens[0] && tokens[0].metadataURI) ? `https://prod.cdn.highforge.io/i/${encodeURIComponent(tokens[0].metadataURI)}?w=240` : tokens[0]?.metadata?.image;

    let searchQuery = '';
    let isSearchOpen = false;
    let filteredWallets: EnvoiSearchResult[] = [];
    let selected = 0;
    let isNextEnabled = false;

    $: {
        if (searchQuery.length == 58) {
            filteredWallets = [ { address: searchQuery, name: searchQuery, metadata: {} } ];
        }
        else if (searchQuery.length >= 2) {
            searchEnvoi(searchQuery).then((data) => {
                filteredWallets = data;
            });
        }
        else {
            filteredWallets = [];
        }
    }

    $: {
        if (!isIndividualMode) {
            isNextEnabled = transferTo.length > 0;
        } else {
            isNextEnabled = tokens.every(t => {
                const addr = individualAddresses[`${t.contractId}-${t.tokenId}`];
                return addr && addr.length > 0;
            });
        }
    }

    $: if (transferTo && transferTo.length > 0 && !isIndividualMode) {
        updateBalances();

        // get nfd for transferTo address
        transferToNFD = '';
        getNFD([transferTo]).then((nfd) => {
            if (nfd && nfd.length > 0) transferToNFD = nfd[0].replacementValue;
        });
    }
    else if (!isIndividualMode) {
        transferToNFD = '';
    }
    
    if (type === 'revoke') {
        revokeApproval();
    }

    async function updateBalances() {
        selectedVoiBalance = await getWalletBalance(transferTo, 0) / Math.pow(10, 6);
        
        const tokens = await getTokens({
            owner: transferTo
        });
        selectedNFTCount = tokens.length;
    }

    function revokeApproval() {
        transferTo = zeroAddress;
        sendToken();
    }

    function handlePastedAddresses(addresses: string[], currentTokenId: string) {
        console.log('Modal received pasted addresses:', addresses, 'for current token:', currentTokenId);
        if (!isIndividualMode) return;
        
        // Find the index of the current token
        const currentIndex = tokens.findIndex(t => `${t.contractId}-${t.tokenId}` === currentTokenId);
        if (currentIndex === -1) return;
        
        console.log('Current token index:', currentIndex);
        
        // Keep existing addresses for tokens before the current one
        const updatedAddresses = { ...individualAddresses };
        const updatedNFDs = { ...individualNFDs };
        
        // Populate addresses starting from the current token
        for (let i = 0; i < addresses.length; i++) {
            const tokenIndex = currentIndex + i;
            if (tokenIndex < tokens.length) {
                const token = tokens[tokenIndex];
                const key = `${token.contractId}-${token.tokenId}`;
                console.log(`Setting address for token ${tokenIndex}:`, addresses[i]);
                updatedAddresses[key] = addresses[i];
                
                // Update NFDs asynchronously
                getNFD([addresses[i]]).then((nfd) => {
                    if (nfd && nfd.length > 0) {
                        individualNFDs[key] = nfd[0].replacementValue;
                        // Force a UI update for NFDs
                        individualNFDs = { ...individualNFDs };
                    }
                });
            }
        }

        console.log('Updated individualAddresses:', updatedAddresses);
        // Update the addresses state
        individualAddresses = updatedAddresses;
    }

    async function sendToken(skipReset: boolean = false, retryCurrentToken: boolean = false) {
        const signer = signerOf($selectedWallet);
        if (!signer) {
            sendingError = 'Connect a wallet that can sign transactions.';
            sendingView = SendingView.Error;
            return;
        }
        if (fromAddr && fromAddr !== signer.address) {
            sendingError = 'Select the wallet that owns these tokens.';
            sendingView = SendingView.Error;
            return;
        }
        const ticket = gate.tryStart();
        if (ticket === null) {
            if (type == 'revoke') {
                sendingError = 'Another transaction is still waiting on your wallet. Wait for it to finish, then try again.';
                sendingView = SendingView.Error;
            }
            return;
        }
        const myRun = runSwitch.begin();
        myRunActive = true;
        const live = () => gate.isCurrent(ticket) && runSwitch.isLive(myRun);
        allSubmitted = false;
        stopHandled = false;
        stoppedPartial = false;
        noRetry = false;
        inFlight = true;
        let latestToken: Token | undefined;
        try {
            console.log('send token to', isIndividualMode ? 'multiple addresses' : transferTo);
            if (!isIndividualMode && transferTo.length === 0) return;
            if (isIndividualMode && Object.keys(individualAddresses).length !== tokens.length) return;
            if (!skipReset && !retryCurrentToken) {
                sentCount = 0;
                tokenTransactions = [];
                skippedRanges = [];
                landedCount = 0;
            }
            const opts = { acc: { addr: signer.address, sk: new Uint8Array(0) }, formatBytes: false, simulate: true };
            sendingView = SendingView.Sending;
            const initialValues = tokens.map(t => type == 'send' ? t.owner : t.approved);
            const targets = tokens.map(t => isIndividualMode ? individualAddresses[`${t.contractId}-${t.tokenId}`] : transferTo);
            const { start: startIndex, end: endIndex } = planSendRange(sentCount, tokens.length, retryCurrentToken || skipReset);
            const runResult = await runGroups({
                start: startIndex, end: endIndex, groupSize: MAX_GROUP_SIZE,
                isCurrent: () => live(),
                sendGroup: async (groupStart, groupEnd) => {
                    const currentGroupTokens = tokens.slice(groupStart, groupEnd);
                    const cancel = type === 'revoke' && tokens.length === 1
                        ? await prepareMarketplaceCancel(currentGroupTokens[0], signer.address)
                        : null;
                    if (!live()) return false;
                    // The simulated cancel group already includes its fees, boxes and group ID.
                    const groupTransactions: algosdk.Transaction[] = cancel?.txns ?? [];
                    for (let i = groupStart; !cancel && i < groupEnd; i++) {
                        const token = tokens[i];
                        const targetAddress = targets[i];
                        const contract = new Contract(token.contractId, algodClient, algodIndexer, opts);
                        const tokenId = exactTokenId(token.tokenId);
                        const resp = type == 'send'
                            ? await contract.arc72_transferFrom(token.owner, targetAddress, tokenId, true, true)
                            : await contract.arc72_approve(targetAddress, tokenId as unknown as number, true, true);
                        if (!live()) return false;
                        if (!resp || !resp.success) {
                            if (live()) { sendingError = resp?.error || 'Failed to prepare transaction'; sendingView = SendingView.Error; }
                            return false;
                        }
                        const suggestedParams = await algodClient.getTransactionParams().do();
                        if (!live()) return false;
                        const tokenTxns = resp.txns.map(txnB64 => {
                            const decodedTxn = algosdk.decodeUnsignedTransaction(Buffer.from(txnB64, 'base64'));
                            const sender = decodedTxn.sender.toString();
                            const app = decodedTxn.applicationCall;
                            if (app) {
                                return algosdk.makeApplicationCallTxnFromObject({
                                    sender, suggestedParams, appIndex: app.appIndex,
                                    appArgs: [...app.appArgs], boxes: [...app.boxes],
                                    accounts: [...app.accounts], foreignApps: [...app.foreignApps],
                                    foreignAssets: [...app.foreignAssets],
                                    note: decodedTxn.note, onComplete: app.onComplete
                                });
                            }
                            const payment = decodedTxn.payment;
                            if (!payment) throw new Error('Unexpected transaction type');
                            return algosdk.makePaymentTxnWithSuggestedParamsFromObject({
                                sender, receiver: payment.receiver.toString(),
                                amount: payment.amount, suggestedParams, note: decodedTxn.note
                            });
                        });
                        groupTransactions.push(...tokenTxns);
                    }
                    if (!cancel && groupTransactions.length > 1) {
                        algosdk.assignGroupID(groupTransactions);
                        const expectedGroup = groupTransactions[0].group;
                        const allSameGroup = expectedGroup && groupTransactions.every(t => t.group && Buffer.from(t.group).equals(Buffer.from(expectedGroup)));
                        if (!allSameGroup) {
                            if (live()) { sendingError = 'Transaction group validation failed'; sendingView = SendingView.Error; }
                            return false;
                        }
                    }
                    const currentTxIds = groupTransactions.map(txn => txn.txID());
                    const newTransactions = currentGroupTokens.map((tk, index) => ({ tokenId: String(tk.tokenId), contractId: tk.contractId, txId: cancel?.approvalTxId ?? currentTxIds[index] }));
                    if (!live()) return false;
                    walletOpen = true;
                    const outcome = await signAndSendGroup(groupTransactions, signer);
                    walletOpen = false;
                    if (!live()) { if (!outcome.submitted) stoppedWaiting = false; return false; }
                    if (!outcome.submitted) {
                        sendingError = 'The node rejected the transaction.' + (outcome.message ? ' ' + outcome.message : '');
                        sendingView = SendingView.Error;
                        return false;
                    }
                    if (!live()) return false;
                    tokenTransactions = [...tokenTransactions, ...newTransactions];
                    transactionIds.push(...currentTxIds);
                    sentCount += currentGroupTokens.length;
                    landedCount += currentGroupTokens.length;
                    return true;
                },
            });
            if (runResult.status === 'stale' || runResult.status === 'failed') return;
            allSubmitted = true;
            sendingView = SendingView.Waiting;
            if (tokens.length > 0) {
                const { sendIndices, skippedIndices } = splitSkipped(tokens.length, skippedRanges);
                let summary = { confirmed: 0, pending: 0, unexpected: 0, total: 0 };
                if (sendIndices.length > 0) {
                    const lastToken = tokens[sendIndices[sendIndices.length - 1]];
                    const initial = type == 'send' ? lastToken.owner : lastToken.approved;
                    const result = await pollUntil({
                        read: async () => (await getTokens({ contractId: lastToken.contractId, tokenId: lastToken.tokenId, invalidate: true }))[0],
                        isDone: t => !!t && (type == 'send' ? t.owner : t.approved) !== initial,
                        attempts: 10, delayMs: 1000, shouldStop: () => !live(),
                    });
                    if (!live()) return;
                    const observedAll = await Promise.all(sendIndices.map(async i => {
                        const tk = tokens[i];
                        try {
                            const r = (await getTokens({ contractId: tk.contractId, tokenId: tk.tokenId, invalidate: true }))[0];
                            return type == 'send' ? r?.owner : r?.approved;
                        } catch { return undefined; }
                    }));
                    if (!live()) return;
                    summary = summarizeTargets(sendIndices.map(i => initialValues[i]), observedAll, sendIndices.map(i => targets[i]));
                    const view = finalSendView(skippedIndices.length, summary);
                    if (view === 'unexpected') {
                        sendingError = 'A token changed to an address other than the one you chose. Check the transactions in the explorer.';
                        noRetry = true; sendingView = SendingView.Error; return;
                    }
                    if (view === 'pending') {
                        unconfirmedCount = summary.pending; unconfirmedTotal = sendIndices.length; sendingView = SendingView.Pending; return;
                    }
                    if (type == 'send') {
                        await getTokens({ owner: fromAddr, invalidate: true });
                        if (!live()) return;
                        const recipients = [...new Set(sendIndices.map(i => targets[i]).filter(Boolean))];
                        for (const targetAddress of recipients) {
                            await getTokens({ owner: targetAddress, invalidate: true });
                            if (!live()) return;
                        }
                    }
                    if (result.value) { latestToken = result.value; if (!destroyed) token = result.value; }
                    if (!live()) return;
                    sendingView = view === 'partial' ? SendingView.Partial : SendingView.Sent;
                    invalidateAll();
                } else {
                    const view = finalSendView(skippedIndices.length, summary);
                    sendingView = view === 'partial' ? SendingView.Partial : SendingView.Sent;
                    invalidateAll();
                }
            }
        } catch(err) {
            if (!live()) return;
            console.error('error sending token', err);
            sendingError = (err instanceof Error) ? err.message : 'Unknown error';
            sendingView = SendingView.Error;
        } finally {
            const wasCurrent = live();
            gate.end(ticket);
            inFlight = gate.busy;
            if (wasCurrent) stoppedWaiting = false;
            // A run that finishes after its modal closed may tell a token page (which keeps its own token
            // unless it is the same one) but never the portfolio: its selection feeds any Send modal open by now.
            if (wasCurrent && destroyed && hasPageToken && latestToken && sendingView === SendingView.Sent) onAfterSend(latestToken);
            walletOpen = false;
            myRunActive = false;
        }
    }

    function reportToParent(latest?: Token) {
        const unsent = splitSkipped(tokens.length, skippedRanges).skippedIndices.map(i => tokens[i]);
        const t = latest ?? token ?? tokens[0];
        if (sendingView === SendingView.Sent) {
            onAfterSend(t);
        } else if (sendingView === SendingView.Partial || (sendingView === SendingView.Pending && unsent.length > 0)) {
            onAfterSend(t, unsent);
        }
    }

    function refreshAfterPartial() {
        void (async () => {
            try {
                if (type == 'send') await getTokens({ owner: fromAddr, invalidate: true });
            } catch {
                // a failed cache refresh must not block closing
            }
            invalidateAll();
        })();
    }

    function stopRun() {
        const plan = planStop({ runActive: myRunActive, submitted: allSubmitted, walletOpen, landed: landedCount, sentCount, total: tokens.length });
        if (!plan.stop) return;
        runSwitch.stop();
        if (!myRunActive || stopHandled) return;
        stopHandled = true;
        if (plan.warn) stoppedWaiting = true;
        if (plan.view === 'partial' && plan.skipped) {
            skippedRanges = [...skippedRanges, plan.skipped];
            stoppedPartial = true;
            sendingView = SendingView.Partial;
        }
    }

    function skipNextGroup() {
        if (inFlight) return;
        const s = skipGroup(sentCount, tokens.length, MAX_GROUP_SIZE);
        skippedRanges = [...skippedRanges, s.skipped];
        sentCount = s.next;
        sendingView = SendingView.Sending;
        sendToken(true);
    }

    function reset(preserveRecipient: boolean = false) {
        stopRun();
        if (!preserveRecipient) {
            transferTo = '';
            transferToNFD = '';
            searchQuery = '';
        }
        sendingError = '';
        noRetry = false;
        sendingView = SendingView.Presend;
        stoppedPartial = false;
        isIndividualMode = false;
        individualAddresses = {};
        individualNFDs = {};
        sentCount = 0;
        tokenTransactions = [];  // Also reset tokenTransactions when doing a full reset
        skippedRanges = [];
        landedCount = 0;
    }

    function handleReset(preserveRecipient: boolean = false) {
        return (e: MouseEvent) => {
            e.preventDefault();
            reset(preserveRecipient);
        };
    }

    function afterClose() {
        stopRun();
        console.log('afterClose');
        const closeRange = planClosePartial({ view: sendingView, landed: landedCount, sentCount, total: tokens.length, handled: stopHandled });
        if (closeRange) {
            skippedRanges = [...skippedRanges, closeRange];
            stoppedPartial = true;
            stopHandled = true;
            sendingView = SendingView.Partial;
        }
        if (stoppedPartial) {
            toast.push(stopSummary({ landed: landedCount, total: tokens.length, promptOpen: stoppedWaiting, doneWord }), { duration: 12000 });
            refreshAfterPartial();
        } else if (stoppedWaiting) {
            toast.push(stopSummary({ landed: 0, total: tokens.length, promptOpen: true, doneWord }), { duration: 12000 });
        }
        reportToParent();
        showModal = false;
        const finishing = myRunActive && allSubmitted;
        if (sendingView !== SendingView.Sent && !finishing) {
            reset();
        }
        onClose();
    }

    function handleAddressSelect(address: string) {
        if (!isIndividualMode) {
            transferTo = address;
            searchQuery = address;
            isSearchOpen = false;  // Close the search dropdown
            if (transferTo) updateBalances();
        }
    }

    async function handleIndividualAddressSelect(tokenId: string, address: string) {
        individualAddresses[tokenId] = address;
        if (address && address.length > 0) {
            const nfds = await getNFD([address]);
            if (nfds && nfds.length > 0) {
                individualNFDs[tokenId] = nfds[0].replacementValue;
            } else {
                individualNFDs[tokenId] = '';
            }
        } else {
            individualNFDs[tokenId] = '';
        }
        // Force a UI update
        individualAddresses = { ...individualAddresses };
        individualNFDs = { ...individualNFDs };
    }

    function handleSearchChange(value: string) {
        searchQuery = value;
        // Update transferTo if the value is a valid address (58 characters)
        if (value.length === 58) {
            transferTo = value;
        }
        // Only clear transferTo if the search query is empty
        else if (!value) {
            transferTo = '';
            transferToNFD = '';
        }
        isSearchOpen = value.length > 0;
    }

    async function handleIndividualSearchChange(tokenId: string, value: string) {
        individualAddresses[tokenId] = value;
        if (value && value.length > 0) {
            const nfds = await getNFD([value]);
            if (nfds && nfds.length > 0) {
                individualNFDs[tokenId] = nfds[0].replacementValue;
            } else {
                individualNFDs[tokenId] = '';
            }
        } else {
            individualNFDs[tokenId] = '';
        }
        // Force a UI update
        individualAddresses = { ...individualAddresses };
        individualNFDs = { ...individualNFDs };
    }

    function handleClickOutside(event: MouseEvent) {
        const target = event.target as HTMLElement;
        if (!target.closest('.walletSearchComponent')) {
            isSearchOpen = false;
        }
    }

    function handleKeydown(event: KeyboardEvent) {
        if (!isSearchOpen) return;
        
        const maxIndex = filteredWallets.length - 1;
        if (event.key === 'ArrowDown') {
            selected = Math.min(selected + 1, maxIndex);
        } else if (event.key === 'ArrowUp') {
            selected = Math.max(selected - 1, 0);
        } else if (event.key === 'Enter' && filteredWallets.length > 0) {
            handleAddressSelect(filteredWallets[selected].address);
        }
    }

    function removeToken(tokenToRemove: Token) {
        tokens = tokens.filter(t => !(t.contractId === tokenToRemove.contractId && t.tokenId === tokenToRemove.tokenId));
        // Clean up individual addresses if in individual mode
        if (isIndividualMode) {
            delete individualAddresses[`${tokenToRemove.contractId}-${tokenToRemove.tokenId}`];
            delete individualNFDs[`${tokenToRemove.contractId}-${tokenToRemove.tokenId}`];
        }
        // If no tokens left, close the modal
        if (tokens.length === 0) {
            afterClose();
        }
    }

    onMount(() => {
        const unsubscribe = gate.subscribe(busy => { inFlight = busy; });
        window.addEventListener('click', handleClickOutside);
        window.addEventListener('keydown', handleKeydown);
        return () => {
            destroyed = true;
            stopRun();
            unsubscribe();
            window.removeEventListener('click', handleClickOutside);
            window.removeEventListener('keydown', handleKeydown);
        };
    });
</script>

{#snippet pieces(list: Token[])}
	<ul class="border-t border-ink {list.length > 4 ? 'max-h-72 overflow-y-auto overscroll-contain' : ''}">
		{#each list as t (`${t.contractId}-${t.tokenId}`)}
			{@const key = `${t.contractId}-${t.tokenId}`}
			<li class="border-b border-rule py-2.5">
				<TxPiece token={t}>
					{#if isIndividualMode}
						<p class="break-all text-sm text-ink-2">
							{type == 'send' ? 'To' : 'For'} {individualNFDs[key] ? `${individualNFDs[key]}, ` : ''}{individualAddresses[key]}
						</p>
					{/if}
				</TxPiece>
			</li>
		{/each}
	</ul>
{/snippet}

{#snippet recipient()}
	{#if type == 'approve' && transferTo === zeroAddress}
		<p class="mt-4">Nobody else may move this piece.</p>
	{:else if !isIndividualMode && type != 'revoke'}
		<div class="mt-4">
			<p class="text-sm text-ink-2">{type == 'send' ? 'To' : 'May move it'}</p>
			{#if transferToNFD.length > 0}<p class="text-lg font-medium">{transferToNFD}</p>{/if}
			<p class="break-all">{transferTo}</p>
			{#if transferTo === zeroAddress}
				<p class="mt-2 font-medium text-bad">This is the zero address. Nobody can open it, so what goes there is lost.</p>
			{/if}
		</div>
	{/if}
{/snippet}

{#snippet transactions()}
	{#if tokenTransactions.length}
		<h3 class="mb-2 mt-5 text-sm text-ink-2">Transactions</h3>
		<ul class="border-t border-ink text-sm">
			{#each tokenTransactions as tx}
				{@const moved = tokens.find(t => String(t.tokenId) === tx.tokenId && t.contractId === tx.contractId)}
				<li class="flex flex-wrap items-baseline justify-between gap-x-4 border-b border-rule py-2">
					<span class="min-w-0 break-words">{moved ? tokenTitle(moved) : `Token ${tx.tokenId}`}</span>
					<TxLink id={tx.txId} short />
					{#if isIndividualMode}
						<span class="w-full break-all text-ink-2">{type == 'send' ? 'To' : 'For'} {individualAddresses[`${tx.contractId}-${tx.tokenId}`]}</span>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
{/snippet}

<Modal title={type == 'send' ? 'Send' : type == 'approve' ? 'Permission to move' : 'Cancel the listing'} bind:showModal onClose={afterClose} showTopCloseButton={true} showBottomCloseButton={false}>
	{#if type == 'revoke'}
		<TxSteps
			steps={['Sign', 'Done']}
			current={sendingView === SendingView.Sent || sendingView === SendingView.Partial ? 1 : 0}
		/>
	{:else}
		<TxSteps
			steps={[type == 'send' ? 'Recipient' : 'Address', 'Confirm', 'Sign', 'Done']}
			current={sendingView === SendingView.Presend
				? 0
				: sendingView === SendingView.Confirm
					? 1
					: sendingView === SendingView.Sent || sendingView === SendingView.Partial
						? 3
						: 2}
		/>
	{/if}

	{#if sendingView === "presend"}
		{#if tokens.length == 1}
			<TxPiece token={tokens[0]} large />
		{:else if tokens.length > 1}
			<div class="flex flex-wrap items-center justify-between gap-x-6">
				<h3 class="text-xl">{tokens.length} pieces</h3>
				<label class="flex min-h-[44px] cursor-pointer items-center gap-2.5">
					<input type="checkbox" bind:checked={isIndividualMode} class="h-5 w-5 accent-magenta" />
					<span>Different recipients</span>
				</label>
			</div>
			<ul class="border-t border-ink {isIndividualMode ? '' : 'max-h-72 overflow-y-auto overscroll-contain'}">
				{#each tokens as t (`${t.contractId}-${t.tokenId}`)}
					{@const key = `${t.contractId}-${t.tokenId}`}
					<li class="border-b border-rule py-2.5">
						<div class="flex items-center gap-2">
							<div class="min-w-0 flex-1"><TxPiece token={t} /></div>
							<button
								type="button"
								on:click={() => removeToken(t)}
								class="action shrink-0 text-sm"
							>
								Leave out<span class="sr-only"> {tokenTitle(t)}</span>
							</button>
						</div>
						{#if isIndividualMode}
							<div class="walletSearchComponent mt-2">
								<WalletSearch
									onSubmit={(addr) => handleIndividualAddressSelect(key, addr)}
									onChange={(value) => handleIndividualSearchChange(key, value)}
									onPasteAddresses={(addresses) => handlePastedAddresses(addresses, key)}
									showSubmitButton={false}
									autoFocus={false}
									value={individualAddresses[key] ?? ''}
								/>
								{#if individualNFDs[key]}<p class="mt-1 text-sm text-ink-2">{individualNFDs[key]}</p>{/if}
							</div>
						{/if}
					</li>
				{/each}
			</ul>
			{#if isIndividualMode}
				<p class="mt-3 text-sm text-ink-2">Paste a list of addresses into the first field to fill the ones below it in order.</p>
			{/if}
		{/if}

		{#if type == 'approve'}
			<p class="mt-5 border-t border-ink pt-4">The address you enter will be able to move this piece out of your wallet. Marketplaces use this when you list a piece. Enter only an address you trust.</p>
			<dl class="mt-3 flex flex-wrap items-baseline justify-between gap-x-4 border-y border-rule py-3">
				<dt>Now</dt>
				<dd class="min-w-0 break-all">{token?.approved == zeroAddress ? 'Nobody' : `${token?.approved.slice(0, 8)}…${token?.approved.slice(-8)}`}</dd>
			</dl>
		{/if}

		{#if !isIndividualMode}
			<div class="walletSearchComponent mt-5">
				<p class="mb-1.5">{type == 'send' ? 'Send to' : 'Who may move it'}</p>
				<WalletSearch
					onSubmit={handleAddressSelect}
					onChange={handleSearchChange}
					showSubmitButton={false}
					value={searchQuery}
				/>
			</div>
		{/if}

		{#if type == 'approve' && token?.approved !== zeroAddress}
			<button type="button" on:click={() => revokeApproval()} class="{REMOVING} mt-5 w-full">Remove the permission instead</button>
		{/if}
		<div class="h-5 shrink-0"></div>
		<div class={FOOT}>
			<button type="button" on:click={afterClose} class={SECONDARY}>Cancel</button>
			<button type="button" on:click={() => { if (isNextEnabled) sendingView = SendingView.Confirm; }} disabled={!isNextEnabled} class={PRIMARY}>Next</button>
		</div>
	{:else if sendingView === "confirm"}
		{#if tokens.length == 1}
			<TxPiece token={tokens[0]} large />
		{:else}
			<h3 class="mb-3 text-xl">{tokens.length} pieces</h3>
			{@render pieces(tokens)}
		{/if}
		{@render recipient()}
		{#if !isIndividualMode}
			<dl class="mt-4 border-t border-ink tabular-nums">
				<div class="flex items-baseline justify-between gap-4 border-b border-rule py-3">
					<dt>That wallet has</dt>
					<dd class="text-right">
						{selectedVoiBalance === undefined ? 'Checking' : `${selectedVoiBalance.toLocaleString('en-US', { maximumFractionDigits: 6 })} VOI`}{selectedNFTCount === undefined ? '' : `, ${selectedNFTCount.toLocaleString('en-US')} piece${selectedNFTCount === 1 ? '' : 's'}`}
					</dd>
				</div>
			</dl>
			{#if selectedVoiBalance == 0}
				<p role="alert" class="mt-4 border border-bad px-4 py-3 text-bad">
					{type == 'send' ? 'The recipient has no VOI. Check the address before you send.' : 'This address has no VOI. Check it before you continue.'}
				</p>
			{/if}
		{/if}
		{#if type == 'send'}<p class="mt-4">A transfer cannot be undone.</p>{/if}
		{#if inFlight || stoppedWaiting}
			<WalletWarning busy={inFlight} onstop={() => { stoppedWaiting = true; sharedTxGate.abandon(); }} />
		{/if}
		<div class="h-5 shrink-0"></div>
		<div class={FOOT}>
			<button type="button" on:click={handleReset(true)} disabled={inFlight} class={SECONDARY}>Back</button>
			<button type="button" on:click={() => sendToken()} disabled={inFlight} class={PRIMARY}>
				{type == 'send' ? (tokens.length > 1 ? `Send ${tokens.length} pieces` : 'Send') : transferTo === zeroAddress ? 'Remove the permission' : 'Give permission'}
			</button>
		</div>
	{:else if sendingView === "sending"}
		{@const group = tokens.slice(sentCount, Math.min(sentCount + MAX_GROUP_SIZE, tokens.length))}
		{@render pieces(group)}
		{@render recipient()}
		<TxWait title="Waiting for your wallet">
			{#if tokens.length > MAX_GROUP_SIZE}
				Group {Math.floor(sentCount / MAX_GROUP_SIZE) + 1} of {Math.ceil(tokens.length / MAX_GROUP_SIZE)}, {group.length} piece{group.length === 1 ? '' : 's'}. Each group is signed on its own.
			{/if}
			Sign the transaction{group.length > 1 ? 's' : ''} in your wallet.
		</TxWait>
		<div class={FOOT}>
			<button type="button" on:click={() => { stopRun(); if (sendingView !== SendingView.Partial) sendingView = SendingView.Confirm; }} class={SECONDARY}>Cancel</button>
		</div>
	{:else if sendingView === "waiting"}
		{@render pieces(tokens.slice(Math.max(0, sentCount - MAX_GROUP_SIZE), sentCount))}
		{@render recipient()}
		<TxWait title="Signed and sent">
			{#if tokens.length > MAX_GROUP_SIZE}
				Group {Math.floor((sentCount - 1) / MAX_GROUP_SIZE) + 1} of {Math.ceil(tokens.length / MAX_GROUP_SIZE)}.
			{/if}
			Waiting for the network to confirm it. This usually takes a few seconds.
		</TxWait>
	{:else if sendingView === "sent"}
		<div role="status">
			<p class="text-xl">
				{#if type == 'send'}
					{tokens.length > 1 ? `${tokens.length} pieces sent` : 'Sent'}
				{:else if type == 'revoke'}
					The listing is canceled
				{:else if transferTo === zeroAddress}
					The permission is removed
				{:else}
					The permission is given
				{/if}
			</p>
			{#if type == 'revoke'}<p class="mt-1.5">This piece is no longer for sale.</p>{/if}
			{#if type == 'send' && isIndividualMode}<p class="mt-1.5">Each piece went to its own recipient.</p>{/if}
		</div>
		{@render recipient()}
		{@render transactions()}
		<div class="h-5 shrink-0"></div>
		<div class={FOOT}>
			<button type="button" on:click={afterClose} class={PRIMARY}>Close</button>
		</div>
	{:else if sendingView === "partial"}
		<div role="alert">
			<p class="text-xl">{stoppedPartial ? 'Stopped before all pieces were ' + doneWord : 'Some pieces were not ' + doneWord}</p>
			{#if stoppedPartial}
				<p class="mt-1.5">{stopSummary({ landed: landedCount, total: tokens.length, promptOpen: stoppedWaiting, doneWord })}</p>
			{:else}
				<p class="mt-1.5">{split.sendIndices.length} of {tokens.length} pieces were {doneWord} and {split.skippedIndices.length} were skipped.</p>
			{/if}
			{#if stoppedWaiting && !stoppedPartial}<p class="mt-1.5">A wallet request from this send may still be in progress. Check your wallet and the explorer before trying again.</p>{/if}
		</div>
		{#if split.skippedIndices.length}
			<h3 class="mb-2 mt-5 text-sm text-ink-2">Not {doneWord}</h3>
			{@render pieces(split.skippedIndices.map(i => tokens[i]))}
		{/if}
		{@render transactions()}
		<div class="h-5 shrink-0"></div>
		<div class={FOOT}>
			<button type="button" on:click={afterClose} class={PRIMARY}>Close</button>
		</div>
	{:else if sendingView === "pending"}
		<div role="status">
			<p class="text-xl">Sent, not confirmed yet</p>
			<p class="mt-1.5">The transactions were signed and sent, but {unconfirmedCount} of {unconfirmedTotal} have not been confirmed yet. They may still complete. Check them before trying again.</p>
			{#if skippedRanges.length > 0}<p class="mt-1.5">{split.skippedIndices.length} skipped, not {doneWord}.</p>{/if}
		</div>
		<h3 class="mb-2 mt-5 text-sm text-ink-2">Transactions</h3>
		<ul class="border-t border-ink text-sm">
			{#each transactionIds as id}
				<li class="border-b border-rule py-2"><TxLink {id} /></li>
			{/each}
		</ul>
		<div class="h-5 shrink-0"></div>
		<div class={FOOT}>
			<button type="button" on:click={afterClose} class={PRIMARY}>Close</button>
		</div>
	{:else if sendingView === "error"}
		{@const group = tokens.slice(sentCount, Math.min(sentCount + MAX_GROUP_SIZE, tokens.length))}
		<div role="alert">
			<p class="text-xl">
				{#if noRetry}
					Check the transactions in the explorer
				{:else if type == 'revoke'}
					Something went wrong with the listing
				{:else if type == 'approve'}
					Something went wrong with the permission
				{:else}
					Something went wrong with the transfer
				{/if}
			</p>
			{#if tokens.length > MAX_GROUP_SIZE}
				<p class="mt-1.5 text-ink-2">Group {Math.floor(sentCount / MAX_GROUP_SIZE) + 1} of {Math.ceil(tokens.length / MAX_GROUP_SIZE)}.{landedCount > 0 ? ` The ${landedCount} pieces before it were submitted.` : ''}</p>
			{/if}
			<p class="mb-5 mt-1.5 break-words text-bad">{sendingError}</p>
		</div>
		{@render pieces(noRetry ? tokens : group)}
		{@render recipient()}
		{@render transactions()}
		<div class="mt-5 flex flex-wrap gap-x-6">
			{#if type != 'revoke'}
				<button type="button" on:click={handleReset()} disabled={inFlight} class="action disabled:text-ink-2">Start over</button>
			{/if}
			{#if type != 'revoke' && !noRetry && tokens.length > sentCount + MAX_GROUP_SIZE}
				<button type="button" on:click={skipNextGroup} disabled={inFlight} class="action disabled:text-ink-2">Skip to the next group</button>
			{/if}
		</div>
		<div class="h-5 shrink-0"></div>
		<div class={FOOT}>
			<button type="button" on:click={afterClose} class={SECONDARY}>Close</button>
			{#if !noRetry}
				{#if type == 'revoke'}
					<button type="button" on:click={revokeApproval} class={PRIMARY}>Try again</button>
				{:else}
					<button type="button" on:click={() => sendToken(false, true)} class={PRIMARY}>Try again</button>
				{/if}
			{/if}
		</div>
	{/if}
</Modal>
