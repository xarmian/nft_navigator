<script lang="ts">
    import type { Token, Collection, Listing } from '$lib/data/types';
    import TokenDetailPage from './TokenDetailPage.svelte';
    import { onMount, onDestroy, tick } from 'svelte';
    import { requestWalletPicker } from '../../../stores/walletPicker';

    export let showModal = false;
    export let token: Token;
    export let collection: Collection | undefined;
    export let listing: Listing | null = null;
    export let showMenuIcon = true;

    let dialog: HTMLDialogElement;
    let mountedDialog: HTMLDialogElement | undefined;
    let contentArea: HTMLElement;
    let scrollY: number | undefined;
    
    // Detect scroll direction and limits
    let lastScrollTop = 0;
    let isScrollingUp = false;
    let isAtTop = true;
    let isAtBottom = false;
    
    function handleScroll(event: Event) {
        if (!contentArea) return;
        
        const scrollTop = contentArea.scrollTop;
        isScrollingUp = scrollTop < lastScrollTop;
        isAtTop = scrollTop <= 0;
        isAtBottom = scrollTop + contentArea.clientHeight >= contentArea.scrollHeight;
        
        lastScrollTop = scrollTop;
    }

    function closeModal() {
        showModal = false;
    }

    // Close the modal (and restore page scroll) before asking the layout to open the wallet picker.
    async function closeAndRequestWallet() {
        closeModal();
        await tick();
        requestWalletPicker();
    }

    function handleKeydown(event: KeyboardEvent) {
        if (event.key === 'Escape') {
            if (!dialog.matches(':modal') && !dialog.contains(event.target as Node)) return;
            closeModal();
        }
    }

    function handleBackdropClick(event: MouseEvent) {
        // Only close if clicked directly on the dialog backdrop
        if (event.target === dialog) {
            closeModal();
        }
    }

    // Lock body scroll when modal is open
    function lockBodyScroll() {
        if (typeof window !== 'undefined') {
            scrollY = window.scrollY;
            document.body.style.position = 'fixed';
            document.body.style.width = '100%';
            document.body.style.top = `-${scrollY}px`;
            document.body.style.overflow = 'hidden';
        }
    }

    // Unlock body scroll when modal is closed
    function unlockBodyScroll() {
        if (typeof window !== 'undefined' && scrollY !== undefined) {
            document.body.style.position = '';
            document.body.style.width = '';
            document.body.style.top = '';
            document.body.style.overflow = '';
            window.scrollTo(0, scrollY);
            scrollY = undefined;
        }
    }

    // Watch showModal changes and open/close dialog
    $: if (dialog) {
        if (showModal && !dialog.open) {
            if (!mountedDialog) mountedDialog = document.body.appendChild(dialog);
            dialog.showModal();
            lockBodyScroll();
            
            // Reset scroll state
            lastScrollTop = 0;
            isScrollingUp = false;
            isAtTop = true;
            isAtBottom = false;
            
            // Wait for the DOM to update, then add scroll listener
            tick().then(() => {
                if (contentArea) {
                    contentArea.addEventListener('scroll', handleScroll, { passive: true });
                }
            });
        } else if (!showModal) {
            dialog.close();
            unlockBodyScroll();
            
            if (contentArea) {
                contentArea.removeEventListener('scroll', handleScroll);
            }
        }
    }

    onMount(() => {
        document.addEventListener('keydown', handleKeydown);
    });

    onDestroy(() => {
        mountedDialog?.remove();
        document.removeEventListener('keydown', handleKeydown);
        
        if (contentArea) {
            contentArea.removeEventListener('scroll', handleScroll);
        }
        
        unlockBodyScroll();
    });
</script>

<!-- Keep a stable root for Svelte when the dialog moves to the body. -->
<div hidden>
	<!-- svelte-ignore a11y-click-events-have-key-events -->
	<!-- svelte-ignore a11y-no-noninteractive-element-interactions -->
	<dialog
		bind:this={dialog}
		class="m-0 h-dvh max-h-none w-full max-w-none bg-ground p-0 text-ink backdrop:bg-black/50 sm:m-auto sm:h-[calc(100dvh-3rem)] sm:w-[calc(100%-3rem)] sm:max-w-5xl sm:border sm:border-ink"
		aria-label="Piece"
		on:click={handleBackdropClick}
		on:close={(event) => {
			if (event.currentTarget.open) return;
			showModal = false;
		}}
	>
		<div class="flex h-full flex-col">
			<div class="flex h-14 shrink-0 items-center justify-between gap-3 px-4 sm:px-6">
				<a href="/collection/{token.contractId}/token/{token.tokenId}" class="action"
					>Open the full page</a
				>
				<button type="button" class="action" on:click|stopPropagation={closeModal}>Close</button>
			</div>
			<div class="neatline shrink-0" aria-hidden="true"></div>
			<div class="min-h-0 flex-1 overflow-y-auto overscroll-contain" bind:this={contentArea}>
				<TokenDetailPage
					{token}
					{collection}
					{listing}
					isModal={true}
					{showMenuIcon}
					onRequestWallet={closeAndRequestWallet}
				/>
			</div>
		</div>
	</dialog>
</div>

<style>
	/* A wallet window can need the dialog to leave the top layer for a while. It keeps its place. */
	dialog[open]:not(:modal) {
		position: fixed;
		inset: 0;
		z-index: 49;
	}
</style>
