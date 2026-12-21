<script lang="ts">
	/*
        A Svelte component containing an input field and submit button.

        When text is entered into the input field, if the text contains a period, a search is performed to look for an NFDomain. If an NFDomain match is found, a listing of unverified addresses attached to that NFDomain is shown below the input box as an "autocomplete", and a user is able to select one of the addresses.

        IF the user selects one of the addresses from the NFDomain, enters a full wallet address and presses enter, or clicks the submit button THEN open the page /wallet/[ADDRESS] where [ADDRESS] is the selected address in the input component.

        Things to utilize:
        Tailwind for styling

        Requirements:
        Both light and dark mode compatible
    */

	import { getAddressesForNFD } from '$lib/utils/nfd';
	import { toast } from '@zerodevx/svelte-toast';
	import { onMount, onDestroy } from 'svelte';
	import { connectedWallets, selectedWallet } from '$lib/wallet';
    import { searchEnvoi, type EnvoiSearchResult } from '$lib/utils/envoi';

	let searchText = '';
	/**
	 * @type {string | any[]}
	 */
	let addressList: string[] = [];
    let filteredWallets: EnvoiSearchResult[] = [];
	let selectedAddressIndex = -1;
	let windowDefined = false;
    let componentElement: any;
    let inputElement: HTMLInputElement;
    let isOpen = false;
    export let onSubmit: (addr: string) => void = () => {};
    export let onChange: (addr: string) => void = () => {};
    export let loadPreviousValue: boolean = false;
    export let showSubmitButton: boolean = true;
    export let onPasteAddresses: (addresses: string[]) => void = () => {};
    export let autoFocus: boolean = false;
    export let value: string = '';

    function init(el: HTMLInputElement) {
        inputElement = el;
        if (autoFocus) {
            el.focus();
        }
    }

	// Function to handle text input changes
	async function handleInput(event: Event) {
        const target = event.target as HTMLInputElement;
        searchText = target.value;
        onChange(searchText);
        filteredWallets = [];
        addressList = [];

		if (searchText.includes('.algo')) {
			const addresses = await getAddressesForNFD(searchText);
            addressList = addresses;
		}
        else if (searchText.length == 58) {
            filteredWallets = [{ address: searchText, name: searchText, metadata: {} }];
        }
        else if (searchText.length >= 2) {
            const results = await searchEnvoi(searchText);
            filteredWallets = results;
        }
    }

	// Function to handle address selection or submit
	function handleSubmit(addr?: string) {
        if (loadPreviousValue) {
            localStorage.setItem('searchText', searchText);
        }

        if (selectedAddressIndex >= 0) {
            if (selectedAddressIndex < addressList.length) {
                addr = addressList[selectedAddressIndex];
            } else if (filteredWallets.length > 0) {
                addr = filteredWallets[selectedAddressIndex - addressList.length].address;
            }
        }

        if (!addr && searchText.length != 58) {
            if (addressList.length == 0 && filteredWallets.length == 0) {
                toast.push('Invalid address');
            }
            else {
                toast.push('Please select an address');
            }
            return;
        }

        if (searchText.length == 0 && addr) {
            searchText = addr;
        }

        searchText = addr ?? searchText;
        onSubmit(addr ?? searchText);
        addressList = [];
        filteredWallets = [];
        isOpen = false;
	}

    function handleClickOutside(event: MouseEvent) {
        if (!componentElement.contains(event.target)) {
            addressList = [];
            filteredWallets = [];
            isOpen = false;
        }
    }

    function handleClick() {
        if (document.activeElement !== inputElement) return;
        isOpen = true;
        if (searchText.length == 0) {
            addressList = [...new Set($connectedWallets.map((wallet) => wallet.address))];
            filteredWallets = [];
        }
        else {
            selectedAddressIndex = -1;
            onChange(searchText);
            filteredWallets = [];
            addressList = [];
            if (searchText.includes('.algo')) {
                getAddressesForNFD(searchText).then(addresses => {
                    addressList = addresses;
                });
            }
            else if (searchText.length == 58) {
                filteredWallets = [{ address: searchText, name: searchText, metadata: {} }];
            }
            else if (searchText.length >= 2) {
                searchEnvoi(searchText).then(results => {
                    filteredWallets = results;
                });
            }
        }
    }

    function handleKeydown(event: KeyboardEvent) {
        if (document.activeElement !== inputElement) return;
        
        const totalResults = addressList.length + filteredWallets.length;
        
        if (event.key === 'Escape') {
            addressList = [];
            filteredWallets = [];
            selectedAddressIndex = -1;
            isOpen = false;
        } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            if (searchText && totalResults === 0) {
                handleInput(event);
            } else {
                selectedAddressIndex = event.key === 'ArrowUp'
                    ? Math.max(0, selectedAddressIndex - 1)
                    : Math.min(totalResults - 1, selectedAddressIndex + 1);
            }
            event.preventDefault();
        } else if (event.key === 'Enter') {
            let addr;
            if (selectedAddressIndex >= 0) {
                if (selectedAddressIndex < addressList.length) {
                    addr = addressList[selectedAddressIndex];
                } else {
                    addr = filteredWallets[selectedAddressIndex - addressList.length].address;
                }
            }
            else if (addressList.length > 0) {
                addr = addressList[0];
            }
            else if (filteredWallets.length > 0) {
                addr = filteredWallets[0].address;
            }
            else {
                addr = searchText;
            }
            handleSubmit(addr);
            event.preventDefault();
        } else if (event.key === 'f' && event.ctrlKey) {
            inputElement.focus();
            event.preventDefault();
        }
    }

	onMount(() => {
        windowDefined = typeof window !== 'undefined';
        if (windowDefined) {
            window.addEventListener('keydown', handleKeydown);
            document.addEventListener('click', handleClickOutside);

            if (loadPreviousValue) {
                const storedSearchText = localStorage.getItem('searchText');
                if (storedSearchText) {
                    searchText = storedSearchText;
                }
            }
        }
	});

	onDestroy(() => {
		if (windowDefined) {
			window.removeEventListener('keydown', handleKeydown);
            document.removeEventListener('click', handleClickOutside);
		}
	});

    function handlePaste(event: ClipboardEvent) {
        const pastedText = event.clipboardData?.getData('text');
        if (!pastedText) return;

        console.log('Raw pasted text:', pastedText);

        // Split by newlines first, then try other delimiters if we don't get valid addresses
        let potentialAddresses = pastedText
            .split(/[\n\r]+/) // Split by newlines first
            .map(line => line.trim())
            .filter(line => line.length > 0);

        console.log('After newline split:', potentialAddresses);

        // If we don't have multiple lines, try splitting by other delimiters
        if (potentialAddresses.length <= 1) {
            potentialAddresses = pastedText
                .split(/[,\t\s]+/)
                .map(addr => addr.trim())
                .filter(addr => addr.length > 0);
            console.log('After delimiter split:', potentialAddresses);
        }

        // Filter for valid Algorand addresses
        const validAddresses = potentialAddresses.filter(addr => addr.length === 58);
        console.log('Valid addresses:', validAddresses);

        if (validAddresses.length > 0) {
            event.preventDefault();
            onPasteAddresses(validAddresses);
            searchText = validAddresses[0];
            onChange(validAddresses[0]);
            isOpen = false;
        }
    }
