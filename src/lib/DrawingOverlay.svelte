<script lang="ts">
	import type { Attachment } from 'svelte/attachments';
	import type { DrawingSession } from './drawingSession.svelte.js';

	/** The editor's own window for a drawing: full screen, over everything. */
	let { session }: { session: DrawingSession } = $props();

	const focusDialog: Attachment<HTMLElement> = (dialog) => dialog.focus();
</script>

<div
	class="sd-drawing-overlay"
	role="dialog"
	aria-modal="true"
	aria-label="Edit drawing {session.title}"
	tabindex="-1"
	onkeydowncapture={session.handleKeydown}
	{@attach focusDialog}
>
	<header>
		<span class="title">{session.title}</span>
		{#if session.error}<span class="error" role="alert">{session.error}</span>{/if}
		<button type="button" onclick={session.discard}>
			{session.status === 'failed' ? 'Close' : 'Discard'}
		</button>
		{#if session.status !== 'failed'}
			<button
				type="button"
				class="done"
				disabled={session.status !== 'ready'}
				onclick={session.done}
			>
				{session.status === 'saving' ? 'Saving…' : 'Done'}
			</button>
		{/if}
	</header>
	<div class="canvas">
		<!-- The editor (React) owns this element's children; Svelte leaves it empty. -->
		<div class="mount" {@attach session.mount}></div>
		{#if session.status === 'loading'}<p class="loading">Loading drawing…</p>{/if}
	</div>
</div>

<style>
	.sd-drawing-overlay {
		position: fixed;
		inset: 0;
		z-index: var(--sd-drawing-z-index, 1000);
		display: flex;
		flex-direction: column;
		background: var(--sd-drawing-bg, #fff);
		color: var(--sd-drawing-color, #111827);
		font-family: var(--sd-font-family, system-ui, sans-serif);
		outline: none;
	}
	header {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		padding: 0.5rem 1rem;
		border-bottom: 1px solid var(--sd-table-border, #e5e7eb);
	}
	.title {
		flex: 1;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: 0.9rem;
		color: var(--sd-mark-color, #6b7280);
	}
	.error {
		color: var(--sd-error-color, #dc2626);
		font-size: 0.9rem;
	}
	button {
		padding: 0.35rem 0.9rem;
		border: 1px solid var(--sd-table-border, #e5e7eb);
		border-radius: 6px;
		background: transparent;
		color: inherit;
		font: inherit;
		font-size: 0.9rem;
		cursor: pointer;
	}
	.done {
		border-color: transparent;
		background: var(--sd-link-color, #2563eb);
		color: #fff;
	}
	button:disabled {
		opacity: 0.6;
		cursor: default;
	}
	.canvas {
		position: relative;
		flex: 1;
		min-height: 0;
	}
	.mount {
		position: absolute;
		inset: 0;
	}
	.loading {
		position: absolute;
		margin: 2rem;
		color: var(--sd-mark-color, #6b7280);
	}
</style>
