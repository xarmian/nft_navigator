<script lang="ts">
	import type { PageData } from './$types';
	import ActivityView from '$lib/component/collection/ActivityView.svelte';

	let { data }: { data: PageData } = $props();
</script>

<div class="frame pt-5 sm:pt-7">
	<h1
		class="text-[1.875rem] font-normal leading-tight tracking-tight sm:text-4xl lg:text-[2.75rem]"
	>
		Activity
	</h1>
</div>

<ActivityView
	contractId={null}
	now={data.now}
	salesOnly={data.salesOnly}
	page={data.page}
	figures={data.figures}
	months={data.months}
	salesFailed={data.salesFailed}
	log={data.log}
/>
