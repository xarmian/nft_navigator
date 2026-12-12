<script lang="ts">
	import { withEachKeys } from '$lib/utils/eachKeys';
    import type { PageData } from './$types';
    import { filters, collectionSort as sort } from '../../../stores/collection';
    import type { Collection } from '$lib/data/types';
	import { onMount } from 'svelte';
	import MultiCollectionView from '$lib/component/ui/MultiCollectionView.svelte';
    import { fade, fly } from 'svelte/transition';
    import LoadingSpinner from '$lib/component/ui/LoadingSpinner.svelte';
    import { selectedWallet } from "avm-wallet-svelte";
    import { getTokens } from "$lib/utils/indexer";
    import { requestWalletPicker } from "../../../stores/walletPicker";
    import { mineTabView, createWalletRequestGuard } from "$lib/utils/walletCollections";
    import type { WalletQueryStatus } from "$lib/utils/walletCollections";
    
    export let data: PageData;
    let collections: Collection[] = data.collections;
    let filterCollections: Collection[] = [];
    let displayCount = 0;
    let cardsPerLoad = 0;
    let textFilter = '';
    let isMounted = false;
    let activeTab = 'all';
    let isLoading = false;
    let wallet: any = null;
    let userCollections: Collection[] = [];
    let userCollectionsStatus: WalletQueryStatus = 'idle';
    const walletRequests = createWalletRequestGuard();

    // Load the collections the given wallet holds tokens in; a response for an older
    // request or a wallet that is no longer selected is ignored
    async function loadUserCollections(address: string) {
        const ticket = walletRequests.begin(address);
        userCollections = [];
        userCollectionsStatus = 'loading';
        try {
            const userTokens = await getTokens({ owner: address, fetch, throwOnError: true });
            if (!walletRequests.accepts(ticket, wallet?.address ?? null)) return;
            userCollections = collections.filter((collection) => {
                return userTokens.some((token) => token.contractId == collection.contractId);
            });
            userCollectionsStatus = 'loaded';
        } catch (error) {
            if (!walletRequests.accepts(ticket, wallet?.address ?? null)) return;
            console.error('Error loading wallet collections:', error);
            userCollectionsStatus = 'error';
        }
    }

    function retryUserCollections() {
        if (wallet?.address) loadUserCollections(wallet.address);
    }

    // Subscribe to wallet changes
    selectedWallet.subscribe((value) => {
        const previousAddress = wallet?.address ?? null;
        wallet = value;
        if (wallet?.address) {
            if (wallet.address !== previousAddress || userCollectionsStatus === 'idle') {
                loadUserCollections(wallet.address);
            }
        } else {
            // Disconnected: drop any request still in flight
            walletRequests.begin(null);
            userCollections = [];
            userCollectionsStatus = 'idle';
        }
    });

    $: mineView = mineTabView({ hasWallet: !!wallet, status: userCollectionsStatus, count: userCollections.length });

    onMount(async () => {
        isMounted = true;

        // get viewport height
        const viewHeight = Math.max(document.documentElement.clientHeight || 0, window.innerHeight || 0);
        const viewWidth = Math.max(document.documentElement.clientWidth || 0, window.innerWidth || 0);
        displayCount = Math.ceil(viewHeight / 352) * Math.floor(viewWidth / 240) + 2;
        cardsPerLoad = displayCount;
    });

    $: {
        if (isMounted) {
            if (activeTab === 'mine') {
                filterCollections = userCollections;
            } else if ($filters.mintable) {
                filterCollections = collections.filter((c: Collection) => {
                    if (c.globalState) {
                        const launchStart = Number(c.globalState.find((gs) => gs.key === 'launchStart')?.value);
                        const launchEnd = Number(c.globalState.find((gs) => gs.key === 'launchEnd')?.value);
                        const totalMinted = Number(c.globalState.find((gs) => gs.key === 'totalMinted')?.value);
                        const maxSupply = Number(c.globalState.find((gs) => gs.key === 'maxSupply')?.value);

                        const currentTime = Math.floor(Date.now() / 1000);
                        return (launchStart === 0 || currentTime >= launchStart) && (launchEnd === 0 || currentTime <= launchEnd) && totalMinted < maxSupply;
                    }
                    return false;
                });
            } else {
                filterCollections = collections;
            }

            filterCollections = filterCollections.filter((c: Collection) => {
                try {
                    if (c.highforgeData) {
                        return c.highforgeData.title.toLowerCase().includes(textFilter.toLowerCase());
                    }
                    return JSON.parse(c.firstToken?.metadata??"{}")?.name?.toLowerCase().includes(textFilter.toLowerCase());
                } catch (e) {
                    return {};
                }
            });

            // apply sort.by and sort.direction to filterCollections
            if ($sort.by === 'Randomize') {
                filterCollections = filterCollections.sort(() => Math.random() - 0.5);
            }
            else {
                if ($sort.by === 'Name') {
                    filterCollections = filterCollections.sort((a: Collection, b: Collection) => {
                        return JSON.parse(a.firstToken?.metadata??"{}")?.name.localeCompare(JSON.parse(b.firstToken?.metadata??"{}")?.name);
                    });
                } else if ($sort.by === 'Mint') {
                    filterCollections = filterCollections.sort((a: Collection, b: Collection) => {
                        return a.mintRound - b.mintRound;
                    });
                } else if ($sort.by === 'Popularity') {
                    filterCollections = filterCollections.sort((a: Collection, b: Collection) => {
                        return (a.popularity??0) - (b.popularity??0);
                    });
                }

                if ($sort.direction === 'Descending') {
                    filterCollections = filterCollections.reverse();
                }
            }
            // displayCount = ($userPreferences.cleanGridView) ? 24 : 12;
        }
    }

    function showMore() {
        isLoading = true;
        setTimeout(() => {
            displayCount += cardsPerLoad;
            isLoading = false;
        }, 500); // Simulate loading delay
    }

    function handleCollectionClick() {
        isLoading = true;
        // Simulate navigation delay
        setTimeout(() => {
            isLoading = false;
        }, 500);
    }

    let inputElement: HTMLInputElement;

