<script lang="ts">
	import { invalidateAll } from '$app/navigation';

	let { what }: { what: string } = $props();
	let trying = $state(false);

	async function retry() {
		trying = true;
		try {
			await invalidateAll();
		} finally {
			trying = false;
		}
	}
</script>

<div class="border border-dashed border-ink-2 px-5 py-6">
	<p role="alert">{what} did not load. The rest of the site still works.</p>
	<button type="button" class="action" onclick={retry} disabled={trying}>
		{trying ? 'Trying again' : 'Try again'}
	</button>
</div>
