<script lang="ts">
	import { untrack } from 'svelte';
	import type { Attachment } from 'svelte/attachments';
	import type { DrawingEditorHandle, DrawingEditorModule } from './cm/drawings/editor.js';

	interface Props {
		/** Shown in the header: the drawing's src. */
		title: string;
		/** A new drawing that is still empty is closed without saving. */
		isNew: boolean;
		/** Loads the editor module and the drawing's SVG (none for a new drawing). */
		load: () => Promise<{ module: DrawingEditorModule; svg?: string }>;
		onsave: (svg: string) => Promise<void>;
		onclose: () => void;
	}

	let { title, isNew, load, onsave, onclose }: Props = $props();

	let status = $state<'loading' | 'ready' | 'saving' | 'failed'>('loading');
	let error = $state<string | null>(null);
	let handle: DrawingEditorHandle | null = null;

	const message = (cause: unknown) => (cause instanceof Error ? cause.message : String(cause));
	const theme = () =>
		window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';

	const mountEditor: Attachment<HTMLDivElement> = (container) => {
		let isClosed = false;
		untrack(async () => {
			try {
				const { module, svg } = await load();
				const mounted = await module.mountDrawingEditor(container, { svg, theme: theme() });
				if (isClosed) return mounted.destroy();
				handle = mounted;
				status = 'ready';
			} catch (cause) {
				console.error('sveltedown: could not open drawing', cause);
				error = `Could not open the drawing: ${message(cause)}`;
				status = 'failed';
			}
		});
		return () => {
			isClosed = true;
			handle?.destroy();
			handle = null;
		};
	};

	const focusDialog: Attachment<HTMLElement> = (dialog) => dialog.focus();

	async function done() {
		if (!handle) return onclose();
		if (status === 'saving') return;
		if (!handle.isDirty() || (isNew && handle.isEmpty())) return onclose();
		status = 'saving';
		error = null;
		try {
			await onsave(await handle.exportSvg());
			onclose();
		} catch (cause) {
			console.error('sveltedown: could not save drawing', cause);
			error = `Could not save the drawing: ${message(cause)}`;
			status = 'ready';
		}
	}

	/**
	 * ⌘/Ctrl-S saves. Caught on the way down, before the drawing editor: Excalidraw keeps its
	 * shortcuts to itself and would otherwise offer to save a file of its own.
	 */
	function onkeydowncapture(event: KeyboardEvent) {
		if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
			event.preventDefault();
			event.stopPropagation();
			void done();
		}
	}
</script>

<div
	class="sd-drawing-overlay"
	role="dialog"
	aria-modal="true"
	aria-label="Edit drawing {title}"
	tabindex="-1"
	{onkeydowncapture}
	{@attach focusDialog}
>
	<header>
		<span class="title">{title}</span>
		{#if error}<span class="error" role="alert">{error}</span>{/if}
		<button type="button" onclick={onclose}>{status === 'failed' ? 'Close' : 'Discard'}</button>
		{#if status !== 'failed'}
			<button type="button" class="done" disabled={status !== 'ready'} onclick={done}>
				{status === 'saving' ? 'Saving…' : 'Done'}
			</button>
		{/if}
	</header>
	<div class="canvas">
		<!-- The editor (React) owns this element's children; Svelte leaves it empty. -->
		<div class="mount" {@attach mountEditor}></div>
		{#if status === 'loading'}<p class="loading">Loading drawing…</p>{/if}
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
