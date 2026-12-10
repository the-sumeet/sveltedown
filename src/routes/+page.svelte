<script lang="ts">
	import { MarkdownEditor } from '#lib';

	const SAMPLE = `# sveltedown

A **live-preview** Markdown editor built on *CodeMirror 6*.

- [ ] Hide syntax marks when the cursor leaves them
- [x] Two-way \`bind:value\`

> Blockquotes, ~~strikethrough~~ and [links](https://svelte.dev) parse already.
`;

	let value = $state(SAMPLE);
	let readonly = $state(false);
	let changes = $state(0);
</script>

<main>
	<div class="toolbar">
		<label><input type="checkbox" bind:checked={readonly} /> Readonly</label>
		<button onclick={() => (value = SAMPLE)}>Reset (external update)</button>
		<button onclick={() => (value = '')}>Clear</button>
		<span>User edits: {changes}</span>
	</div>

	<div class="panes">
		<MarkdownEditor
			bind:value
			{readonly}
			placeholder="Start writing…"
			class="editor"
			onchange={() => changes++}
		/>
		<pre>{value}</pre>
	</div>
</main>

<style>
	main {
		max-width: 72rem;
		margin: 2rem auto;
		padding: 0 1rem;
		font-family: system-ui, sans-serif;
	}
	.toolbar {
		display: flex;
		gap: 1rem;
		align-items: center;
		margin-bottom: 1rem;
	}
	.panes {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 1rem;
	}
	.panes :global(.editor),
	pre {
		min-height: 24rem;
		padding: 0 1rem;
		border: 1px solid #ddd;
		border-radius: 6px;
	}
	pre {
		margin: 0;
		padding: 1rem;
		white-space: pre-wrap;
		background: #fafafa;
	}
</style>
