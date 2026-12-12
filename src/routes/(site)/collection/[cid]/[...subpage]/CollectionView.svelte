<script lang="ts">
	import type { PageData } from './$types';
    import type { Token, Collection, Metadata, Listing } from '$lib/data/types';
	import { goto } from '$app/navigation';
    import { browser } from '$app/environment';
    import { onDestroy } from 'svelte';
    import { algodIndexer } from '$lib/utils/algod';
    import { getEnvoiNames, resolveEnvoiToken } from '$lib/utils/envoi';
    import { selectedWallet } from "avm-wallet-svelte";
    import { getTokensWithPagination, getListingsWithPagination, getCollection, calculateTokenRanks } from '$lib/utils/mimir';
    import CollectionHeader from './components/CollectionHeader.svelte';
    import CollectionStats from './components/CollectionStats.svelte';
    import CollectionTabs from './components/CollectionTabs.svelte';
    import {
        appendTokenPage, isBurned, isPagedTab, keepLoadedListings, refreshTokenPages, tabCursor, tabFromSubpage,
        tabNames, tabPath, tokenFilters, tokenPages, type PagedTab
    } from '$lib/utils/collectionTabs';
    import { isActiveQuery, queryKey, createLatestGate, searchView } from '$lib/utils/tokenSearch';
    import type { SearchStatus } from '$lib/utils/tokenSearch';
    import { parseTokenNumberQuery, mergeTokenIdMatch, pinTokenFirst } from '$lib/utils/tokenNumberSearch';
    import { rankingViewTokens, isRankingLoadedFor, shouldStartRankingLoad, acceptRankingLoad } from '$lib/utils/rankingList';

    export let data: PageData;
    // One instance shows one collection (see +page.svelte), so this never changes, even after an await
    const contractId = data.contractId;
    let destroyed = false;
    // Clicks update the tab immediately. Committed navigations also cover Back and Forward.
    $: currentView = tabFromSubpage(data.subpage);
    $: rawCollectors = data.rawCollectors;
    
    $: tokens = data.tokens as Token[];
    $: collection = data.collection as Collection;
    let listings: Listing[] = data.listings;
    let listingsNextToken = data.listingsNextToken;
    let listingsExpanded = false;
    let listingsTab = data.subpage;
    const listingRequests = createLatestGate();
    $: refreshListings(data);

    // Keep appended listings and their cursor together
    function refreshListings(next: PageData) {
        const keep = keepLoadedListings(listingsExpanded, listingsTab, next.subpage);
        listingsTab = next.subpage;
        if (keep) return;
        // A page still loading continues the list this replaces
        listingRequests.begin();
        listings = next.listings;
        listingsNextToken = next.listingsNextToken;
        listingsExpanded = false;
    }
    let filteredTokens = [] as Token[];
    // The collection Ranking was loaded for, and the one whose full load is in flight;
    // each is null until then. Ranking counts as loaded once rankingLoadedFor is this collection.
    let rankingLoadedFor: string | null = null;
    let rankingLoadingFor: string | null = null;
    const collectionKey = contractId != null ? contractId.toString() : null;
    $: rankingLoaded = isRankingLoadedFor(rankingLoadedFor, collectionKey);
    // Token id the current search matched by number; the Tokens tab shows it first
    let pinnedTokenId: string | null = null;
    let displayCount = 10;
    const filters: Record<string, string> = { ...data.filters };
    let searchText = '';
    $: if (currentView) displayCount = 10;
    $: categories = data.categories;
    let tabSortDirections = {
        tokens: 'asc',
        forsale: 'asc',
        ranking: 'asc',
        transactions: 'desc',
        collectors: 'desc',
        burned: 'asc',
        mine: 'asc'
    } as Record<string, 'asc' | 'desc'>;
    $: sortDirection = tabSortDirections[currentView] || 'asc';
    let mintDate: string | null = null;
    let mintDateTime: string | null = null;

    // Creator Envoi metadata
    let creatorEnvoiMetadata: { url?: string; avatar?: string; location?: string; 'com.twitter'?: string; 'com.github'?: string; } | null = null;

    // Function to safely parse metadata string
    function parseMetadata(metadataStr: string | undefined): Metadata | null {
        if (!metadataStr) return null;
        try {
            return JSON.parse(metadataStr) as Metadata;
        } catch (e) {
            console.error('Error parsing metadata:', e);
            return null;
        }
    }

    // Parse the metadata once for the collection's first token
    $: firstTokenMetadata = collection?.firstToken?.metadata ? parseMetadata(collection.firstToken.metadata) : null;
    $: collectionDescription = data.collection?.highforgeData?.description || firstTokenMetadata?.description || '';

    // Fetch creator's Envoi metadata when collection changes (once)
    $: {
        if (collection?.creator && collection.creatorName?.endsWith('.voi') && !creatorEnvoiMetadata) {
            getEnvoiNames([collection.creator]).then(results => {
                if (destroyed) return;
                if (results.length > 0) {
                    creatorEnvoiMetadata = results[0].metadata;
                }
            });
        }
    }

    // Variables and reactive declarations
    $: forSaleCount = data.forSaleCount ?? 0;
    $: totalTokens = data.totalTokenCount ?? 0;
    $: burnedTokens = data.burnedTokenCount ?? 0;
    $: userTokenCount = data.userTokenCount ?? 0;

    // Define views for the view switcher
    $: views = [
        {id: 'tokens', name: tabNames.tokens, count: totalTokens, sortable: true},
        {id: 'forsale', name: tabNames.forsale, count: forSaleCount, sortable: true},
        {id: 'mine', name: tabNames.mine, count: userTokenCount, sortable: true},
        {id: 'ranking', name: tabNames.ranking, count: undefined, sortable: true},
        {id: 'transactions', name: tabNames.transactions, count: undefined, sortable: true},
        {id: 'collectors', name: tabNames.collectors, count: rawCollectors.length, sortable: true},
        {id: 'burned', name: tabNames.burned, count: burnedTokens, sortable: true},
        {id: 'analytics', name: tabNames.analytics, count: undefined, sortable: false},
        {id: 'feed', name: tabNames.feed, count: undefined, sortable: true},
    ];

    function setView(viewId: string) {
        const tab = tabFromSubpage(viewId);
        if (currentView === tab) return;
        currentView = tab;
        void goto(tabPath(contractId, tab), { noScroll: true, keepFocus: true });
    }

    // Each list owns its cursor. A response can only advance the tab and query that requested it.
    const canCache = () => !destroyed;
    let firstPage = { tokens: data.tokens, nextToken: data.initialNextToken };
    let pages = tokenPages<Token>(firstPage);
    let pageKeys: Partial<Record<PagedTab, string>> = { tokens: queryKey('', {}) };
    const requests = { tokens: createLatestGate(), mine: createLatestGate(), burned: createLatestGate() };
    const status: Record<PagedTab, SearchStatus> = { tokens: 'idle', mine: 'idle', burned: 'idle' };
    // The exact number lookup is collection-wide, so changing tabs can reuse it.
    let numberLookup: { key: string; result: Promise<{ tokens: Token[] }> } | undefined;
    let previousTab: string | undefined;
    $: refreshTokens(data);

    function refreshTokens(next: PageData) {
        const first = { tokens: next.tokens, nextToken: next.initialNextToken };
        const result = refreshTokenPages(previousTab, next.subpage, pages, pageKeys, first);
        previousTab = next.subpage;
        if (!result.refreshed) return;

        // Discard in-flight responses even for tabs that won't search again until opened.
        for (const tab of ['tokens', 'mine', 'burned'] as const) {
            requests[tab].begin();
            status[tab] = 'idle';
        }
        numberLookup = undefined;
        firstPage = first;
        pages = result.pages;
        pageKeys = result.pageKeys;
    }

    let loadingListings = false;
    $: nextToken = tabCursor(currentView, pages, listingsNextToken);
    // Until its full list has loaded, Ranking shows and searches the All Tokens list
    $: listTab = currentView === 'ranking' && !rankingLoaded ? 'tokens' : currentView;
    $: searchStatus = isPagedTab(listTab) ? status[listTab] : 'loaded';
    $: loading = currentView === 'forsale' ? loadingListings : searchStatus === 'loading';
    $: queryActive = isActiveQuery(searchText, filters);
    $: key = queryKey(searchText, filters);
    $: owner = $selectedWallet?.address;

    // Ranking filters its full list locally once loaded. Mine also depends on the watched address.
    $: if (browser && isPagedTab(listTab) && (listTab !== 'mine' || owner)) {
        const pageKey = listTab === 'mine' ? `${owner}:${key}` : key;
        if (pageKeys[listTab] !== pageKey) {
            pageKeys[listTab] = pageKey;
            runSearch(listTab);
        }
    }

    async function runSearch(tab: PagedTab) {
        const ticket = requests[tab].begin();
        displayCount = 10;
        if (tab === 'tokens' && !isActiveQuery(searchText, filters)) {
            pages.tokens = firstPage;
            pinnedTokenId = null;
            status.tokens = 'idle';
            return;
        }

        status[tab] = 'loading';
        pages[tab] = { tokens: [], nextToken: null };
        const metadataProperties = createMetadataFilters(filters);
        const tokenNumber = parseTokenNumberQuery(searchText);
        const params = { contractId, fetch, metadataProperties, throwOnError: true, canCache };

        try {
            if (tokenNumber !== null && numberLookup?.key !== key) {
                numberLookup = {
                    key,
                    result: getTokensWithPagination({ ...params, tokenId: String(tokenNumber), limit: 1 })
                };
            }
            const [response, idResponse] = await Promise.all([
                getTokensWithPagination({
                    ...params,
                    ...tokenFilters(tab, owner),
                    limit: 50,
                    metadataSearch: searchText || undefined
                }),
                tokenNumber === null ? null : numberLookup?.result
            ]);
            if (destroyed || !requests[tab].isLatest(ticket)) return;

            const merged = mergeTokenIdMatch(idResponse?.tokens ?? [], response.tokens, tokenNumber);
            pages[tab] = { tokens: merged, nextToken: response.nextToken };
            if (tab === 'tokens') {
                pinnedTokenId = tokenNumber !== null && merged[0]?.tokenId === String(tokenNumber)
                    ? String(tokenNumber)
                    : null;
            }
            status[tab] = 'loaded';
        } catch (error) {
            if (destroyed || !requests[tab].isLatest(ticket)) return;
            console.error('Error loading collection tokens:', error);
            numberLookup = undefined;
            status[tab] = 'error';
        }
    }

    function clearSearchAndFilters() {
        setSearchTextAndLoad('');
        Object.keys(filters).forEach((key) => setFilterAndLoad(key, ''));
    }

    function retrySearch() {
        if (isPagedTab(listTab)) runSearch(listTab);
    }

    // Helper function for sorting tokens
    function sortTokens(tokensToSort: Token[], direction: 'asc' | 'desc'): Token[] {
        if (!views.find(t => t.id === currentView)?.sortable) {
            return tokensToSort;
        }

        return [...tokensToSort].sort((a: Token, b: Token) => {
            if (currentView === 'ranking') {
                if (a.rank === undefined || a.rank === null) return 1;
                if (b.rank === undefined || b.rank === null) return -1;
                return direction === 'asc' ? a.rank - b.rank : b.rank - a.rank;
            }
            else if (currentView === 'forsale') {
                const aPrice = a.marketData?.price ?? Number.MAX_VALUE;
                const bPrice = b.marketData?.price ?? Number.MAX_VALUE;
                // Handle potential null/undefined prices during sort
                if (aPrice === Number.MAX_VALUE && bPrice === Number.MAX_VALUE) return 0;
                if (aPrice === Number.MAX_VALUE) return 1;
                if (bPrice === Number.MAX_VALUE) return -1;
                return direction === 'asc' ? aPrice - bPrice : bPrice - aPrice;
            } else { // Default sort by tokenId
                const aId = Number(a.tokenId) || 0;
                const bId = Number(b.tokenId) || 0;
                return direction === 'asc' ? aId - bId : bId - aId;
            }
        });
    }

    // Consolidated reactive block to handle all tab views
    $: {
        let tokensToDisplay: Token[] = []; // Initialize default

        if (currentView === 'forsale') {
            // 'forsale' uses the listings array
            const filteredListings = listings.filter(l => l.delete === null && l.price > 0);
            tokensToDisplay = filteredListings.map(l => {
                if (!l.token) return null; 
                return { 
                    ...(l.token as any),
                    marketData: l,
                    contractId: l.collectionId,
                    tokenId: l.tokenId,
                    rank: null
                } as Token;
            }).filter(t => t !== null) as Token[];
        } else if (currentView === 'ranking') {
            tokensToDisplay = rankingViewTokens({
                rankingLoadedFor,
                collectionId: collectionKey,
                rankingTokens: pages.ranking.tokens,
                sharedTokens: pages.tokens.tokens,
                searchText,
                filters
            });
        } else if (currentView === 'mine' && owner) {
            tokensToDisplay = pages.mine.tokens.filter(t => t.owner === owner);
        } else if (currentView === 'burned') {
            tokensToDisplay = pages.burned.tokens.filter(t => isBurned(t.isBurned));
        } else if (currentView === 'tokens') {
            tokensToDisplay = pages.tokens.tokens;
        }

        // Apply sorting and assign final result to filteredTokens; a token found by its number stays first
        const sorted = sortTokens(tokensToDisplay, sortDirection);
        filteredTokens = currentView === 'tokens' && queryActive ? pinTokenFirst(sorted, pinnedTokenId) : sorted;
    }

    // Separate reactive declaration for background ranking calculation
    // This runs independently and doesn't trigger the main reactive declaration
    // (It does not read rankingLoadingFor: a failed load clears that, and must not retry at once.
    // loadAllTokensForRanking checks it, so a second trigger while a load runs does nothing.)
    $: if (currentView === 'ranking' && collectionKey && !rankingLoaded) {
        // Use setTimeout to break the reactive cycle
        setTimeout(() => {
            if (!destroyed) loadAllTokensForRanking();
        }, 0);
    }

    onDestroy(() => {
        destroyed = true;
    });

    async function showMore() {
        if (loading) return;
        const tab = currentView;
        const cursor = nextToken;
        if (cursor && isPagedTab(tab)) {
            const ticket = requests[tab].begin();
            status[tab] = 'loading';
            try {
                const response = await getTokensWithPagination({
                    contractId,
                    canCache,
                    fetch,
                    limit: 50,
                    nextToken: cursor,
                    metadataSearch: searchText || undefined,
                    metadataProperties: createMetadataFilters(filters),
                    ...tokenFilters(tab, owner)
                });
                if (destroyed || !requests[tab].isLatest(ticket)) return;
                pages[tab] = appendTokenPage(pages[tab], response);
            } finally {
                if (!destroyed && requests[tab].isLatest(ticket)) status[tab] = 'loaded';
            }
        } else if (cursor && tab === 'forsale') {
            const ticket = listingRequests.begin();
            loadingListings = true;
            try {
                const response = await getListingsWithPagination({
                    collectionId: contractId,
                    active: true,
                    includes: 'token,collection',
                    fetch,
                    limit: 50,
                    nextToken: cursor
                });
                if (destroyed || !listingRequests.isLatest(ticket)) return;
                const added = response.listings.filter(l =>
                    !listings.some(existing => existing.transactionId === l.transactionId)
                );
                listings = [...listings, ...added];
                listingsNextToken = response.nextToken;
                listingsExpanded = true;
            } finally {
                if (!destroyed) loadingListings = false;
            }
        }
        if (currentView === tab) displayCount += 10;
    }

    // Function to get mint date from round - only called once
    async function getMintDate() {
        if (!mintDate && collection?.mintRound) {
            try {
                const roundInfo = await algodIndexer.lookupBlock(collection.mintRound).do();
                if (destroyed) return;
                const timestamp = roundInfo.timestamp;
                const date = new Date(timestamp * 1000);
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
                mintDate = null;
                mintDateTime = null;
            }
        }
    }

    function openExplorer(round: number) {
        window.open(`https://explorer.voi.network/explorer/block/${round}`, '_blank');
    }

    // Call getMintDate when collection changes - but only once
    $: {
        if (collection?.mintRound && !mintDate) {
            getMintDate();
        }
    }

    // Add these reactive declarations after the other reactive declarations in the script section
    $: totalMinted = collection?.globalState?.find((gs) => gs.key === 'totalMinted')?.value ? Number(collection.globalState.find((gs) => gs.key === 'totalMinted')?.value) : 0;
    $: maxSupply = collection?.globalState?.find((gs) => gs.key === 'maxSupply')?.value ? Number(collection.globalState.find((gs) => gs.key === 'maxSupply')?.value) : 0;
    $: launchStart = collection?.globalState?.find((gs) => gs.key === 'launchStart')?.value ? Number(collection.globalState.find((gs) => gs.key === 'launchStart')?.value) : 0;
    $: launchEnd = collection?.globalState?.find((gs) => gs.key === 'launchEnd')?.value ? Number(collection.globalState.find((gs) => gs.key === 'launchEnd')?.value) : 0;
    $: currentTime = Math.floor(Date.now() / 1000);
    $: isMinting = maxSupply > 0 && totalMinted < maxSupply && (launchStart === 0 || currentTime >= launchStart) && (launchEnd === 0 || currentTime <= launchEnd);
    $: mintProgress = maxSupply > 0 ? (totalMinted / maxSupply * 100).toFixed(1) : '0';

    // Add mint price calculations
    $: publicPrice = collection?.globalState?.find((gs) => gs.key === 'price')?.value ? Number(collection.globalState.find((gs) => gs.key === 'price')?.value) / Math.pow(10, 6) : null;
    $: wlPrice = collection?.globalState?.find((gs) => gs.key === 'wlPrice')?.value ? Number(collection.globalState.find((gs) => gs.key === 'wlPrice')?.value) / Math.pow(10, 6) : null;
    $: currentPrice = currentTime < launchStart && currentTime >= launchStart ? wlPrice : publicPrice;
    $: wlLaunchStart = collection?.globalState?.find((gs) => gs.key === 'wlLaunchStart')?.value ? Number(collection.globalState.find((gs) => gs.key === 'wlLaunchStart')?.value) : 0;

    // Function to format dates consistently
    function formatDateTime(timestamp: number) {
        if (!timestamp) return null;
        return new Date(timestamp * 1000).toLocaleString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: 'numeric',
            minute: 'numeric',
            hour12: true,
            timeZoneName: 'short'
        });
    }

    // Create a helper function to handle filter values
    function createMetadataFilters(currentFilters: Record<string, string>): Record<string, string> {
        const metadataProperties: Record<string, string> = {};
        
        if (Object.values(currentFilters).some(v => v !== '')) {
            Object.entries(currentFilters).forEach(([key, value]) => {
                if (value !== '') {
                    metadataProperties[key] = String(value);
                }
            });
        }
        
        return metadataProperties;
    }

    // Function to resolve Envoi names for tokens - only used when explicitly needed
    async function resolveEnvoiTokens(tokens: any[], pendingTokenIds: string[]): Promise<any[]> {
        if (!tokens || tokens.length === 0) return [];
        
        const tokenIds = tokens.map(token => token.tokenId);
        try {
            const envoiResults = await resolveEnvoiToken(tokenIds);
            
            if (destroyed || envoiResults.length === 0) {
                return tokens;
            }
            
            // Create a new array with updated tokens
            const updatedTokens = tokens.map(token => {
                if (token.contractId === 797609 && pendingTokenIds.includes(token.tokenId)) {
                    const envoiData = envoiResults.find(result => result.token_id === token.tokenId);
                    if (envoiData && token.metadata) {
                        return {
                            ...token,
                            metadata: {
                                ...token.metadata,
                                name: token.metadata.name || '',
                                envoiName: envoiData.name,
                                envoiMetadata: envoiData.metadata
                            }
                        };
                    }
                }
                return token;
            });
            
            return updatedTokens;
        } catch (error) {
            console.error("Error resolving Envoi names:", error);
            return tokens;
        }
    }

    // Update the setFilter function to use API filtering
    function setFilterAndLoad(trait: string, value: string) {
        filters[trait] = value;
    }

    // Update the setSearchText function to use API filtering
    function setSearchTextAndLoad(value: string) {
        searchText = value;
    }

    function setSortDirection(dir: 'asc' | 'desc') {
        tabSortDirections[currentView] = dir;
    }

    $: searchState = searchView({
        active: queryActive,
        status: searchStatus,
        count: filteredTokens.length
    });

    let isMobile = false;
    if (typeof window !== 'undefined') {
        isMobile = window.innerWidth < 768;
    }

    // Dedicated function to load all tokens for ranking calculation (background process)
    async function loadAllTokensForRanking() {
        // The trigger can fire again before a load finishes; one load per collection at a time
        if (!shouldStartRankingLoad({ view: currentView, collectionId: collectionKey, loadedFor: rankingLoadedFor, loadingFor: rankingLoadingFor })) return;
        const id = collectionKey as string;
        rankingLoadingFor = id;
        
        // Don't set loading to true for this background process
        // We want the UI to remain responsive while loading all tokens
        
        try {
            // Load all tokens for the collection to calculate rankings
            const allTokens: Token[] = [];
            let currentNextToken: string | null = null;
            
            do {
                const response = await getTokensWithPagination({
                    contractId: id,
                    canCache,
                    fetch,
                    limit: 100, // Use larger limit to reduce API calls
                    nextToken: currentNextToken || undefined
                });
                
                if (destroyed) return;
                allTokens.push(...response.tokens);
                currentNextToken = response.nextToken;
            } while (currentNextToken);
            
            // Now calculate rankings for all tokens
            if (allTokens.length > 0) {
                // Get collection metadata to check for trait counts
                const collection = await getCollection({ contractId: Number(id), fetch });
                if (destroyed) return;
                
                if (collection?.metadata) {
                    try {
                        const collectionData = typeof collection.metadata === 'string'
                            ? JSON.parse(collection.metadata)
                            : collection.metadata;
                        
                        if (collectionData?.traitCount) {
                            // Calculate rarity scores and ranks
                            calculateTokenRanks(allTokens, collectionData.traitCount);
                        }
                    } catch (error) {
                        console.error('Error calculating token ranks:', error);
                    }
                }
            }
            
            // Keep the list only if it is for the collection this view shows
            if (!acceptRankingLoad({ requestedFor: id, collectionId: collectionKey })) return;
            pages.ranking = { tokens: allTokens, nextToken: null };
            rankingLoadedFor = id;
        } catch (error) {
            console.error('Error loading all tokens for ranking:', error);
        } finally {
            if (!destroyed && rankingLoadingFor === id) rankingLoadingFor = null;
        }
    }
