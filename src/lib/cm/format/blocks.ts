import { syntaxTree } from '@codemirror/language';
import {
	EditorSelection,
	type EditorState,
	type Line,
	type StateCommand,
	type TransactionSpec
} from '@codemirror/state';
import type { SyntaxNode } from '@lezer/common';
import { UNDO_STEP } from '../lists/commands.js';

/** A line's parts: quote marks, indentation, a block marker (`## `, `- `, `1. `, `- [ ] `) and its text. */
interface LineParts {
	quote: string;
	indent: string;
	marker: string;
	kind: 'heading' | 'bullet' | 'ordered' | 'task' | null;
}

const LINE =
	/^((?:[ \t]{0,3}>[ \t]?)*)([ \t]*)(#{1,6}[ \t]+|[-*+][ \t]+\[[ xX]\][ \t]+|[-*+][ \t]+|\d{1,9}[.)][ \t]+)?/;

function partsOf(text: string): LineParts {
	const [, quote = '', indent = '', marker = ''] = LINE.exec(text) ?? [];
	const kind = !marker
		? null
		: marker.startsWith('#')
			? 'heading'
			: /^\d/.test(marker)
				? 'ordered'
				: /\[[ xX]\]/.test(marker)
					? 'task'
					: 'bullet';
	return { quote, indent, marker, kind };
}

/** The non-blank lines the selection touches (all of them, if every one is blank). */
function selectedLines(state: EditorState): Line[] {
	const { from, to } = state.selection.main;
	const lines: Line[] = [];
	for (let n = state.doc.lineAt(from).number; n <= state.doc.lineAt(to).number; n++) {
		lines.push(state.doc.line(n));
	}
	const filled = lines.filter((line) => line.text.trim() !== '');
	return filled.length > 0 ? filled : lines;
}

/** Replaces each line's block marker with `marker(i)` (null: none), as one undo step. */
function setMarkers(
	state: EditorState,
	lines: Line[],
	marker: (index: number) => string
): TransactionSpec {
	const changes = lines.map((line, i) => {
		const parts = partsOf(line.text);
		const from = line.from + parts.quote.length + parts.indent.length;
		return { from, to: from + parts.marker.length, insert: marker(i) };
	});
	return { changes, ...UNDO_STEP, scrollIntoView: true };
}

const command =
	(build: (state: EditorState) => TransactionSpec | null): StateCommand =>
	({ state, dispatch }) => {
		if (state.readOnly) return false;
		const spec = build(state);
		if (!spec) return false;
		dispatch(state.update(spec));
		return true;
	};

/** Makes the selected lines headings of `level` (1–6), or paragraphs for 0. */
export const setHeading = (level: number): StateCommand =>
	command((state) =>
		setMarkers(state, selectedLines(state), () => (level > 0 ? `${'#'.repeat(level)} ` : ''))
	);

type ListKind = 'bullet' | 'ordered' | 'task';

/** Lists the selected lines as `kind`, converting other lists and headings; unlists them if all already are. */
function toggleList(kind: ListKind): StateCommand {
	return command((state) => {
		const lines = selectedLines(state);
		const isAll = lines.every((line) => partsOf(line.text).kind === kind);
		const marker = (i: number) =>
			isAll ? '' : kind === 'bullet' ? '- ' : kind === 'task' ? '- [ ] ' : `${i + 1}. `;
		return setMarkers(state, lines, marker);
	});
}

export const toggleBulletList = toggleList('bullet');
export const toggleOrderedList = toggleList('ordered');
export const toggleTaskList = toggleList('task');

/** Quotes the selected lines, or takes one quote level off if all are quoted. */
export const toggleQuote = command((state) => {
	const lines = selectedLines(state);
	const isAll = lines.every((line) => /^[ \t]{0,3}>/.test(line.text));
	const changes = lines.map((line) => {
		if (!isAll) return { from: line.from, insert: '> ' };
		const mark = /^[ \t]{0,3}>[ \t]?/.exec(line.text)![0];
		return { from: line.from, to: line.from + mark.length };
	});
	return { changes, ...UNDO_STEP, scrollIntoView: true };
});

/** The fenced code block the selection's start is in, if any. */
function fencedBlockAt(state: EditorState, pos: number): SyntaxNode | null {
	for (
		let node: SyntaxNode | null = syntaxTree(state).resolveInner(pos, 1);
		node;
		node = node.parent
	) {
		if (node.name === 'FencedCode') return node;
	}
	return null;
}

/** Fences the selected lines as code; unfences the block the cursor is in; on an empty line, opens one. */
export const toggleCodeBlock = command((state) => {
	const { main } = state.selection;
	const block = fencedBlockAt(state, main.from);
	if (block) {
		const open = state.doc.lineAt(block.from);
		const close = state.doc.lineAt(block.to);
		const hasClose = close.number > open.number && /^\s*(`{3,}|~{3,})\s*$/.test(close.text);
		const changes = [{ from: open.from, to: Math.min(open.to + 1, state.doc.length) }];
		if (hasClose) changes.push({ from: close.from - 1, to: close.to });
		return { changes, ...UNDO_STEP };
	}
	const first = state.doc.lineAt(main.from);
	const last = state.doc.lineAt(main.to);
	if (main.empty && first.text.trim() === '') {
		return {
			changes: { from: first.from, to: first.to, insert: '```\n\n```' },
			selection: EditorSelection.cursor(first.from + 4),
			...UNDO_STEP
		};
	}
	return {
		changes: [
			{ from: first.from, insert: '```\n' },
			{ from: last.to, insert: '\n```' }
		],
		...UNDO_STEP
	};
});

/**
 * Puts `text` (a whole block, ending in a newline) on its own after the cursor's line, or in
 * place of the line if it's empty, with one blank line on each side. `cursor` is where in
 * `text` the cursor goes.
 */
function insertBlock(text: string, cursor: number): StateCommand {
	return command((state) => {
		const line = state.doc.lineAt(state.selection.main.head);
		const isEmpty = line.text.trim() === '';
		const from = isEmpty ? line.from : line.to;
		const prefix = isEmpty ? '' : '\n\n';
		const next = line.number < state.doc.lines ? state.doc.line(line.number + 1) : null;
		// A blank line already follows: the block's own newline would make it two.
		const block = next?.text.trim() === '' ? text.replace(/\n$/, '') : text;
		return {
			changes: { from, to: line.to, insert: prefix + block },
			selection: EditorSelection.cursor(from + prefix.length + cursor),
			...UNDO_STEP,
			scrollIntoView: true
		};
	});
}

/** The largest table (rows or columns) the toolbar's commands make. */
export const MAX_TABLE_SIZE = 20;

const clampSize = (n: number) => Math.min(MAX_TABLE_SIZE, Math.max(1, Math.floor(n) || 1));

/**
 * Inserts a table `rows` tall (the header row included) and `columns` wide, each clamped to
 * 1–{@link MAX_TABLE_SIZE}, with the cursor in the first header cell.
 */
export function tableCommand(rows: number, columns: number): StateCommand {
	const width = clampSize(columns);
	// `| a | b |`, or `| | |` for empty cells.
	const row = (cell: (i: number) => string) => {
		const cells = Array.from({ length: width }, (_, i) => cell(i));
		return `|${cells.map((text) => (text ? ` ${text} ` : ' ')).join('|')}|\n`;
	};
	const text =
		row((i) => `Column ${i + 1}`) + row(() => '---') + row(() => '').repeat(clampSize(rows) - 1);
	return insertBlock(text, 2);
}

/** Inserts a callout of `kind` (`note`, `warning`…), with the cursor on its first body line. */
export function calloutCommand(kind: string): StateCommand {
	const header = `> [!${kind}]\n`;
	return insertBlock(`${header}> \n`, header.length + 2);
}

export const insertTable = tableCommand(2, 2);
export const insertMathBlock = insertBlock('$$\n\n$$\n', 3);
export const insertCallout = calloutCommand('note');
export const insertRule = insertBlock('---\n', 4);
