import { describe, expect, test } from 'vitest';
import { EditorState, type StateCommand, type Transaction } from '@codemirror/state';
import { undo } from '@codemirror/commands';
import { markdownState } from '../../../tests/markdownState.js';
import { nextCell, nextRow, previousCell } from './commands.js';

const TABLE = '| a | b |\n| - | - |\n| 1 | 2 |';
const NEW_ROW = '|  |  |';

function run(command: StateCommand, doc: string, cursor: number, readOnly = false) {
	let state = markdownState(doc, cursor, readOnly ? [EditorState.readOnly.of(true)] : []);
	const handled = command({ state, dispatch: (tr) => (state = tr.state) });
	return { handled, doc: state.doc.toString(), cursor: state.selection.main.head };
}

/** Cursor position at the end of the first occurrence of `text` in `doc`. */
const after = (doc: string, text: string) => doc.indexOf(text) + text.length;

/** Start of the last line, where an added row goes. */
const newRowStart = (doc: string) => doc.lastIndexOf('\n') + 1;

describe('nextCell (Tab)', () => {
	test('moves to the end of the next cell without changing the table', () => {
		expect(run(nextCell, TABLE, 2)).toEqual({
			handled: true,
			doc: TABLE,
			cursor: after(TABLE, 'b')
		});
	});

	test('wraps to the first cell of the next row', () => {
		expect(run(nextCell, TABLE, TABLE.indexOf('b'))).toEqual({
			handled: true,
			doc: TABLE,
			cursor: after(TABLE, '1')
		});
	});

	test('keeps a long or unaligned table exactly as written', () => {
		const doc =
			'| Element | Syntax |\n| :-- | --: |\n| Tables | [GFM](https://github.github.com/gfm/) |';

		expect(run(nextCell, doc, 3).doc).toBe(doc);
	});

	test('after the last cell, adds an empty row and moves into it', () => {
		const { doc, cursor } = run(nextCell, TABLE, TABLE.indexOf('2'));

		expect(doc).toBe(`${TABLE}\n${NEW_ROW}`);
		expect(cursor).toBe(newRowStart(doc) + '| '.length);
	});

	test('wraps at the end of a short row instead of getting stuck', () => {
		const doc = '| a | b | c |\n| - | - | - |\n| 1 |\n| x | y | z |';

		expect(run(nextCell, doc, after(doc, '1')).cursor).toBe(after(doc, 'x'));
	});

	test('moves into a row that is only a pipe without failing', () => {
		const doc = `${TABLE}\n|`;

		expect(run(nextCell, doc, after(doc, '2'))).toEqual({
			handled: true,
			doc,
			cursor: doc.length
		});
	});

	test('from the delimiter row, moves to the first body cell', () => {
		expect(run(nextCell, TABLE, TABLE.indexOf('-')).cursor).toBe(after(TABLE, '1'));
	});
});

describe('previousCell (Shift-Tab)', () => {
	test('moves to the end of the previous cell, wrapping to the row above', () => {
		expect(run(previousCell, TABLE, TABLE.indexOf('1')).cursor).toBe(after(TABLE, 'b'));
	});

	test('wraps to the last cell of a short row above', () => {
		const doc = '| a | b | c |\n| - | - | - |\n| 1 |\n| x | y | z |';

		expect(run(previousCell, doc, after(doc, 'x')).cursor).toBe(after(doc, '1'));
	});

	test('stays in the first cell', () => {
		expect(run(previousCell, TABLE, 2).cursor).toBe(after(TABLE, 'a'));
	});
});

describe('nextRow (Enter)', () => {
	test('moves to the same column in the next row', () => {
		expect(run(nextRow, TABLE, TABLE.indexOf('b')).cursor).toBe(after(TABLE, '2'));
	});

	test('below the last row, adds an empty row in the same column', () => {
		const { doc, cursor } = run(nextRow, TABLE, TABLE.indexOf('2'));

		expect(doc).toBe(`${TABLE}\n${NEW_ROW}`);
		expect(cursor).toBe(newRowStart(doc) + '|  | '.length);
	});
});

describe('nextRow (Enter) leaving the table', () => {
	test('on an empty last row, removes it and continues below the table', () => {
		const doc = `${TABLE}\n${NEW_ROW}`;

		expect(run(nextRow, doc, newRowStart(doc) + 2)).toEqual({
			handled: true,
			doc: `${TABLE}\n\n`,
			cursor: TABLE.length + 2
		});
	});

	test('at the very start of the table, leaves Enter to insert a normal newline', () => {
		const doc = `text\n\n${TABLE}`;
		const start = doc.indexOf('|');

		expect(run(nextRow, doc, start)).toEqual({ handled: false, doc, cursor: start });
	});
});

describe('undo', () => {
	test('undoes an added row on its own, not merged with the typing around it', () => {
		// Arrange: type in the last cell, Tab to add a row, type again, all within the grouping delay
		let state = markdownState(TABLE, after(TABLE, '2'));
		const dispatch = (tr: Transaction) => {
			state = tr.state;
		};
		const type = (text: string) =>
			dispatch(
				state.update({
					changes: { from: state.selection.main.head, insert: text },
					selection: { anchor: state.selection.main.head + text.length },
					userEvent: 'input.type'
				})
			);
		type('x');
		const afterTyping = state.doc.toString();
		nextCell({ state, dispatch });
		const afterTab = state.doc.toString();
		type('y');

		// Act + Assert: each undo steps back exactly one of the three edits
		undo({ state, dispatch });
		expect(state.doc.toString()).toBe(afterTab);
		undo({ state, dispatch });
		expect(state.doc.toString()).toBe(afterTyping);
	});
});

describe('outside a table', () => {
	test.each([
		['nextCell', nextCell],
		['previousCell', previousCell],
		['nextRow', nextRow]
	])('%s does nothing', (_name, command) => {
		const doc = `text\n\n${TABLE}`;

		expect(run(command, doc, 2)).toEqual({ handled: false, doc, cursor: 2 });
	});

	test('a read-only editor is left alone', () => {
		expect(run(nextCell, TABLE, 2, true)).toEqual({ handled: false, doc: TABLE, cursor: 2 });
	});
});