</script>

<div class="relative" bind:this={componentElement}>
	<div class="flex border border-ink-2 bg-ground hover:border-ink">
		<input
			type="text"
			use:init
			{value}
			on:input={(event) => { isOpen = true; handleInput(event); }}
			on:click={handleClick}
			on:paste={handlePaste}
			class="h-11 min-w-0 flex-1 rounded-none border-0 bg-transparent px-3 text-base text-ink placeholder:text-ink-2 focus:ring-0"
			placeholder="Address or enVoi name"
			aria-label="Wallet address or enVoi name"
			role="combobox"
			aria-autocomplete="list"
			aria-expanded={isOpen && (addressList.length > 0 || filteredWallets.length > 0)}
			aria-controls="wallet-results"
			autocomplete="off"
			autocapitalize="off"
			spellcheck="false"
		/>
		{#if value || searchText}
			<button
				type="button"
				on:click={() => { searchText = ''; addressList = []; filteredWallets = []; isOpen = false; onChange(''); }}
				class="h-11 shrink-0 px-3 text-sm text-ink underline underline-offset-4 hover:text-magenta"
				>Clear</button
			>
		{/if}
		{#if showSubmitButton}
			<button
				type="button"
				on:click={() => handleSubmit(undefined)}
				class="h-11 shrink-0 border-l border-ink-2 px-4 font-medium text-magenta hover:bg-magenta hover:text-magenta-contrast"
				>Submit</button
			>
		{/if}
	</div>

	<!-- In the flow, so a long list scrolls with the dialog instead of being cut off by it. -->
	{#if isOpen && (addressList.length > 0 || filteredWallets.length > 0)}
		<ul id="wallet-results" role="listbox" aria-label="Wallets" class="max-h-64 overflow-y-auto overscroll-contain border border-t-0 border-ink-2">
			{#each addressList as address, index}
				<li role="presentation" class="border-b border-rule last:border-b-0">
					<button
						type="button"
						role="option"
						aria-selected={index === selectedAddressIndex}
						on:mouseover={() => (selectedAddressIndex = index)}
						on:focus={() => (selectedAddressIndex = index)}
						on:click={() => handleSubmit(address)}
						class="block min-h-[52px] w-full border-l-4 border-transparent px-3 py-2 text-left aria-selected:border-magenta aria-selected:bg-water"
					>
						<span class="block text-sm text-ink-2">Connected wallet</span>
						<span class="block truncate">{address}</span>
					</button>
				</li>
			{/each}
			{#each filteredWallets as wallet, index}
				<li role="presentation" class="border-b border-rule last:border-b-0">
					<button
						type="button"
						role="option"
						aria-selected={index + addressList.length === selectedAddressIndex}
						on:mouseover={() => (selectedAddressIndex = index + addressList.length)}
						on:focus={() => (selectedAddressIndex = index + addressList.length)}
						on:click={() => handleSubmit(wallet.address)}
						class="block min-h-[52px] w-full border-l-4 border-transparent px-3 py-2 text-left aria-selected:border-magenta aria-selected:bg-water"
					>
						<span class="block truncate font-medium">{wallet.name}</span>
						{#if wallet.name !== wallet.address}
							<span class="block truncate text-sm text-ink-2">{wallet.address}</span>
						{/if}
					</button>
				</li>
			{/each}
		</ul>
	{/if}
</div>
