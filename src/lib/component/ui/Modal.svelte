<script lang="ts">
	export let showModal: boolean; // boolean
	export let title: string | null = null;
	export let focusCloseButton: boolean = true;
    export let showTopCloseButton: boolean = false;
    export let showBottomCloseButton: boolean = true;

    export let onClose: () => void = () => {};
	let dialog: HTMLDialogElement;

	$: if (dialog) {
        if (showModal) {
            if (!dialog.open) dialog.showModal();
        } else {
            dialog.close();
        }
    }
</script>

<!-- svelte-ignore a11y-click-events-have-key-events -->
<!-- svelte-ignore a11y-no-noninteractive-element-interactions -->
<dialog
	class="m-0 h-dvh max-h-none w-full max-w-none bg-ground p-0 text-ink backdrop:bg-black/50 sm:m-auto sm:h-fit sm:max-h-[calc(100dvh-3rem)] sm:max-w-xl sm:border sm:border-ink"
	aria-label={title ?? undefined}
	bind:this={dialog}
	on:close={(event) => {
		if (event.currentTarget.open) return;
		showModal = false;
		onClose();
	}}
	on:click|self={() => dialog.close()}
>
	<!-- svelte-ignore a11y-no-static-element-interactions -->
	<div class="flex h-full max-h-[inherit] flex-col" on:click|stopPropagation>
		<div class="flex min-h-[3.5rem] shrink-0 items-center justify-between gap-3 pl-4 pr-1.5 sm:pl-6">
			<div class="min-w-0">
				{#if title}
					<h2 class="text-xl tracking-tight">{title}</h2>
				{/if}
				<slot name="header" />
			</div>
			{#if showTopCloseButton}
				<button
					type="button"
					class="flex h-11 w-11 shrink-0 items-center justify-center text-ink hover:text-magenta"
					on:click={() => dialog.close()}
					aria-label="Close"
				>
					<svg
						width="22"
						height="22"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="1.5"
						stroke-linecap="round"
						aria-hidden="true"
					>
						<path d="M5 5l14 14M19 5 5 19" />
					</svg>
				</button>
			{/if}
		</div>
		<div class="neatline shrink-0" aria-hidden="true"></div>
		<div class="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-4 pt-5 sm:px-6">
			<slot />
			{#if showBottomCloseButton}
				<div class="mt-auto flex justify-end py-5">
					<!-- svelte-ignore a11y-autofocus -->
					<button
						type="button"
						autofocus={focusCloseButton}
						class="button"
						on:click={() => dialog.close()}>Close</button
					>
				</div>
			{/if}
		</div>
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