</script>
<div class="container mx-auto px-4 py-8">
        <!-- Main Controls -->
        <div class="flex flex-col lg:flex-row lg:justify-between lg:items-center gap-3 lg:gap-4 md:mb-8">
            <div class="grid grid-cols-3 gap-2 w-full md:flex md:w-auto md:gap-4">
                <button
                    class="{activeTab === 'all' ? 'bg-gradient-to-r from-blue-500 to-blue-600 text-white' : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700'} min-w-0 px-2 py-2 md:px-6 md:py-2.5 rounded-xl shadow-sm transition duration-300 font-medium flex flex-col md:flex-row items-center gap-1 md:gap-2"
                    on:click={() => { activeTab = 'all'; $filters.mintable = false; }}
                >
                    <i class="fas fa-th"></i>
                    <span class="text-sm md:text-base text-center leading-tight break-words">All Collections</span>
                </button>
                <button
                    class="{activeTab === 'mintable' ? 'bg-gradient-to-r from-green-500 to-green-600 text-white' : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700'} min-w-0 px-2 py-2 md:px-6 md:py-2.5 rounded-xl shadow-sm transition duration-300 font-medium flex flex-col md:flex-row items-center gap-1 md:gap-2"
                    on:click={() => { activeTab = 'mintable'; $filters.mintable = true; }}
                >
                    <i class="fas fa-fire"></i>
                    <span class="text-sm md:text-base text-center leading-tight break-words">Mintable</span>
                </button>
                <button
                    class="{activeTab === 'mine' ? 'bg-gradient-to-r from-purple-500 to-purple-600 text-white' : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700'} min-w-0 px-2 py-2 md:px-6 md:py-2.5 rounded-xl shadow-sm transition duration-300 font-medium flex flex-col md:flex-row items-center gap-1 md:gap-2"
                    on:click={() => { activeTab = 'mine'; $filters.mintable = false; }}
                >
                    <i class="fas fa-user"></i>
                    <span class="text-sm md:text-base text-center leading-tight break-words">Mine</span>
                </button>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full lg:w-auto">
                <label class="flex items-center gap-2 min-w-0">
                    <span class="text-sm font-medium text-gray-700 dark:text-gray-300 whitespace-nowrap">Sort by</span>
                    <select bind:value={$sort.by} class="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white text-sm py-2.5 px-3 w-full min-w-0">
                        <option value="Popularity">Popularity</option>
                        <option value="Mint">Mint Date</option>
                        <option value="Name">Name</option>
                        <option value="Randomize">Randomize</option>
                    </select>
                </label>
                <label class="flex items-center gap-2 min-w-0">
                    <span class="text-sm font-medium text-gray-700 dark:text-gray-300 whitespace-nowrap">Order</span>
                    <select bind:value={$sort.direction} class="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white text-sm py-2.5 px-3 w-full min-w-0">
                        <option value="Descending">Descending</option>
                        <option value="Ascending">Ascending</option>
                    </select>
                </label>
            </div>
        </div>

        <!-- Search Bar -->
        <div class="relative mb-8 mt-2 md:mt-0">
            <div class="relative">
                <input
                    type="text"
                    placeholder="Search collections..."
                    bind:value={textFilter}
                    bind:this={inputElement}
                    class="w-full p-4 pl-12 border border-gray-200 dark:border-gray-700 rounded-xl bg-white dark:bg-gray-800 text-gray-900 dark:text-white shadow-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent transition duration-300"
                />
                <i class="fas fa-search absolute left-4 top-1/2 transform -translate-y-1/2 text-gray-400"></i>
                {#if textFilter}
                    <button
                        class="absolute right-4 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
                        on:click={() => { textFilter = ''; inputElement.focus(); }}
                        aria-label="Clear search"
                    >
                        <i class="fas fa-times"></i>
                    </button>
                {/if}
            </div>
        </div>

        <!-- Empty State -->
        {#if isMounted && activeTab === 'mine' && mineView === 'connect'}
            <div class="text-center py-16 px-4 bg-white dark:bg-gray-800 rounded-xl shadow-sm">
                <h2 class="text-lg font-semibold text-gray-700 dark:text-gray-200 mb-4">Connect a wallet or watch an address to see your collections.</h2>
                <button
                    type="button"
                    class="bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 text-white px-6 py-2.5 rounded-xl shadow-sm transition duration-300 font-medium"
                    on:click|stopPropagation={requestWalletPicker}
                >
                    Connect wallet
                </button>
            </div>
        {:else if isMounted && activeTab === 'mine' && mineView === 'loading'}
            <div class="flex justify-center items-center py-16 px-4 bg-white dark:bg-gray-800 rounded-xl shadow-sm" role="status" aria-label="Loading your collections">
                <LoadingSpinner />
            </div>
        {:else if isMounted && activeTab === 'mine' && mineView === 'error'}
            <div class="text-center py-16 px-4 bg-white dark:bg-gray-800 rounded-xl shadow-sm">
                <div class="text-gray-700 dark:text-gray-300 mb-4">Could not load this wallet's collections.</div>
                <button
                    type="button"
                    class="bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 text-white px-6 py-2.5 rounded-xl shadow-sm transition duration-300 font-medium"
                    on:click={retryUserCollections}
                >
                    Retry
                </button>
            </div>
        {:else if isMounted && activeTab === 'mine' && mineView === 'empty'}
            <div class="text-center py-16 px-4 bg-white dark:bg-gray-800 rounded-xl shadow-sm">
                <div class="text-gray-500 dark:text-gray-400">No collections found for this wallet.</div>
            </div>
        {:else if isMounted && filterCollections.length == 0}
            <div class="text-center py-16 bg-white dark:bg-gray-800 rounded-xl shadow-sm">
                <div class="text-gray-500 dark:text-gray-400 mb-4">Nothing to see here. Check back soon.</div>
                <div class="w-full h-64 relative overflow-hidden rounded-lg">
                    <svg width="100%" height="100%" viewBox="0 0 400 200" xmlns="http://www.w3.org/2000/svg">
                        <!-- Stars with animation -->
                        <g id="stars">
                            {#each Array(20) as _, i}
                                <circle 
                                    cx={Math.random() * 400} 
                                    cy={Math.random() * 200} 
                                    r="1" 
                                    fill="white" 
                                    opacity={Math.random()}
                                >
                                    <animate
                                        attributeName="opacity"
                                        values="0;1;0"
                                        dur={2 + Math.random() * 3 + "s"}
                                        repeatCount="indefinite"
                                    />
                                </circle>
                            {/each}
                        </g>

                        <!-- Spaceship with improved animation -->
                        <g id="spaceship">
                            <animateTransform
                                attributeName="transform"
                                type="translate"
                                from="-50 100"
                                to="450 100"
                                dur="8s"
                                repeatCount="indefinite"
                            />
                            <path d="M200 140 L180 180 L220 180 Z" fill="#808080" />
                            <rect x="190" y="100" width="20" height="50" fill="#A0A0A0" />
                            <circle cx="200" cy="90" r="20" fill="#C0C0C0" />
                            
                            <!-- Flame with animation -->
                            <path id="flame" d="M195 180 Q200 190 205 180 L200 200 Z" fill="orange">
                                <animate
                                    attributeName="opacity"
                                    values="1;0.5;1"
                                    dur="0.3s"
                                    repeatCount="indefinite"
                                />
                            </path>
                        </g>
                    </svg>
                </div>
            </div>
        {/if}

        <!-- Collections Grid -->
        <div class="flex flex-wrap gap-4 justify-center">
            {#if isMounted}
                {#each withEachKeys(filterCollections.slice(0, displayCount), (c) => c.contractId) as { item: collection, key } (key)}
                    <div in:fade={{ duration: 300, delay: 100 }}>
                        <MultiCollectionView viewType="grid" collections={[collection]} on:click={handleCollectionClick} />
                    </div>
                {/each}
            {/if}
        </div>

        <!-- Loading Overlay -->
        {#if isLoading}
            <div class="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50" transition:fade={{ duration: 200 }}>
                <div in:fly="{{ y: 50, duration: 300 }}" out:fade="{{ duration: 200 }}" class="bg-white dark:bg-gray-800 rounded-xl p-6 shadow-xl">
                    <LoadingSpinner />
                </div>
            </div>
        {/if}

        <!-- Load More Button -->
        {#if filterCollections.length > displayCount}
            <div class="text-center mt-12">
                <button
                    class="bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 text-white px-8 py-3 rounded-xl shadow-lg hover:shadow-xl transition duration-300 flex items-center gap-2 mx-auto"
                    on:click={showMore}
                >
                    <i class="fas fa-plus"></i>
                    Load More Collections
                </button>
            </div>
        {/if}
</div>