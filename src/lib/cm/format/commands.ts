import { syntaxTree } from '@codemirror/language';
import {
	EditorSelection,
	type ChangeSpec,
	type EditorState,
	type SelectionRange,
	type StateCommand
} from '@codemirror/state';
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
const HIGHLIGHT: InlineStyle = { node: 'Highlight', markNode: 'HighlightMark', mark: '==' };
const CODE: InlineStyle = { node: 'InlineCode', markNode: 'CodeMark', mark: '`' };

interface Span {
	from: number;
	to: number;
}

/** A blank line: a selection across one spans paragraphs. */
const BLANK_LINE = /\n[ \t]*\n/;
const WORD_CHAR = /[\p{L}\p{N}]/u;

/** Where text is kept as written: formatting there would only add stray marks. */
const RAW = /^(FencedCode|CodeBlock|HTMLBlock|BlockMath|InlineMath|InlineCode|FrontMatter)$/;

function isInRaw(state: EditorState, pos: number): boolean {
	for (const side of [1, -1] as const) {
		for (
			let node: SyntaxNode | null = syntaxTree(state).resolveInner(pos, side);
			node;
			node = node.parent
		) {
			if (RAW.test(node.name) && node.from < pos && pos < node.to) return true;
		}
	}
	return false;
}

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

/** The outer marks of a styled node: its first and last mark children. */
function outerMarks(node: SyntaxNode, style: InlineStyle): [SyntaxNode, SyntaxNode] | null {
	const marks = node.getChildren(style.markNode);
	return marks.length >= 2 ? [marks[0], marks[marks.length - 1]] : null;
}

/** `style` nodes that `span` cuts into (overlapping without holding them whole). */
function overlapping(state: EditorState, span: Span, style: InlineStyle): SyntaxNode[] {
	const nodes: SyntaxNode[] = [];
	// Backticks inside new code are its text (with a longer fence), not code to merge.
	if (style === CODE) return nodes;
	syntaxTree(state).iterate({
		from: span.from,
		to: span.to,
		enter: (ref) => {
			if (ref.name !== style.node) return;
			if (ref.from < span.to && ref.to > span.from) nodes.push(ref.node);
			return false;
		}
	});
	return nodes;
}

/** How many `char`s run up to (`direction` -1) or from (+1) `pos`. */
function runLength(state: EditorState, pos: number, char: string, direction: 1 | -1): number {
	let length = 0;
	for (
		let at = direction > 0 ? pos : pos - 1;
		state.sliceDoc(at, at + 1) === char;
		at += direction
	) {
		length++;
	}
	return length;
}

/** The word around `pos` (letters and digits in any script), if the cursor is in or at one. */
function wordAt(state: EditorState, pos: number): Span | null {
	const line = state.doc.lineAt(pos);
	let from = pos;
	let to = pos;
	while (from > line.from && WORD_CHAR.test(state.sliceDoc(from - 1, from))) from--;
	while (to < line.to && WORD_CHAR.test(state.sliceDoc(to, to + 1))) to++;
	return from < to ? { from, to } : null;
}

/** Blocks whose text can be styled; inline marks can't cross from one to the next. */
const TEXT_BLOCKS = /^(Paragraph|ATXHeading[1-6]|SetextHeading[12]|TableCell)$/;

/** The text of a block, without a heading's `#` marks or underline. */
function blockText(node: SyntaxNode): Span {
	const marks = node.getChildren('HeaderMark');
	let { from, to } = node;
	if (marks[0]?.from === node.from) from = marks[0].to;
	const last = marks[marks.length - 1];
	if (last && last.to === node.to && last.from > from) to = last.from;
	return { from, to };
}

/**
 * The parts of `span` inside each block of text it touches (paragraphs, headings, list items'
 * text, table cells), trimmed of surrounding whitespace. Code and other raw blocks give none.
 */
function textBlocks(state: EditorState, span: Span): Span[] {
	const parts: Span[] = [];
	syntaxTree(state).iterate({
		from: span.from,
		to: span.to,
		enter: ({ name, node }) => {
			if (!TEXT_BLOCKS.test(name)) return;
			const text = blockText(node);
			const from = Math.max(text.from, span.from);
			const to = Math.min(text.to, span.to);
			const slice = state.sliceDoc(from, to);
			const start = from + (slice.length - slice.trimStart().length);
			const end = to - (slice.length - slice.trimEnd().length);
			if (start < end) parts.push({ from: start, to: end });
			return false;
		}
	});
	return parts;
}

/** The marks to write around `text`: code fences outrun backticks inside it (CommonMark). */
function marksFor(style: InlineStyle, text: string): [string, string] {
	if (style !== CODE) return [style.mark, style.mark];
	const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length));
	const fence = '`'.repeat(longest + 1);
	const pad = text.startsWith('`') || text.endsWith('`') ? ' ' : '';
	return [fence + pad, pad + fence];
}

