<script lang="ts">
	import { untrack } from 'svelte';
	import type { Attachment } from 'svelte/attachments';
	import { Compartment, EditorState, type Extension } from '@codemirror/state';
	import { EditorView, placeholder as placeholderExtension } from '@codemirror/view';
	import { syncEditorFocus } from './cm/focus.js';
	import { images } from './cm/images/index.js';
	import { linkOpener } from './cm/links/open.js';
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
		loadMermaid
	}: MarkdownEditorProps = $props();

	const readonlyCompartment = new Compartment();
	const placeholderCompartment = new Compartment();
	const imagesCompartment = new Compartment();
	const linksCompartment = new Compartment();
	const mermaidCompartment = new Compartment();

	let view = $state.raw<EditorView>();

	const readonlyExtension = (isReadonly: boolean): Extension => [
		EditorState.readOnly.of(isReadonly),
		EditorView.editable.of(!isReadonly)
	];

	const placeholderFor = (text: string): Extension => (text ? placeholderExtension(text) : []);
	const openerFor = (open: typeof openLink): Extension => (open ? linkOpener.of(open) : []);

	// Derived, so the extension (and its cache of resolved images) only changes with the props.
	const imagesExtension = $derived(images({ resolveImageUrl, uploadImage }));
	// Likewise, the diagram cache lives as long as the loader.
	const mermaidExtension = $derived(mermaid(loadMermaid));

	// Only edits made in the editor reach here: an external `value` replaces the whole state.
	const syncOut = EditorView.updateListener.of((update) => {
		if (!update.docChanged) return;
		value = update.state.doc.toString();
		onchange?.(value);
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
					mermaidCompartment.of(mermaidExtension),
					syncOut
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
		};
	};

	// External value -> editor, as a fresh state: loading another document must not leave
	// undo history that leads back into the previous one. Skipped for the editor's own edits.
	$effect(() => {
		if (!view || value === view.state.doc.toString()) return;
		view.setState(createState(value));
		syncEditorFocus(view);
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
		view?.dispatch({ effects: mermaidCompartment.reconfigure(mermaidExtension) });
	});
</script>

<div class={['sveltedown', className]} {@attach createEditor}></div>
