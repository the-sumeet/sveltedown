import type { Extension } from '@codemirror/state';

export interface MarkdownEditorProps {
	/** The Markdown source. Bindable. */
	value?: string;
	/** Text shown while the document is empty. */
	placeholder?: string;
	/** Prevents edits when true. */
	readonly?: boolean;
	/** Class added to the wrapper element. */
	class?: string;
	/** Called with the new document after each user edit (not for external `value` updates). */
	onchange?: (value: string) => void;
	/** Extra CodeMirror extensions, applied after the built-in ones. */
	extensions?: Extension[];
}