/** Changes that style each paragraph of `span`, merging any same-style text they cut into. */
function wrapChanges(
	state: EditorState,
	span: Span,
	style: InlineStyle
): { changes: ChangeSpec[]; parts: Span[] } {
	const changes: ChangeSpec[] = [];
	const parts: Span[] = [];
	for (const paragraph of textBlocks(state, span)) {
		let { from, to } = paragraph;
		for (const node of overlapping(state, paragraph, style)) {
			const marks = outerMarks(node, style);
			if (!marks) continue;
			from = Math.min(from, node.from);
			to = Math.max(to, node.to);
			changes.push(
				{ from: marks[0].from, to: marks[0].to },
				{ from: marks[1].from, to: marks[1].to }
			);
		}
		const [open, close] = marksFor(style, state.sliceDoc(from, to));
		changes.push({ from, insert: open }, { from: to, insert: close });
		parts.push({ from, to });
	}
	return { changes, parts };
}

/** Takes a node's style off, keeping the same text selected (or the cursor on the same character). */
function unwrap(state: EditorState, range: SelectionRange, node: SyntaxNode, style: InlineStyle) {
	const [open, close] = outerMarks(node, style)!;
	const changes = state.changes([
		{ from: open.from, to: open.to },
		{ from: close.from, to: close.to }
	]);
	return {
		changes,
		range: EditorSelection.range(changes.mapPos(range.anchor, 1), changes.mapPos(range.head, 1))
	};
}

/**
 * Toggles an inline style on every selection, as notes apps' ⌘B and ⌘I do: inside styled text
 * (or with its marks selected), the style comes off. Otherwise each paragraph of the selection
 * is wrapped, without the spaces at its edges, merging with styled text it cuts into. An empty
 * cursor styles the word it's in, or else gets an empty pair to type into (pressing again takes
 * it away).
 */
function toggleStyle(style: InlineStyle): StateCommand {
	return ({ state, dispatch }) => {
		if (state.readOnly) return false;
		const { mark } = style;
		const transaction = state.changeByRange((range) => {
			const node = enclosing(state, range.from, range.to, style);
			if (node && outerMarks(node, style)) return unwrap(state, range, node, style);

			let span: Span = range;
			// In code or math, a shortcut changes nothing (selections there give no text blocks).
			if (range.empty && isInRaw(state, range.from)) return { range };
			if (range.empty) {
				const pos = range.from;
				const left = runLength(state, pos, mark[0], -1);
				const right = runLength(state, pos, mark[0], 1);
				if (left === mark.length && right === mark.length) {
					// An empty pair just typed: take it back out.
					const changes = { from: pos - mark.length, to: pos + mark.length };
					return { changes, range: EditorSelection.cursor(pos - mark.length) };
				}
				const word = wordAt(state, pos);
				if (word) span = word;
				// Next to other marks of the same character, a new pair would break them.
				else if (left !== right) return { range };
				else {
					const changes = { from: pos, insert: mark + mark };
					return { changes, range: EditorSelection.cursor(pos + mark.length) };
				}
			}

			const { changes: specs, parts } = wrapChanges(state, span, style);
			if (parts.length === 0) {
				// Nothing to style here (code, say), unless only spaces were selected outside it.
				if (state.sliceDoc(span.from, span.to).trim() || isInRaw(state, range.from))
					return { range };
				// Only spaces selected: an empty pair after them to type into.
				const changes = { from: range.to, insert: mark + mark };
				return { changes, range: EditorSelection.cursor(range.to + mark.length) };
			}
			const changes = state.changes(specs);
			if (range.empty)
				return { changes, range: EditorSelection.cursor(changes.mapPos(range.head, 1)) };
			const start = changes.mapPos(parts[0].from, 1);
			const end = changes.mapPos(parts[parts.length - 1].to, -1);
			const [anchor, head] = range.anchor <= range.head ? [start, end] : [end, start];
			return { changes, range: EditorSelection.range(anchor, head) };
		});
		dispatch(state.update(transaction, { scrollIntoView: true, userEvent: 'input' }));
		return true;
	};
}

export const toggleBold = toggleStyle(BOLD);
export const toggleItalic = toggleStyle(ITALIC);
export const toggleStrikethrough = toggleStyle(STRIKETHROUGH);
export const toggleCode = toggleStyle(CODE);
export const toggleHighlight = toggleStyle(HIGHLIGHT);

const URL = /^(https?:\/\/|mailto:)\S+$/i;

/**
 * Makes a link of every selection: selected text becomes `[text](|)` with the cursor where the
 * URL goes; a selected URL becomes `[|](url)`; an empty cursor gets `[|]()`. A selection across
 * paragraphs is left alone, since a link can't span them.
 */
export const insertLink: StateCommand = ({ state, dispatch }) => {
	if (state.readOnly) return false;
	const transaction = state.changeByRange((range) => {
		const text = state.sliceDoc(range.from, range.to);
		// A link can't span blocks (paragraphs, list items, a heading and its text).
		if (BLANK_LINE.test(text) || textBlocks(state, range).length > 1) return { range };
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
