import { syntaxTree } from '@codemirror/language';
import { EditorSelection, type EditorState, type StateCommand } from '@codemirror/state';
import type { SyntaxNode } from '@lezer/common';

/** An inline style: the node the parser gives it, its marks' node name, and the mark to write. */
interface InlineStyle {
	node: string;
	markNode: string;
	mark: string;
}

const BOLD: InlineStyle = { node: 'StrongEmphasis', markNode: 'EmphasisMark', mark: '**' };
const ITALIC: InlineStyle = { node: 'Emphasis', markNode: 'EmphasisMark', mark: '*' };
const STRIKETHROUGH: InlineStyle = {
	node: 'Strikethrough',
	markNode: 'StrikethroughMark',
	mark: '~~'
};
const CODE: InlineStyle = { node: 'InlineCode', markNode: 'CodeMark', mark: '`' };

/** The innermost `style` node holding all of `from`–`to` (a cursor at either edge counts). */
function enclosing(
	state: EditorState,
	from: number,
	to: number,
	style: InlineStyle
): SyntaxNode | null {
	for (const side of [1, -1] as const) {
		let node: SyntaxNode | null = syntaxTree(state).resolveInner(from, side);
		for (; node; node = node.parent) {
			if (node.name === style.node && node.from <= from && node.to >= to) return node;
		}
	}
	return null;
}

/** Whether the cursor sits in exactly an empty pair of `mark`: `**|**`, not `*|*` inside `**|**`. */
function isInEmptyPair(state: EditorState, pos: number, mark: string): boolean {
	const length = mark.length;
	const charAt = (at: number) => (at >= 0 ? state.sliceDoc(at, at + 1) : '');
	return (
		state.sliceDoc(pos - length, pos) === mark &&
		state.sliceDoc(pos, pos + length) === mark &&
		charAt(pos - length - 1) !== mark[0] &&
		charAt(pos + length) !== mark[0]
	);
}

/**
 * Toggles an inline style on every selection, as notes apps' ⌘B and ⌘I do: inside styled text
 * (or with its marks selected), the style comes off; otherwise the selection is wrapped, and an
 * empty cursor gets an empty pair to type into (pressing again takes it away).
 */
function toggleStyle(style: InlineStyle): StateCommand {
	return ({ state, dispatch }) => {
		if (state.readOnly) return false;
		const { mark } = style;
		const length = mark.length;
		const transaction = state.changeByRange((range) => {
			const node = enclosing(state, range.from, range.to, style);
			const marks = node?.getChildren(style.markNode) ?? [];
			if (node && marks.length >= 2) {
				const [open, close] = [marks[0], marks[marks.length - 1]];
				const changes = [
					{ from: open.from, to: open.to },
					{ from: close.from, to: close.to }
				];
				// Keep the same text selected (or the cursor on the same character).
				const shift = (pos: number) =>
					pos <= open.from
						? pos
						: pos <= open.to
							? open.from
							: pos <= close.from
								? pos - (open.to - open.from)
								: close.from - (open.to - open.from);
				return { changes, range: EditorSelection.range(shift(range.anchor), shift(range.head)) };
			}
			if (range.empty && isInEmptyPair(state, range.from, mark)) {
				// An empty pair just typed: take it back out.
				const changes = { from: range.from - length, to: range.to + length };
				return { changes, range: EditorSelection.cursor(range.from - length) };
			}
			// Marks next to spaces don't style anything (CommonMark), so spaces stay outside them.
			const text = state.sliceDoc(range.from, range.to);
			if (!range.empty && !text.trim()) {
				return {
					changes: { from: range.to, insert: mark + mark },
					range: EditorSelection.cursor(range.to + length)
				};
			}
			const from = range.from + (text.length - text.trimStart().length);
			const to = range.to - (text.length - text.trimEnd().length);
			const changes = [
				{ from, insert: mark },
				{ from: to, insert: mark }
			];
			const [anchor, head] = range.anchor <= range.head ? [from, to] : [to, from];
			return { changes, range: EditorSelection.range(anchor + length, head + length) };
		});
		dispatch(state.update(transaction, { scrollIntoView: true, userEvent: 'input' }));
		return true;
	};
}

export const toggleBold = toggleStyle(BOLD);
export const toggleItalic = toggleStyle(ITALIC);
export const toggleStrikethrough = toggleStyle(STRIKETHROUGH);
export const toggleCode = toggleStyle(CODE);

const URL = /^(https?:\/\/|mailto:)\S+$/i;

/**
 * Makes a link of every selection: selected text becomes `[text](|)` with the cursor where the
 * URL goes; a selected URL becomes `[|](url)`; an empty cursor gets `[|]()`.
 */
export const insertLink: StateCommand = ({ state, dispatch }) => {
	if (state.readOnly) return false;
	const transaction = state.changeByRange((range) => {
		const text = state.sliceDoc(range.from, range.to);
		const isUrl = URL.test(text);
		const insert = isUrl ? `[](${text})` : `[${text}]()`;
		const cursor = range.from + (isUrl || range.empty ? 1 : text.length + 3);
		return {
			changes: { from: range.from, to: range.to, insert },
			range: EditorSelection.cursor(cursor)
		};
	});
	dispatch(state.update(transaction, { scrollIntoView: true, userEvent: 'input' }));
	return true;
};
