<script module lang="ts">
	import Art from '$lib/component/piece/Art.svelte';
	import BuyButton from '$lib/component/token/BuyButton.svelte';
	import SaleButton from '$lib/component/token/SaleButton.svelte';
	import TokenSections from '$lib/component/token/TokenSections.svelte';
	import TxWait from '$lib/component/token/TxWait.svelte';
	import { PRIMARY, REMOVING, SECONDARY } from '$lib/component/token/buttons';
	import { focusInside } from '$lib/component/token/focusInside';
	import { priceText } from '$lib/component/token/priceText';
	import { saleAction } from '$lib/component/token/saleAction';
	import { WVOI2_CONTRACT_ID } from '$lib/data/constants';
	import { pieceKey, shortAddress } from '$lib/market/piece';
	import { tokenPiece, tokenTitle } from '$lib/market/wallets';

	const VOI_CURRENCY = { unitName: 'VOI', decimals: 6 };

	/** The listing, unless it has been sold or deleted. */
	function openOf(listing: Listing | null): Listing | null {
		return listing && !listing.sale && !listing.delete ? listing : null;
	}

	/** Most prices are in VOI, so the first paint does not wait for the currency to be looked up. */
	function priceOf(
		listing: { price: number; currency: number },
		currency: { unitName: string; decimals: number } | null
	): string | null {
		const inVoi = listing.currency === 0 || listing.currency === WVOI2_CONTRACT_ID;
		const unit = currency ?? (inVoi ? VOI_CURRENCY : null);
		return unit && priceText(listing.price, unit);
	}
</script>

