<script lang="ts">
    import { onMount } from 'svelte';

    export let showModal: boolean;
    export let imageUrl: string;
    export let altText: string = '';

    let dialog: HTMLDialogElement;
    let imageContainer: HTMLDivElement;

    $: if (dialog && imageContainer) {
        if (showModal) {
            if (!dialog.open) dialog.showModal();
        } else {
            dialog.close();
        }
    }

    function handleClick(event: MouseEvent) {
        // Close if click is outside the image container
        const target = event.target as HTMLElement;
        if (!imageContainer.contains(target) || target === imageContainer) {
            showModal = false;
        }
    }

    function handleKeydown(event: KeyboardEvent) {
        if (event.key === 'Escape') {
            showModal = false;
        }
    }

    onMount(() => {
        window.addEventListener('keydown', handleKeydown);
        return () => {
            window.removeEventListener('keydown', handleKeydown);
        };
    });
</script>

<dialog
	class="m-0 h-dvh max-h-none w-screen max-w-none bg-ground p-0 text-ink"
	aria-label={altText || 'Full size picture'}
	bind:this={dialog}
	on:click={handleClick}
	on:close={(event) => { if (!event.currentTarget.open) showModal = false; }}
>
	<div bind:this={imageContainer} class="flex h-full w-full cursor-zoom-out items-center justify-center p-3 sm:p-6">
		<img src={imageUrl} alt={altText} class="pointer-events-none h-full w-full object-contain" />
		<button
			type="button"
			class="absolute right-2 top-2 flex h-11 items-center border border-ink bg-ground px-4 font-medium text-ink hover:border-magenta hover:text-magenta"
			on:click|stopPropagation={() => (showModal = false)}>Close</button
		>
	</div>
</dialog>

<style>
	/* A wallet window can need the dialog to leave the top layer for a while. It keeps its place. */
	dialog[open]:not(:modal) {
		position: fixed;
		inset: 0;
		z-index: 49;
	}
</style>
