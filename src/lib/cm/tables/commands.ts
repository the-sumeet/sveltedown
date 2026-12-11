import { isolateHistory } from '@codemirror/commands';
import { syntaxTree } from '@codemirror/language';
import type { EditorState, StateCommand } from '@codemirror/state';
import { readTable, type TableModel } from './model.js';

interface CellPosition {
	/** Row 0 is the header. */
	row: number;
	col: number;
}

type Target = (at: CellPosition, table: TableModel) => CellPosition;

/** Each cell of an added row: a space either side of where the cursor goes. */
const EMPTY_CELL = '  |';

/** The table's column count: its widest row, or its delimiter row. */
function columnCount(table: TableModel): number {
	return Math.max(table.alignments.length, ...table.rows.map((row) => row.length));
}

/** The document's top-level tables (the ones that render as a grid). */
export function topLevelTables(state: EditorState): TableModel[] {
	const tables: TableModel[] = [];
	for (let node = syntaxTree(state).topNode.firstChild; node; node = node.nextSibling) {
		const table = node.name === 'Table' ? readTable(state, node) : null;
		if (table) tables.push(table);
	}
	return tables;
}

/** The top-level table whose lines contain the main cursor, unless the editor is read-only. */
function editableTableAtCursor(state: EditorState): TableModel | null {
	if (state.readOnly) return null;
	const { head } = state.selection.main;
	return topLevelTables(state).find((table) => table.from <= head && head <= table.to) ?? null;
}

function cellAtCursor(state: EditorState, table: TableModel): CellPosition {
	const { head } = state.selection.main;
	const lineIndex = state.doc.lineAt(head).number - state.doc.lineAt(table.from).number;
	// The delimiter row (line 1) counts as the end of the header.
	if (lineIndex === 1) return { row: 0, col: columnCount(table) - 1 };
	const row = Math.max(0, lineIndex - 1);
	const col = table.rows[row].findIndex((cell) => head <= cell.end);
	return { row, col: col < 0 ? table.rows[row].length - 1 : col };
}

/**
 * Moves to the end of the target cell. The table's Markdown is left exactly as written;
 * the only edit is appending an empty row when the target is past the last one, and that
 * is its own undo step, never merged with the typing before or after it.
 */
function moveTo(target: Target): StateCommand {
	return ({ state, dispatch }) => {
		const table = editableTableAtCursor(state);
		if (!table) return false;

		const columns = columnCount(table);
		const to = target(cellAtCursor(state, table), table);
		const row = table.rows[to.row];
		if (row) {
			// A short row has no cell in this column: go to the end of its last one.
			const cell = row[to.col] ?? row[row.length - 1];
			dispatch(state.update({ selection: { anchor: cell.to }, scrollIntoView: true }));
			return true;
		}

		const newRow = `\n|${EMPTY_CELL.repeat(columns)}`;
		const cellStart = table.to + '\n|'.length + to.col * EMPTY_CELL.length + ' '.length;
		dispatch(
			state.update({
				changes: { from: table.to, insert: newRow },
				selection: { anchor: cellStart },
				scrollIntoView: true,
				userEvent: 'input',
				annotations: isolateHistory.of('full')
			})
		);
		return true;
	};
}

/** Tab: the next cell, wrapping to the next row after the current row's last cell. */
export const nextCell = moveTo(({ row, col }, table) =>
	col + 1 < table.rows[row].length ? { row, col: col + 1 } : { row: row + 1, col: 0 }
);

/** Shift-Tab: the previous cell, wrapping to the row above; stays in the first cell. */
export const previousCell = moveTo(({ row, col }, table) => {
	if (col > 0) return { row, col: col - 1 };
	return row > 0 ? { row: row - 1, col: table.rows[row - 1].length - 1 } : { row, col };
});

const moveToNextRow = moveTo(({ row, col }) => ({ row: row + 1, col }));

/**
 * Enter: the same column in the next row, adding a row past the end. Like list
 * continuation, Enter on an empty last row removes it and continues below the table, and
 * Enter at the very start of the table is left to insert a normal newline.
 */
export const nextRow: StateCommand = (target) => {
	const { state, dispatch } = target;
	const table = editableTableAtCursor(state);
	const { head } = state.selection.main;
	if (!table || head === table.from) return false;

	const lastRow = table.rows[table.rows.length - 1];
	const isOnLastRow = state.doc.lineAt(head).to === table.to;
	const isLastRowEmpty = table.rows.length > 1 && lastRow.every((cell) => cell.text === '');
	if (!isOnLastRow || !isLastRowEmpty) return moveToNextRow(target);

	// A blank line ends the table, so the next line starts a new paragraph.
	const line = state.doc.lineAt(table.to);
	dispatch(
		state.update({
			changes: { from: line.from, to: line.to, insert: '\n' },
			selection: { anchor: line.from + 1 },
			scrollIntoView: true,
			userEvent: 'input',
			annotations: isolateHistory.of('full')
		})
	);
	return true;
};
