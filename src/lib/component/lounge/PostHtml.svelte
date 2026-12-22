<script lang="ts">
	let { text = '' }: { text?: string } = $props();
</script>

<!-- Anyone can write a post, so tags in it are shown and not run. -->
{text}