</script>

{#if collection}
<CollectionHeader
  {collection}
  {collectionDescription}
  {creatorEnvoiMetadata}
/>
<CollectionStats
  isMinting={isMinting}
  totalMinted={totalMinted}
  maxSupply={maxSupply}
  mintProgress={mintProgress}
  launchEnd={launchEnd}
  floor={data.floor}
  ceiling={data.ceiling}
  totalTokenCount={data.totalTokenCount}
  burnedTokenCount={data.burnedTokenCount}
  onSubpageChange={setView}
  tabSortDirections={tabSortDirections}
  collection={collection}
  mintDate={mintDate}
  mintDateTime={mintDateTime}
  openExplorer={openExplorer}
  wlLaunchStart={wlLaunchStart}
  wlPrice={wlPrice}
  launchStart={launchStart}
  publicPrice={publicPrice}
  formatDateTime={formatDateTime}
  uniqueCollectors={rawCollectors.length}
/>

<!-- Main content area with modern design -->
<div class="max-w-7xl mx-auto px-1 sm:px-2 lg:px-4 py-6 pb-20">
  <CollectionTabs
    views={views}
    {currentView}
    setView={setView}
    {sortDirection}
    {filteredTokens}
    {displayCount}
    {loading}
    {searchText}
    setSearchText={setSearchTextAndLoad}
    {filters}
    setFilter={setFilterAndLoad}
    setSortDirection={setSortDirection}
    {categories}
    {isMobile}
    {tokens}
    {collection}
    {contractId}
    {rawCollectors}
    onLoadMore={showMore}
    {nextToken}
    tabDataLoaded={{ ranking: rankingLoaded }}
    {searchState}
    onClearSearch={clearSearchAndFilters}
    onRetrySearch={retrySearch}
  />
</div>

{:else}
    <div class="w-full flex justify-center items-center h-screen">
        <div class="text-xl font-bold">Unable to locate collection: {contractId}</div>
    </div>
{/if}

<style>
</style>