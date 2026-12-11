import { isolateHistory } from '@codemirror/commands';
import { syntaxTree } from '@codemirror/language';
import {
	StateEffect,
	StateField,
	Transaction,
	type EditorState,
	type TransactionSpec
} from '@codemirror/state';
import type { SyntaxNode } from '@lezer/common';
import { markdownDestination } from '../url.js';

/** Stores a pasted or dropped image and returns the src to write into the Markdown. */
export type ImageUploader = (file: File) => Promise<string>;

export interface PendingUpload {
	id: number;
	/** The uploaded file's name. */
	name: string;
	/** The placeholder's range, kept up to date as the document changes. */
	from: number;
	to: number;
}

const addUploads = StateEffect.define<PendingUpload[]>();
const removeUpload = StateEffect.define<number>();

/** Placeholders of uploads in progress, mapped through edits made while they upload. */
export const pendingUploads = StateField.define<readonly PendingUpload[]>({
	create: () => [],
	update(uploads, tr) {
		let next = uploads.map(({ from, to, ...upload }) => ({
			...upload,
			from: tr.changes.mapPos(from, 1),
			to: tr.changes.mapPos(to, -1)
		}));
		for (const effect of tr.effects) {
			if (effect.is(addUploads)) next = [...next, ...effect.value];
			if (effect.is(removeUpload)) next = next.filter((upload) => upload.id !== effect.value);
		}
		return next;
	}
});

/** Escapes what would end the alt text, split a table cell or read as a size suffix. */
const escapeAlt = (text: string) => text.replace(/[[\]\\|]/g, '\\$&');

export const placeholderText = (name: string) => `![Uploading ${escapeAlt(name)}…]()`;

/**
 * What an uploader returned, if it can be written as an image destination: a non-empty
 * string without line breaks or angle brackets. Anything else counts as a failed upload.
 */
export function usableSrc(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const src = value.trim();
	return src !== '' && !/[\r\n<>]/.test(src) ? src : null;
}
const withoutExtension = (name: string) => name.replace(/\.[^.]+$/, '');

/** The Markdown for an uploaded file: its name (without extension) as alt text. */
export function imageMarkdown(name: string, src: string): string {
	return `![${escapeAlt(withoutExtension(name))}](${markdownDestination(src)})`;
}

let lastId = 0;

interface Placement {
	pos: number;
	/** Inserted before the first placeholder. */
	prefix: string;
	/** Inserted between placeholders. */
	separator: string;
}

function enclosing(state: EditorState, pos: number, name: string): SyntaxNode | null {
	for (const side of [1, -1] as const) {
		for (
			let node: SyntaxNode | null = syntaxTree(state).resolveInner(pos, side);
			node;
			node = node.parent
		) {
			if (node.name === name) return node;
		}
	}
	return null;
}

/** Below `block`, as its own paragraph. */
const below = (state: EditorState, block: SyntaxNode): Placement => ({
	pos: state.doc.lineAt(block.to).to,
	prefix: '\n\n',
	separator: '\n'
});

/**
 * Where placeholders go without breaking the document. Inside a table cell they stay on the
 * row's line, separated by spaces. At the edge of a row (where a drop onto a rendered table
 * lands) they would add a cell, and on the delimiter row they would break it, so there they
 * go below the table instead. Likewise on a code fence's line (where a drop onto a rendered
 * diagram lands), which they would stop being a fence.
 */
function placementAt(state: EditorState, pos: number): Placement {
	const code = enclosing(state, pos, 'FencedCode');
	const line = state.doc.lineAt(pos);
	if (code && (line.from <= code.from || line.to >= code.to)) return below(state, code);

	const table = enclosing(state, pos, 'Table');
	if (!table) return { pos, prefix: '', separator: '\n' };
	const isDelimiterRow = line.number === state.doc.lineAt(table.from).number + 1;
	if (!isDelimiterRow && pos > line.from && pos < line.to) {
		return { pos, prefix: '', separator: ' ' };
	}
	return below(state, table);
}

/**
 * Inserts one placeholder per file at `at` and starts tracking them. Placeholders stay out
 * of the undo history: only the finished image is undoable, so undo never brings back a
 * placeholder that nothing will replace. Returns the transaction and the upload ids.
 */
export function insertPlaceholders(
	state: EditorState,
	names: readonly string[],
	at: number
): { spec: TransactionSpec; ids: number[] } {
	const { pos, prefix, separator } = placementAt(state, at);
	const texts = names.map(placeholderText);
	const starts = texts.map(
		(_, i) =>
			pos +
			prefix.length +
			texts.slice(0, i).reduce((sum, text) => sum + text.length + separator.length, 0)
	);
	const uploads = names.map((name, i) => ({
		id: ++lastId,
		name,
		from: starts[i],
		to: starts[i] + texts[i].length
	}));
	const insert = prefix + texts.join(separator);
	return {
		ids: uploads.map((upload) => upload.id),
		spec: {
			changes: { from: pos, insert },
			selection: { anchor: pos + insert.length },
			effects: addUploads.of(uploads),
			scrollIntoView: true,
			userEvent: 'input',
			annotations: Transaction.addToHistory.of(false)
		}
	};
}

/**
 * The transactions that finish upload `id`, to dispatch in order: the placeholder is removed
 * outside the undo history, then the image Markdown is inserted as its own undo step (no
 * image when `src` is null, i.e. the upload failed). A placeholder the user has edited is
 * left alone. Returns nothing when the upload is no longer tracked, e.g. after another
 * document was loaded.
 */
export function finishUpload(
	state: EditorState,
	id: number,
	src: string | null
): TransactionSpec[] {
	const upload = state.field(pendingUploads, false)?.find((pending) => pending.id === id);
	if (!upload) return [];

	const { name, from, to } = upload;
	const untrack = removeUpload.of(id);
	if (state.sliceDoc(from, to) !== placeholderText(name)) return [{ effects: untrack }];

	const removal: TransactionSpec = {
		changes: { from, to },
		effects: untrack,
		annotations: Transaction.addToHistory.of(false)
	};
	if (src === null) return [removal];

	const { main } = state.selection;
	const isCursorAfter = main.empty && main.head === to;
	const insert = imageMarkdown(name, src);
	return [
		removal,
		{
			changes: { from, insert },
			...(isCursorAfter && { selection: { anchor: from + insert.length } }),
			userEvent: 'input',
			annotations: isolateHistory.of('full')
		}
	];
}
