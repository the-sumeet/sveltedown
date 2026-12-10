<script lang="ts">
	import { untrack } from 'svelte';
	import type { Attachment } from 'svelte/attachments';
	import { Annotation, Compartment, EditorState, type Extension } from '@codemirror/state';
	import { EditorView, placeholder as placeholderExtension } from '@codemirror/view';
	import { createExtensions } from './cm/setup.js';
	import type { MarkdownEditorProps } from './types.js';

	let {
		value = $bindable(''),
		placeholder = '',
		readonly = false,
		class: className = '',
		onchange,
		extensions = []
	}: MarkdownEditorProps = $props();

	/** Marks transactions that sync an external `value` into the editor. */
	const externalSync = Annotation.define<boolean>();

	const readonlyCompartment = new Compartment();
	const placeholderCompartment = new Compartment();
	const userCompartment = new Compartment();

	let view = $state.raw<EditorView>();

	const readonlyExtension = (isReadonly: boolean): Extension => [
		EditorState.readOnly.of(isReadonly),
		EditorView.editable.of(!isReadonly)
	];

	const placeholderFor = (text: string): Extension => (text ? placeholderExtension(text) : []);

	const syncOut = EditorView.updateListener.of((update) => {
		if (!update.docChanged) return;
		const doc = update.state.doc.toString();
		value = doc;
		const isExternal = update.transactions.some((tr) => tr.annotation(externalSync));
		if (!isExternal) onchange?.(doc);
	});

	// Attachments only run in the browser, so the editor is never created during SSR.
	const createEditor: Attachment<HTMLDivElement> = (parent) => {
		const editor = untrack(
			() =>
				new EditorView({
					parent,
					state: EditorState.create({
						doc: value,
						extensions: [
							createExtensions(),
							readonlyCompartment.of(readonlyExtension(readonly)),
							placeholderCompartment.of(placeholderFor(placeholder)),
							userCompartment.of(extensions),
							syncOut
						]
					})
				})
		);
		view = editor;
		return () => {
			editor.destroy();
			view = undefined;
		};
	};

	// External value -> editor. Skipped when the change came from the editor itself.
	$effect(() => {
		if (!view || value === view.state.doc.toString()) return;
		view.dispatch({
			changes: { from: 0, to: view.state.doc.length, insert: value },
			annotations: externalSync.of(true)
		});
	});

	$effect(() => {
		view?.dispatch({ effects: readonlyCompartment.reconfigure(readonlyExtension(readonly)) });
	});

	$effect(() => {
		view?.dispatch({ effects: placeholderCompartment.reconfigure(placeholderFor(placeholder)) });
	});

	$effect(() => {
		view?.dispatch({ effects: userCompartment.reconfigure(extensions) });
	});
</script>

<div class={['sveltedown', className]} {@attach createEditor}></div>