<script lang="ts">
    import type { Token, Collection, Listing, Currency, Auction, Sale } from '$lib/data/types';
    import { reformatTokenName } from '$lib/utils/indexer';
    import { hasArcpayResult, pollUntil, sharedTxGate, isArcpayBid, runArcpayBuy, sameTokenKey, arcpayTokenNotice, walletBusyNotice, stoppedWaitingNotice, listingMismatchNotice, nautilusPurchase, tokenAfterSend } from '$lib/utils/txFlow';
    import { isArcpayListingLive, tokenAfterArcpayPoll } from '$lib/utils/listingConfirm';
    import { zeroAddress } from '$lib/data/constants';
    import { selectedWallet } from '$lib/wallet';
    import { requestWalletPicker } from '../../../stores/walletPicker';
	import SendTokenModal from './SendTokenModal.svelte';
	import { getCurrency } from '$lib/utils/currency';
	import { onDestroy, onMount } from 'svelte';
	import algosdk from 'algosdk';
	import { getTokenImageUrl } from '$lib/utils/functions';
    import { getTokens, indexerBaseURL } from '$lib/utils/indexer';
	import BuyTokenModal from './BuyTokenModal.svelte';
    import ListTokenModal from './ListTokenModal.svelte';
    import NautilusLogo from '$lib/assets/nautilus.svg';
    import ArcpayLogo from '$lib/assets/arcpay.png';
    import { buyToken as buyTokenArcpay, getListings as getListingsArcpay, invalidateListingsCache, listToken as listTokenArcpay, getTokenListing, cancelListing as cancelListingArcpay } from '$lib/arcpay';
    import type { Listing as AListing } from '$lib/arcpay';
    import { browser } from '$app/environment';
    import NautilusButton from '$lib/component/ui/NautilusButton.svelte';
    import HighforgeButton from '$lib/component/ui/HighforgeButton.svelte';
    import NftGamesButton from '$lib/component/ui/NFTGamesButton.svelte';
    import PixelPursuitButton from '$lib/component/ui/PixelPursuitButton.svelte';
    import LoungeButton from '$lib/component/ui/LoungeButton.svelte';
    import TransactionTable from '$lib/component/ui/TransactionTable.svelte';
    import { algodIndexer } from '$lib/utils/algod';
    import ImageModal from '$lib/component/ui/ImageModal.svelte';
    import { getEnvoiNames } from '$lib/utils/envoi';

    export let token: Token;
    export let collection: Collection | undefined;
    export let format = 'large';
    export let listing: Listing | null = null;
    export let showMenuIcon = true;
    export let isModal = false;
    export let onRequestWallet: () => void = requestWalletPicker;
    //export let quality = 'normal';

    let formattedOwner = '';
    let isTokenOwner = false;
    let isTokenApproved = false;
    let showSendTokenModal = false;
    let showBuyTokenModal = false;
    let purchase: { token: Token; listing: Listing } | null = null;
    let showListTokenModal = false;
    let showImageModal = false;
    let sendTokenModalType = 'send';
    let tokenProps: any[] = [];
    let formattedApproved = '';
    let hidden = false;
    let showMenu = false;
    let menuRef: HTMLElement | null = null;
	let windowDefined = false;
    let waitingForConfirmationModal = false;
    let arcpayNotice: string | null = null;
    let arcpayRun = 0;
    const arcpayGate = sharedTxGate;
    let activeTab = 'details';
    let mintDate: string | null = null;
    let mintDateTime: string | null = null;
    let showZoomButton = false;
    let isTouchDevice = false;
    let approvedSpender = '';

    $: imageUrl = (token) ? getTokenImageUrl(token,((format == 'small') ? 480 : 0)) : '';

    $: currency = null as Currency | null;
    $: isBid = isArcpayBid(listing);

    function toggleMenu() {
        showMenu = !showMenu;

        if (showMenu) {
            if (windowDefined && document) document.addEventListener('click', handleClickOutside);
        } else {
            if (windowDefined && document) document.removeEventListener('click', handleClickOutside);
        }

        return false;
    }

    function handleClickOutside(event: MouseEvent) {
        const target = event.target as Node;
        if (menuRef && !menuRef.contains(target)) {
            showMenu = false;
            if (windowDefined && document) document.removeEventListener('click', handleClickOutside);
        }
    }

    onMount(() => {
        windowDefined = typeof window !== 'undefined';

        // Check if device supports touch events
        isTouchDevice = ('ontouchstart' in window) ||
            (navigator.maxTouchPoints > 0);
    });

    onMount(() => arcpayGate.subscribe(busy => {
        if (busy) return;
        waitingForConfirmationModal = false;
        if (arcpayNotice === walletBusyNotice) arcpayNotice = null;
    }));

    function stopWaiting() {
        if (arcpayNotice !== walletBusyNotice) return;
        if (!arcpayGate.busy) {
            arcpayNotice = null;
            return;
        }
        arcpayGate.abandon();
        arcpayNotice = stoppedWaitingNotice;
    }

    onDestroy(() => {
        arcpayRun++;
        if (windowDefined && document) document.removeEventListener('click', handleClickOutside);
    });

    async function getMarketData() {
        if (!browser) return;
        const lookupToken = token;

        if (lookupToken?.marketData) {
            listing = lookupToken.marketData;
        } else {
            const arcpayListing = lookupToken.approved !== zeroAddress ? await getTokenListing(lookupToken) : null;
            if (token !== lookupToken) return;

            if (arcpayListing) {
                const processedListing = await processArcpayListing(arcpayListing);
                if (token !== lookupToken) return;
                if (processedListing) {
                    listing = processedListing.listing;
                    currency = processedListing.currency;
                    return;
                }
            }
            else {
                const marketUrl = `${indexerBaseURL}/mp/listings?collectionId=${lookupToken.contractId}&tokenId=${lookupToken.tokenId}&active=true`;
                try {
                    const marketData = await fetch(marketUrl).then((response) => response.json());
                    if (token !== lookupToken) return;
                    if (marketData.listings.length > 0) {
                        const marketToken = marketData.listings[0];
                        if (marketToken && !marketToken.sale) {
                            // check if token owner == marketToken.seller and mpContract id still approved to sell token
                            if (lookupToken.owner === marketToken.seller && lookupToken.approved === algosdk.getApplicationAddress(Number(marketToken.mpContractId)).toString()) {
                                listing = marketToken;
                            }
                        }
                    }
                }
                catch (e) {
                    console.error(e);
                }
            }
        }

        if (listing) {
            const currentListing = listing;
            const nextCurrency = await getCurrency(currentListing.currency);
            if (token !== lookupToken || listing !== currentListing) return;
            currency = nextCurrency;
        }
    }

    $: {
        if (token) {
            listing = token?.marketData??null;
            currency = null;
            if (token.approved != zeroAddress) {
                getMarketData();
            }

            if ($selectedWallet?.address) {
                isTokenOwner = token.owner === $selectedWallet.address ? true : false;
                isTokenApproved = token.approved === $selectedWallet.address ? true : false;
            }

            const lookupToken = token;
            approvedSpender = token.approved.slice(0, 8) + '...' + token.approved.slice(-8);
            getEnvoiNames([lookupToken.approved]).then((names) => {
                if (token === lookupToken && names[0]?.name) approvedSpender = names[0].name;
            });

            // map token.metadata.properties object of the form {"BACKGROUND":"Aquamarine","BODY":"Red","ON BODY":"Scar"}
            // to an array of objects of the form {trait_type: "BACKGROUND", value: "Aquamarine"}
            if (token.metadata && token.metadata.properties) {
                tokenProps = Object.keys(token.metadata?.properties).map((key) => {
                    if (token.metadata) {
                        const colors = propColor(token.metadata.properties[key as keyof typeof token.metadata.properties]);
                        return { trait_type: key, value: token.metadata.properties[key as keyof typeof token.metadata.properties], fgcolor: colors[1], bgcolor: colors[0]};
                    }
                });
            }

            formattedOwner = token.ownerNFD ? token.ownerNFD as string : token.owner.length > 16
                    ? `${token.owner.slice(0, 8)}...${token.owner.slice(-8)}`
                    : token.owner;
        }
    }

    let collectionName = '';
    $: {
        collectionName = collection?.highforgeData?.title ?? (token?.metadata?.name??'').replace(/(\d+|#)(?=\s*\S*$)/g, '') ?? '';
        collectionName = collectionName.substring(0, 28) + (collectionName.length > 28 ? '...' : '');
    }

    // return a tuple of the bg color from bgcolor if value is in the bgcolor array, and its corresponding fg color
    // if value is not in the bgcolors array, return a random bgcolor and its corresponding foreground color
    function propColor(value: string) {
        const bgcolors = ['Red', 'Blue', 'Green', 'Yellow', 'Purple', 'Cyan', 'Magenta', 'Black', 'White', 'Gray', 'Pink', 'Brown', 'Dark Grey', 'YBG', 'Gold', 'Lavender', 'Aquamarine'];

        // create a list of softer background colors
        const softBgColors = ['#F08080', '#87CEFA', '#90EE90', '#FFFFE0', '#DDA0DD', '#AFEEEE', '#FFC0CB', '#D3D3D3', '#F5F5F5', '#DCDCDC', '#FFB6C1', '#FFE4C4', '#778899',
            '#FFD700',
            '#FFE000',
            '#E6E6FA',
            '#7FFFD4'
        ];

        // create a list of softer foreground colors
        const softFgColors = ['#8B0000', '#00008B', '#006400', '#FFD700', '#4B0082', '#008B8B', '#FF1493', '#696969', '#A9A9A9', '#2F4F4F', '#FF1493', '#A0522D', '#2F4F4F',
            '#8B0000',
            '#8B0000',
            '#8B008B',
            '#006400'
        ];

        const index = bgcolors.includes(value) ? bgcolors.indexOf(value) : Math.floor(Math.random() * bgcolors.length);

        return [softBgColors[index], softFgColors[index]];
    }

    function sendToken() {
        if (isTokenOwner || isTokenApproved) {
            sendTokenModalType = 'send';
            showSendTokenModal = true;
        }
    }

    function approveToken() {
        if (isTokenOwner) {
            sendTokenModalType = 'approve';
            showSendTokenModal = true;
        }
    }

    async function cancelListing() {
        if (listing && listing.source === 'arcpay') {
            const ticket = arcpayGate.tryStart();
            if (ticket === null) { arcpayNotice = walletBusyNotice; return; }
            const myRun = ++arcpayRun;
            arcpayNotice = null;
            waitingForConfirmationModal = false;

            const submittedToken = token;
            const listingId = listing.transactionId;
            try {
                const submittedResult = await cancelListingArcpay(listingId);
                if (myRun !== arcpayRun || !arcpayGate.isCurrent(ticket)) return;
                if (!hasArcpayResult(submittedResult)) {
                    arcpayNotice = arcpayTokenNotice(token, submittedToken, 'No transaction was submitted.', reformatTokenName);
                    return;
                }
                waitingForConfirmationModal = true;
                const { contractId, tokenId } = submittedToken;
                const result = await pollUntil({
                    attempts: 12,
                    delayMs: 2000,
                    shouldStop: () => myRun !== arcpayRun || !arcpayGate.isCurrent(ticket),
                    read: async () => (await getTokens({ contractId, tokenId, invalidate: true }))[0],
                    isDone: (t) => !!t && t.approved === zeroAddress,
                });
                if (myRun !== arcpayRun || !arcpayGate.isCurrent(ticket) || result.stopped) return;
                if (result.value && sameTokenKey(token, result.value)) {
                    token = result.value;
                    if (result.done) listing = null;
                }
                if (!result.done) {
                    arcpayNotice = arcpayTokenNotice(token, submittedToken, 'The change has not been confirmed yet. It may still complete.', reformatTokenName);
                }
            } catch(err: any) {
                if (myRun !== arcpayRun || !arcpayGate.isCurrent(ticket)) return;
                const message = typeof err?.message === 'string' ? err.message : 'The wallet service returned an error.';
                arcpayNotice = arcpayTokenNotice(token, submittedToken, message, reformatTokenName);
            } finally {
                arcpayGate.end(ticket);
                if (myRun === arcpayRun) waitingForConfirmationModal = false;
            }
        }
        else if (isTokenOwner) {
            sendTokenModalType = 'revoke';
            showSendTokenModal = true;
        }
    }

    async function onAfterSend(t: Token) {
        token = tokenAfterSend(token, t);
    }

    function buyToken() {
        const selected = nautilusPurchase(token, listing);
        if (!selected) return;
        if (selected === listingMismatchNotice) {
            arcpayNotice = selected;
            return;
        }
        purchase = selected;
        showBuyTokenModal = true;
    }

    function closePurchase() {
        purchase = null;
        showBuyTokenModal = false;
    }

    function listToken() {
        showListTokenModal = true;
    }

    async function listArcpay() {
        if (!browser) return;
        // A second listing would leave the first one open and take another payment.
        if (saleAction(openOf(listing)) !== 'list') return;
        const ticket = arcpayGate.tryStart();
        if (ticket === null) { arcpayNotice = walletBusyNotice; return; }
        const myRun = ++arcpayRun;
        arcpayNotice = null;
        waitingForConfirmationModal = false;

        const submittedToken = token;
        try {
            const { contractId, tokenId, approved: initialApproved } = submittedToken;
            // The page can be behind, so read the piece and its listing again before anything is paid.
            const isStale = () => myRun !== arcpayRun || !arcpayGate.isCurrent(ticket) || token !== submittedToken;
            const [current] = await getTokens({ contractId, tokenId, invalidate: true });
            if (isStale()) return;
            if (!current) {
                arcpayNotice = 'The piece could not be checked for an open listing. Try again in a moment.';
                return;
            }
            if (current.approved !== initialApproved || current.owner !== submittedToken.owner) {
                invalidateListingsCache();
                token = current;
                arcpayNotice = 'This piece has changed since the page loaded. The page now shows it as it is.';
                return;
            }
            if (initialApproved !== zeroAddress) {
                invalidateListingsCache();
                const arcpayListing = await getTokenListing(submittedToken);
                if (isStale()) return;
                await getMarketData();
                if (isStale()) return;
                if (arcpayListing || openOf(listing)) {
                    arcpayNotice = 'This piece is already listed. Cancel that listing before you make a new one.';
                    return;
                }
            }
            const listingId = await listTokenArcpay(submittedToken);
            if (myRun !== arcpayRun || !arcpayGate.isCurrent(ticket)) return;
            if (!hasArcpayResult(listingId)) {
                arcpayNotice = arcpayTokenNotice(token, submittedToken, 'No transaction was submitted.', reformatTokenName);
                return;
            }
            waitingForConfirmationModal = true;
            const shouldStop = () => myRun !== arcpayRun || !arcpayGate.isCurrent(ticket);
            let approvedToken: Token | undefined;
            const result = await pollUntil({
                attempts: 12,
                delayMs: 2000,
                shouldStop,
                read: async () => {
                    const [[current], listings] = await Promise.all([
                        getTokens({ contractId, tokenId, invalidate: true }),
                        getListingsArcpay(submittedToken, true),
                    ]);
                    if (shouldStop()) return;
                    if (current && current.approved !== zeroAddress && current.approved !== initialApproved) {
                        approvedToken = current;
                    }
                    const live = listings.find(item => isArcpayListingLive(item, listingId, submittedToken));
                    return { current, live };
                },
                isDone: (state) => !!state?.live,
            });
            if (myRun !== arcpayRun || !arcpayGate.isCurrent(ticket) || result.stopped) return;
            const refreshedToken = tokenAfterArcpayPoll(submittedToken.owner, approvedToken, result.value?.current);
            if (refreshedToken && sameTokenKey(token, refreshedToken)) token = refreshedToken;
            if (result.done && result.value) {
                try {
                    const arcpayListing = result.value.live;
                    if (myRun !== arcpayRun || !arcpayGate.isCurrent(ticket)) return;
                    if (arcpayListing && sameTokenKey(token, submittedToken)) {
                        const processedListing = await processArcpayListing(arcpayListing);
                        if (myRun !== arcpayRun || !arcpayGate.isCurrent(ticket)) return;
                        if (processedListing && sameTokenKey(token, submittedToken)) {
                            listing = processedListing.listing;
                            currency = processedListing.currency;
                        }
                    }
                } catch(err) {
                    console.error('arcpay listing refresh failed', err);
                }
            } else {
                invalidateListingsCache();
                if (!approvedToken) arcpayNotice = arcpayTokenNotice(token, submittedToken, 'The change has not been confirmed yet. It may still complete.', reformatTokenName);
            }
        } catch(err: any) {
            if (myRun !== arcpayRun || !arcpayGate.isCurrent(ticket)) return;
            const message = typeof err?.message === 'string' ? err.message : 'The wallet service returned an error.';
            arcpayNotice = arcpayTokenNotice(token, submittedToken, message, reformatTokenName);
        } finally {
            arcpayGate.end(ticket);
            if (myRun === arcpayRun) waitingForConfirmationModal = false;
        }
    }

    async function buyArcpay(evt: Event) {
        evt.preventDefault();
        if (!browser) return false;
        if (!listing || listing.source !== 'arcpay') return false;
        const purchasedToken = token;
        if (!sameTokenKey(purchasedToken, { contractId: listing.collectionId, tokenId: listing.tokenId })) {
            arcpayNotice = listingMismatchNotice;
            return false;
        }
        const ticket = arcpayGate.tryStart();
        if (ticket === null) { arcpayNotice = walletBusyNotice; return false; }
        const myRun = ++arcpayRun;
        arcpayNotice = null;
        waitingForConfirmationModal = false;

        try {
            const { contractId, tokenId, owner: initialOwner } = purchasedToken;
            const listingId = listing.transactionId;
            const bid = isArcpayBid(listing);
            const result = await runArcpayBuy({
                bid,
                buy: () => buyTokenArcpay(listingId),
                read: async () => (await getTokens({ contractId, tokenId, invalidate: true }))[0],
                initialOwner,
                buyer: $selectedWallet?.address,
                onSubmitted: () => { waitingForConfirmationModal = true; },
                shouldStop: () => myRun !== arcpayRun || !arcpayGate.isCurrent(ticket),
            });
            if ('notice' in result) arcpayNotice = arcpayTokenNotice(token, purchasedToken, result.notice, reformatTokenName);
            if ('token' in result && result.token && sameTokenKey(token, result.token)) {
                token = result.token;
                if (result.status === 'confirmed') listing = null;
            }
        } catch(err) {
            if (myRun !== arcpayRun || !arcpayGate.isCurrent(ticket)) return false;
            const message = (err as { message?: unknown } | null)?.message;
            const notice = typeof message === 'string' ? message : 'The wallet service returned an error.';
            arcpayNotice = arcpayTokenNotice(token, purchasedToken, notice, reformatTokenName);
        } finally {
            arcpayGate.end(ticket);
            if (myRun === arcpayRun) waitingForConfirmationModal = false;
        }

        return false;
    }

    async function processArcpayListing(arcpayListing: AListing): Promise<{ listing: Listing; currency: Currency } | null> {
        if (arcpayListing && (arcpayListing.status === 'active' || arcpayListing.status === 'pending')) {
            let c = await getCurrency(Number(arcpayListing.currency));
            
            if (c) {
                const price = arcpayListing.sales[0]?.price * Math.pow(10, c.decimals) || 
                            (arcpayListing.auctions[0]?.start_price ? arcpayListing.auctions[0].start_price * Math.pow(10, c.decimals) : 0);

                // Create a base listing object that will be referenced by sales and auctions
                const baseListing: Listing = {
                    transactionId: arcpayListing.id,
                    mpContractId: arcpayListing.app_id,
                    mpListingId: 0,
                    collectionId: Number(arcpayListing.asset_id.split('/')[0]),
                    tokenId: arcpayListing.asset_id.split('/')[1],
                    seller: arcpayListing.seller_address,
                    price: price,
                    currency: Number(arcpayListing.currency),
                    sales: [],
                    auctions: [],
                    delete: null,
                    createTimestamp: Math.floor(new Date(arcpayListing.created_at).getTime() / 1000),
                    source: 'arcpay',
                    type: arcpayListing.type,
                    sale: null
                };

                // Map arcpay sales to our internal Sale type
                const mappedSales = arcpayListing.sales.map(sale => ({
                    transactionId: arcpayListing.id,
                    seller: sale.seller_address || arcpayListing.seller_address,
                    buyer: sale.buyer_address || '',
                    price: sale.price,
                    currency: Number(sale.currency || arcpayListing.currency),
                    timestamp: Math.floor(new Date(arcpayListing.created_at).getTime() / 1000),
                    round: 0,
                    mpContractId: arcpayListing.app_id,
                    mpListingId: 0,
                    source: 'arcpay',
                    tokenId: arcpayListing.asset_id.split('/')[1],
                    collectionId: Number(arcpayListing.asset_id.split('/')[0]),
                    listing: baseListing
                }));

                // Map arcpay auctions to our internal Auction type
                const mappedAuctions = arcpayListing.auctions.map(auction => ({
                    id: Number(arcpayListing.id),
                    created_at: arcpayListing.created_at,
                    updated_at: arcpayListing.updated_at || arcpayListing.created_at,
                    duration: 0,
                    start_price: auction.start_price,
                    end_price: auction.end_price || 0,
                    increment: 0,
                    status: auction.status || 'active',
                    type: arcpayListing.type,
                    listing_id: arcpayListing.id
                }));

                // Update the base listing with the mapped sales and auctions
                baseListing.sales = mappedSales;
                baseListing.auctions = mappedAuctions;

                return { listing: baseListing, currency: c };
            }
        }
        return null;
    }

    function setActiveTab(tab: string) {
        activeTab = tab;
    }

    async function getMintDate(lookupToken: Token) {
        mintDate = null;
        mintDateTime = null;
        if (lookupToken?.mintRound) {
            try {
                const roundInfo = await algodIndexer.lookupBlock(lookupToken.mintRound).do();
                if (token !== lookupToken) return;
                const date = new Date(Number(roundInfo.timestamp) * 1000);
                mintDate = date.toLocaleDateString('en-US', { 
                    year: 'numeric', 
                    month: 'short', 
                    day: 'numeric'
                });
                mintDateTime = date.toLocaleString('en-US', {
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric',
                    hour: 'numeric',
                    minute: 'numeric',
                    second: 'numeric',
                    hour12: true
                });
            } catch (err) {
                console.error('Error fetching mint date:', err);
            }
        }
    }

    $: getMintDate(token);

    function handleImageClick() {
        if (isTouchDevice) {
            showZoomButton = !showZoomButton;
        }
    }

</script>

{#if token}
	{@const piece = tokenPiece(token, collection)}
	{@const name = tokenTitle(token, collection)}
	{@const avatar = token.metadata?.envoiMetadata?.avatar}
	{@const burned = String(token.isBurned) === 'true'}
	{@const open = openOf(listing)}
	{@const action = saleAction(open)}
	{@const mine = !!$selectedWallet && isTokenOwner}
	{@const helper = !!$selectedWallet && isTokenApproved && !mine}
	{@const watching = !!$selectedWallet?.isWatch}
	{@const price = open ? priceOf(open, currency) : null}
	{@const buyable = !!open && !mine && showMenuIcon && !burned}

	<div class={isModal ? 'lg:grid lg:grid-cols-2' : 'token-grid'}>
		<!-- The picture stands in open water, as large as the window lets it be. -->
		<div class="bg-water {isModal ? '' : 'lg:sticky lg:top-[calc(4.25rem+7px)] lg:self-start'}">
			<button
				type="button"
				class="art block w-full cursor-zoom-in {isModal ? 'in-dialog' : ''}"
				aria-label="Open {name} full size"
				on:click={() => (showImageModal = true)}
			>
				<Art
					image={avatar || piece.image}
					metadataURI={avatar ? '' : piece.metadataURI}
					width={1600}
					eager
					center
					name={isModal ? undefined : pieceKey(piece)}
				/>
			</button>
		</div>

		<div class="px-4 pt-5 sm:px-6 lg:pb-12 lg:pt-8 {isModal ? '' : 'side'}">
			<h1 class="break-words text-[1.875rem] font-normal leading-tight tracking-tight sm:text-4xl">
				{name}
			</h1>
			<p class="mt-1.5 text-lg italic">
				<a
					href="/collection/{token.contractId}"
					class="break-words text-ink-2 underline decoration-rule underline-offset-4 hover:text-magenta hover:decoration-magenta"
					>{piece.collection}</a
				>
			</p>
			<p class="mt-3">
				{#if burned}
					Burned
				{:else}
					Held by <a
						href="/portfolio/{token.owner}"
						class="font-medium text-ink underline decoration-rule underline-offset-4 hover:text-magenta hover:decoration-magenta"
						>{token.ownerNFD || shortAddress(token.owner)}</a
					>{mine ? ', your wallet' : ''}
				{/if}
			</p>

			{#if burned}
				<p class="mt-5 border-y border-ink py-4 text-ink-2">
					This piece was destroyed by its holder. Only its record is left.
				</p>
			{:else}
				<section
					id="action-{token.tokenId}"
					class="mt-5 scroll-mt-28 border-y border-ink py-5"
					aria-label={mine || helper ? 'Manage this piece' : 'Buy this piece'}
				>
					{#if open}
						<p class="text-ink-2">{isBid ? 'Auction, starts at' : 'For sale at'}</p>
						<p class="text-[2rem] font-semibold leading-tight tabular-nums {mine ? '' : 'text-magenta'}">
							{price ?? 'Reading the price'}
						</p>
						{#if open.source === 'arcpay'}<p class="mt-1 text-sm text-ink-2">Listed on Arcpay</p>{/if}
					{:else}
						<p class="text-xl">
							{token.approved === zeroAddress ? 'Not for sale' : 'No open listing found'}
						</p>
						{#if !mine && !helper}
							<a href="/collection/{token.contractId}/forsale" class="action"
								>See what is for sale in this collection</a
							>
						{/if}
					{/if}

					{#if buyable}
						{#if watching}
							<p class="mt-3">
								You are watching this address. Connect a wallet that can sign to {isBid
									? 'bid'
									: 'buy'}.
							</p>
						{/if}
						<BuyButton ready={!!$selectedWallet && !watching} bid={isBid} {price} onconnect={onRequestWallet} onbuy={open?.source !== 'arcpay' ? buyToken : buyArcpay} class="mt-4 w-full {isModal || mine || helper ? '' : 'max-lg:hidden'}" />
					{/if}

					{#if showMenuIcon && (mine || helper)}
						{#if helper}
							<p class="mt-3">The holder lets your wallet move this piece.</p>
						{/if}
						{#if watching}
							<p class="mt-3">
								You are watching this address. To change anything here, connect a wallet that can sign.
							</p>
						{/if}
						{#if action === 'cancel'}
							<p class="mt-3">
								To change it, cancel this listing first, then list the piece again. A new Arcpay
								listing takes another 500.7 VOI.
							</p>
						{:else}
							<SaleButton {action} onlist={listToken} oncancel={cancelListing} class="mt-4 w-full {isModal ? '' : 'max-lg:hidden'}" />
						{/if}
						<div class="mt-3 grid grid-cols-2 gap-3 [&>*:last-child:nth-child(odd)]:col-span-2">
							{#if !open}
								<button type="button" class={SECONDARY} on:click={listArcpay}>List on Arcpay</button>
							{/if}
							<button type="button" class={SECONDARY} on:click={sendToken}>Send</button>
							{#if mine}
								<button type="button" class={SECONDARY} on:click={approveToken}
									>Permission</button
								>
							{/if}
							{#if listing && (mine || listing.source === 'arcpay')}
								<button type="button" class={REMOVING} on:click={cancelListing}>Cancel listing</button>
							{/if}
						</div>
						{#if !open}
							<p class="mt-3 text-sm text-ink-2">
								Listing on Arcpay asks for two signatures. The second puts 500.7 VOI into the
								listing's contract.
							</p>
						{/if}
						{#if mine}
							<p class="mt-3 text-sm text-ink-2">
								Permission lets another address move this piece out of your wallet. A marketplace
								gets it when you list.
							</p>
						{/if}
					{/if}
				</section>
			{/if}

			{#if token.metadata?.description}
				<p class="mt-5 whitespace-pre-line break-words leading-relaxed">{token.metadata.description}</p>
			{/if}
			<slot name="share" />
		</div>
	</div>

	{#if !isModal && showMenuIcon && !burned && (buyable || mine || helper)}
		<!-- On a phone the action stays above the navigation while the page scrolls. -->
		<div
			class="fixed inset-x-0 bottom-[var(--bottom-bar)] z-20 flex items-center gap-3 border-t border-ink bg-ground px-4 py-2.5 sm:px-6 lg:hidden"
		>
			{#if mine || helper}
				<a href="#action-{token.tokenId}" class="action shrink-0">All actions</a>
				<SaleButton {action} onlist={listToken} oncancel={cancelListing} class="min-w-0 flex-1" />
			{:else}
				{#if price && (!$selectedWallet || watching)}
					<p class="min-w-0 flex-1 text-lg font-semibold leading-tight tabular-nums text-magenta">
						{price}
					</p>
					<BuyButton ready={!!$selectedWallet && !watching} bid={isBid} {price} onconnect={onRequestWallet} onbuy={open?.source !== 'arcpay' ? buyToken : buyArcpay} class="shrink-0" />
				{:else}
					<BuyButton ready={!!$selectedWallet && !watching} bid={isBid} {price} onconnect={onRequestWallet} onbuy={open?.source !== 'arcpay' ? buyToken : buyArcpay} class="flex-1" />
				{/if}
			{/if}
		</div>
	{/if}

	<div class={isModal ? 'px-4 pb-10 pt-8 sm:px-6' : 'frame pb-14 pt-8 lg:pb-20 lg:pt-14'}>
		<slot {token} {mintDate} {approvedSpender}>
			<TokenSections {token} mintedAt={mintDate} spender={approvedSpender} />
		</slot>
	</div>
{/if}

{#if showSendTokenModal}
	<SendTokenModal bind:showModal={showSendTokenModal} bind:type={sendTokenModalType} bind:token={token} onAfterSend={onAfterSend} fromAddr={$selectedWallet?.address??''} />
{/if}
{#if purchase}
	<BuyTokenModal bind:showModal={showBuyTokenModal} token={purchase.token} listing={purchase.listing} onAfterSend={onAfterSend} onClose={closePurchase} fromAddr={$selectedWallet?.address??''} />
{/if}
{#if showListTokenModal}
	<ListTokenModal bind:showModal={showListTokenModal} bind:token={token} listing={listing} onAfterSend={onAfterSend} fromAddr={$selectedWallet?.address??''} />
{/if}
{#if waitingForConfirmationModal}
	<div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
		<div
			use:focusInside
			class="w-full max-w-md border border-ink bg-ground px-6 pb-5 text-ink"
			role="dialog"
			aria-modal="true"
			aria-label="Waiting for confirmation"
			tabindex="-1"
		>
			<TxWait title="Sent">Waiting for the network to confirm it, then updating the piece.</TxWait>
			<button type="button" on:click={() => { waitingForConfirmationModal = false; }} class="{SECONDARY} w-full">Hide</button>
		</div>
	</div>
{/if}

{#if arcpayNotice}
	<div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
		<div
			use:focusInside
			class="w-full max-w-md border border-ink bg-ground p-6 text-ink"
			role="alertdialog"
			aria-modal="true"
			aria-label="Transaction notice"
			tabindex="-1"
		>
			<p class="mb-5 break-words text-lg">{arcpayNotice}</p>
			<button type="button" on:click={() => { arcpayNotice = null; }} class="{PRIMARY} w-full">Close</button>
			{#if arcpayNotice === walletBusyNotice}
				<button type="button" class="action mt-2" on:click={stopWaiting}>Stop waiting</button>
			{/if}
		</div>
	</div>
{/if}

{#if showImageModal}
	<ImageModal
		bind:showModal={showImageModal}
		imageUrl={token.metadata?.envoiMetadata?.avatar || imageUrl || ''}
		altText={tokenTitle(token, collection)}
	/>
{/if}

<style>
	.art {
		height: min(100vw, 72vh);
		height: min(100vw, 72dvh);
		padding: 0;
	}
	@media (min-width: 1024px) {
		.token-grid {
			display: grid;
			grid-template-columns: minmax(0, 1fr) 27rem;
		}
		/* The panel ends where the rest of the page does, and the water runs to the window's edge. */
		.side {
			padding-left: 2.5rem;
			padding-right: max(2rem, calc((100vw - 1440px) / 2 + 2rem));
		}
		.art {
			/* What the header leaves of the window. */
			height: max(26rem, calc(100vh - 4.25rem - 7px));
			height: max(26rem, calc(100dvh - 4.25rem - 7px));
			padding: 2rem;
		}
	}
	@media (min-width: 1500px) {
		.token-grid {
			grid-template-columns: minmax(0, 1fr) calc(27rem + (100vw - 1440px) / 2);
		}
	}
	.art.in-dialog {
		height: min(100vw, 26rem);
		padding: 0;
	}
</style>
