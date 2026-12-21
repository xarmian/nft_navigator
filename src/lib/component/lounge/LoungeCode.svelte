<script lang="ts">
	let { text = '' }: { text?: string } = $props();
</script>

<!-- The word after the fence is left out: it would style the block. -->
<pre class="whitespace-pre-wrap"><code>{text}</code></pre>
