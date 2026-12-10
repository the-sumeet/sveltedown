import type { EditorState } from '@codemirror/state';
import type { SyntaxNode } from '@lezer/common';

export type Alignment = 'left' | 'center' | 'right' | null;

export interface Cell {
	/** Start of the trimmed content (for an empty cell, where content would go). */
	from: number;
	/** End of the trimmed content. */
	to: number;
	text: string;
	/** End of the cell's segment: the position of the pipe after it, or the line end. */
	end: number;
}

export interface TableModel {
	/** Start of the table's first line. */
	from: number;
	/** End of the table's last line. */
	to: number;
	alignments: Alignment[];
	/** The header row first, then the body rows. The delimiter row is not included. */
	rows: Cell[][];
}

const isSpace = (ch: string) => ch === ' ' || ch === '\t';

/** A cell over `[start, end)` with surrounding spaces trimmed off. */
function trimmedCell(state: EditorState, start: number, end: number): Cell {
	let from = start;
	let to = end;
	while (from < to && isSpace(state.sliceDoc(from, from + 1))) from++;
	while (to > from && isSpace(state.sliceDoc(to - 1, to))) to--;
	// An empty cell's content goes after one space of padding, as in the `|  |` rows Tab adds.
	if (from === to) from = to = Math.min(start + 1, end);
	return { from, to, text: state.sliceDoc(from, to), end };
}

/** Splits a row `[from, to)` at its pipe positions into cells, dropping the outer pipes. */
function cellsBetween(state: EditorState, from: number, to: number, pipes: number[]): Cell[] {
	const bounds = [from - 1, ...pipes, to];
	let segments = bounds.slice(0, -1).map((bound, i) => ({ start: bound + 1, end: bounds[i + 1] }));

	const hasLeadingPipe = pipes[0] === from;
	if (hasLeadingPipe) segments = segments.slice(1);
	const last = segments.at(-1);
	const hasTrailingPipe =
		pipes.length > 0 && !!last && state.sliceDoc(last.start, last.end).trim() === '';
	if (hasTrailingPipe) segments = segments.slice(0, -1);

	// A row that is only a pipe still gets a cell, so the cursor has somewhere to go.
	if (segments.length === 0) return [trimmedCell(state, to, to)];
	return segments.map(({ start, end }) => trimmedCell(state, start, end));
}

function readRow(state: EditorState, row: SyntaxNode): Cell[] {
	const pipes: number[] = [];
	for (let child = row.firstChild; child; child = child.nextSibling) {
		if (child.name === 'TableDelimiter') pipes.push(child.from);
	}
	return cellsBetween(state, row.from, row.to, pipes);
}

function readAlignments(text: string): Alignment[] {
	const segments = text.trim().replace(/^\|/, '').replace(/\|$/, '').split('|');
	return segments.map((segment) => {
		const spec = segment.trim();
		const isLeft = spec.startsWith(':');
		const isRight = spec.endsWith(':');
		if (isLeft && isRight) return 'center';
		if (isLeft) return 'left';
		if (isRight) return 'right';
		return null;
	});
}

/** Reads a top-level GFM table node. Tables nested in quotes or lists return null. */
export function readTable(state: EditorState, table: SyntaxNode): TableModel | null {
	if (table.name !== 'Table' || table.parent?.name !== 'Document') return null;

	const rows: Cell[][] = [];
	let alignments: Alignment[] = [];
	for (let child = table.firstChild; child; child = child.nextSibling) {
		if (child.name === 'TableHeader' || child.name === 'TableRow') rows.push(readRow(state, child));
		else if (child.name === 'TableDelimiter')
			alignments = readAlignments(state.sliceDoc(child.from, child.to));
	}

	return {
		from: state.doc.lineAt(table.from).from,
		to: state.doc.lineAt(table.to).to,
		alignments,
		rows
	};
}
