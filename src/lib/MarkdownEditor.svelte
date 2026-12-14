<script lang="ts">
	import { untrack } from 'svelte';
	import type { Attachment } from 'svelte/attachments';
	import {
		Compartment,
		EditorState,
		Transaction,
		type Extension,
		type StateCommand
	} from '@codemirror/state';
	import { minimalChange } from './cm/diff.js';
	import { FORMAT_COMMANDS, type FormatCommand } from './cm/format/api.js';
	import { calloutCommand, tableCommand } from './cm/format/blocks.js';
	import type { CalloutKind } from './cm/quotes/callouts.js';
	import { formatState, sameFormatState, type FormatState } from './cm/format/state.js';
	import { uploadFiles } from './cm/images/handlers.js';
	import { EditorView, placeholder as placeholderExtension } from '@codemirror/view';
	import DrawingOverlay from './DrawingOverlay.svelte';
	import { Session } from './drawingSession.svelte.js';
	import type { DrawingEditorModule } from './cm/drawings/editor.js';
	import {
		availableDrawingSrc,
		defaultDrawingSrc,
		insertDrawingMarkdown
	} from './cm/drawings/model.js';
	import { drawingEditing, drawingOverrides, drawingSaved } from './cm/drawings/state.js';
	import { syncEditorFocus } from './cm/focus.js';
	import { safeImageSrc } from './cm/images/syntax.js';
	import { images } from './cm/images/index.js';
	import { linkOpener } from './cm/links/open.js';
	import { tagOpener } from './cm/tags/index.js';
	import { math } from './cm/math/index.js';
	import { mermaid } from './cm/mermaid/index.js';
	import { createExtensions } from './cm/setup.js';
	import type { MarkdownEditorProps } from './types.js';

	let {
		value = $bindable(''),
		placeholder = '',
		readonly = false,
		class: className = '',
		onchange,
		resolveImageUrl,
		uploadImage,
		openLink,
		openTag,
		loadMermaid,
		loadKatex,
		loadDrawingEditor,
		saveDrawing,
		newDrawingSrc,
		mergeExternalChanges = false,
		ondrawingchange,
		onformatchange,
		hostDrawing,
		scrollMargins
	}: MarkdownEditorProps = $props();

	const readonlyCompartment = new Compartment();
	const placeholderCompartment = new Compartment();
	const imagesCompartment = new Compartment();
	const linksCompartment = new Compartment();
	const tagsCompartment = new Compartment();
	const mermaidCompartment = new Compartment();
	const mathCompartment = new Compartment();
	const drawingsCompartment = new Compartment();

	let view = $state.raw<EditorView>();

	const readonlyExtension = (isReadonly: boolean): Extension => [
		EditorState.readOnly.of(isReadonly),
		EditorView.editable.of(!isReadonly)
	];

	const placeholderFor = (text: string): Extension => (text ? placeholderExtension(text) : []);
	const openerFor = (open: typeof openLink): Extension => (open ? linkOpener.of(open) : []);
	const tagOpenerFor = (open: typeof openTag): Extension => (open ? tagOpener.of(open) : []);

	// Derived, so the extension (and its cache of resolved images) only changes with the props.
	const imagesExtension = $derived(images({ resolveImageUrl, uploadImage }));
	// Likewise, the diagram cache lives as long as the loader.
	const mermaidExtension = $derived(mermaid(loadMermaid));
	const mathExtension = $derived(math(loadKatex));

	// Drawings: editable when the app can load the editor and save what it makes.
	let drawing = $state<{ src: string; isNew: boolean } | null>(null);
	let drawingModule: Promise<DrawingEditorModule> | null = null;
	/** Blob URLs of saved drawings, freed when replaced or when the editor goes away. */
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- bookkeeping, never rendered
	const drawingUrls = new Set<string>();
	const canEditDrawings = $derived(!!loadDrawingEditor && !!saveDrawing);
	/** Opens a drawing, unless one is open already: its overlay saves to where it came from. */
	const openDrawing = (src: string, isNew = false) => {
		drawing ??= { src, isNew };
	};
	const drawingsFor = (isEnabled: boolean): Extension =>
		isEnabled ? drawingEditing.of(openDrawing) : [];

	/** Applies a formatting command (as a toolbar button would) to the selection, then refocuses. */
	export function format(command: FormatCommand): void {
		run(FORMAT_COMMANDS[command]);
	}

	/** Inserts a table `rows` tall (header row included) and `columns` wide, each 1–20. */
	export function insertTable(rows: number, columns: number): void {
		run(tableCommand(rows, columns));
	}

	/** Inserts a callout of `kind` (see `CALLOUT_KINDS`). */
	export function insertCallout(kind: CalloutKind): void {
		run(calloutCommand(kind));
	}

	/** Runs a command on the editor, unless read-only, then refocuses it. */
	function run(command: StateCommand): void {
		if (!view || readonly) return;
		command(view);
		view.focus();
	}

	/** Inserts an image file at the cursor through `uploadImage`, as pasting it would. */
	export function insertImage(file: File): void {
		if (!view || readonly) return;
		if (!uploadImage) {
			console.warn('sveltedown: insertImage needs an uploadImage prop to store the file');
			return;
		}
		const { from, to } = view.state.selection.main;
		if (from < to) view.dispatch({ changes: { from, to }, userEvent: 'delete' });
		uploadFiles(view, uploadImage, [file], from);
		view.focus();
	}

	/** Reports the styles at the cursor when they change (for a toolbar to show). */
	let lastFormat: FormatState | null = null;
	const reportFormat = EditorView.updateListener.of((update) => {
		if (!onformatchange || !(update.docChanged || update.selectionSet || !lastFormat)) return;
		const next = formatState(update.state);
		if (lastFormat && sameFormatState(lastFormat, next)) return;
		lastFormat = next;
		onformatchange(next);
	});

	/** Opens the drawing editor on a new drawing, inserted at the cursor once saved. */
	export async function insertDrawing(): Promise<void> {
		if (!canEditDrawings || readonly || drawing) return;
		const src = (await newDrawingSrc?.()) ?? unusedDefaultSrc();
		openDrawing(src, true);
	}

	/** The default src for now, numbered if this note or this session already has it. */
	function unusedDefaultSrc() {
		const text = view?.state.doc.toString() ?? '';
		const saved = view?.state.field(drawingOverrides);
		return availableDrawingSrc(
			defaultDrawingSrc(new Date()),
			(src) => text.includes(src) || !!saved?.has(src)
		);
	}

	async function loadDrawing(src: string, isNew: boolean) {
		drawingModule ??= loadDrawingEditor!().catch((error: unknown) => {
			drawingModule = null; // Let the next attempt try again.
			throw error;
		});
		const module = await drawingModule;
		if (isNew) return { module };
		const url =
			view?.state.field(drawingOverrides).get(src) ??
			(await (resolveImageUrl ?? safeImageSrc)(src));
		if (!url) throw new Error(`${src} can't be loaded`);
		const response = await fetch(url);
		if (!response.ok) throw new Error(`${src} could not be read (${response.status})`);
		return { module, svg: await response.text() };
	}

	async function saveDrawingAs(src: string, isNew: boolean, svg: string) {
		if (view?.state.readOnly) throw new Error('the note is read-only');
		await saveDrawing!(src, svg);
		if (!view) return;
		const previous = view.state.field(drawingOverrides).get(src);
		const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
		drawingUrls.add(url);
		view.dispatch({
			effects: drawingSaved.of({ src, url }),
			...(isNew ? insertDrawingMarkdown(view.state, src) : {})
		});
		if (previous && drawingUrls.delete(previous)) URL.revokeObjectURL(previous);
	}

	function closeDrawing() {
		drawing = null;
		view?.focus();
	}

	// Only edits made in the editor reach here: an external `value` replaces the whole state.
	const syncOut = EditorView.updateListener.of((update) => {
		if (!update.docChanged) return;
		value = update.state.doc.toString();
		// A merged outside change isn't the user's edit (see mergeExternalChanges).
		const isOwnEdit = update.transactions.some(
			(tr) => tr.docChanged && !tr.annotation(Transaction.remote)
		);
		if (isOwnEdit) onchange?.(value);
	});

	/** A fresh editor state for `doc`. Read untracked, so props don't become dependencies. */
	const createState = (doc: string) =>
		untrack(() =>
			EditorState.create({
				doc,
				extensions: [
					createExtensions(),
					readonlyCompartment.of(readonlyExtension(readonly)),
					placeholderCompartment.of(placeholderFor(placeholder)),
					imagesCompartment.of(imagesExtension),
					linksCompartment.of(openerFor(openLink)),
					tagsCompartment.of(tagOpenerFor(openTag)),
					mermaidCompartment.of(mermaidExtension),
					mathCompartment.of(mathExtension),
					drawingsCompartment.of(drawingsFor(canEditDrawings)),
					// Saved drawings outlive a new document: the image cache still has the old files.
					drawingOverrides.init(() => view?.state.field(drawingOverrides) ?? new Map()),
					syncOut,
					reportFormat,
					// Read when scrolling, so a changed prop applies without reconfiguring.
					EditorView.scrollMargins.of(() => scrollMargins ?? null)
				]
			})
		);

	// Attachments only run in the browser, so the editor is never created during SSR.
	const createEditor: Attachment<HTMLDivElement> = (parent) => {
		const editor = new EditorView({ parent, state: createState(untrack(() => value)) });
		view = editor;
		return () => {
			editor.destroy();
			view = undefined;
			drawingUrls.forEach((url) => URL.revokeObjectURL(url));
			drawingUrls.clear();
		};
	};

	// External value -> editor. By default as a fresh state: loading another document must not
	// leave undo history that leads back into the previous one. With mergeExternalChanges (the
	// same note edited elsewhere), as an edit outside the undo history instead, so the cursor,
	// scroll and undo stay. Skipped for the editor's own edits.
	$effect(() => {
		if (!view || value === view.state.doc.toString()) return;
		if (mergeExternalChanges) {
			view.dispatch({
				changes: minimalChange(view.state.doc.toString(), value),
				annotations: [Transaction.addToHistory.of(false), Transaction.remote.of(true)]
			});
			return;
		}
		view.setState(createState(value));
		syncEditorFocus(view);
	});

	// Tells the app while a drawing is open full screen (it may hold unsaved strokes).
	$effect(() => {
		ondrawingchange?.(drawing !== null);
	});

	/** The open drawing's session: shown below as the overlay, or by the app's `hostDrawing`. */
	const session = $derived.by(() => {
		if (!drawing) return null;
		const { src, isNew } = drawing;
		return new Session({
			title: src,
			isNew,
			load: () => loadDrawing(src, isNew),
			save: (svg) => saveDrawingAs(src, isNew, svg),
			close: closeDrawing
		});
	});

	$effect(() => {
		const current = session;
		if (!current || !hostDrawing) return;
		return untrack(() => hostDrawing(current)) ?? undefined;
	});

	$effect(() => {
		view?.dispatch({ effects: readonlyCompartment.reconfigure(readonlyExtension(readonly)) });
	});

	$effect(() => {
		view?.dispatch({ effects: placeholderCompartment.reconfigure(placeholderFor(placeholder)) });
	});

	$effect(() => {
		view?.dispatch({ effects: imagesCompartment.reconfigure(imagesExtension) });
	});

	$effect(() => {
		view?.dispatch({ effects: linksCompartment.reconfigure(openerFor(openLink)) });
	});

	$effect(() => {
		view?.dispatch({ effects: tagsCompartment.reconfigure(tagOpenerFor(openTag)) });
	});

	$effect(() => {
		view?.dispatch({ effects: mermaidCompartment.reconfigure(mermaidExtension) });
	});

	$effect(() => {
		view?.dispatch({ effects: mathCompartment.reconfigure(mathExtension) });
	});

	$effect(() => {
		view?.dispatch({ effects: drawingsCompartment.reconfigure(drawingsFor(canEditDrawings)) });
	});
</script>

<!-- Inert under an open drawing, so focus (Shift-Tab) can't wander into the hidden note. -->
<div class={['sveltedown', className]} inert={drawing !== null} {@attach createEditor}></div>

{#if session && !hostDrawing}
	<DrawingOverlay {session} />
{/if}
