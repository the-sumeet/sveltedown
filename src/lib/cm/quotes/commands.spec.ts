import { describe, expect, test } from 'vitest';
import { EditorSelection, EditorState, type StateCommand } from '@codemirror/state';
import { markdownState } from '../../../tests/markdownState.js';
import { exitQuote } from './commands.js';

function run(command: StateCommand, doc: string, anchor: number) {
	let state = markdownState(doc).update({ selection: { anchor } }).state;
	const handled = command({ state, dispatch: (tr) => (state = tr.state) });
	return { handled, doc: state.doc.toString(), cursor: state.selection.main.head };
}

describe('exitQuote', () => {
	// A line right after a quote's text would join it (a lazy continuation), so a blank line,
	// or a blank `>` line one level out, separates the quote from what follows.
	test('ends a quote from an empty quoted line, leaving a blank line', () => {
		const doc = '> a\n> ';

		expect(run(exitQuote, doc, doc.length)).toEqual({ handled: true, doc: '> a\n\n', cursor: 5 });
	});

	test('clears a quote that is only its marker, without adding a line', () => {
		expect(run(exitQuote, '> ', 2)).toEqual({ handled: true, doc: '', cursor: 0 });
		expect(run(exitQuote, 'a\n\n> ', 5)).toEqual({ handled: true, doc: 'a\n\n', cursor: 3 });
	});

	test('leaves several cursors to Enter, so none is dropped', () => {
		let state = markdownState('> a\n> \nfoo', 0, [
			EditorState.allowMultipleSelections.of(true)
		]).update({
			selection: EditorSelection.create([EditorSelection.cursor(6), EditorSelection.cursor(10)])
		}).state;

		expect(exitQuote({ state, dispatch: (tr) => (state = tr.state) })).toBe(false);
	});

	test('steps out one level from an empty nested line', () => {
		const doc = '> > a\n> > ';

		expect(run(exitQuote, doc, doc.length)).toEqual({
			handled: true,
			doc: '> > a\n>\n> ',
			cursor: 10
		});
	});

	test.each([
		['a line with text', '> a', 3],
		['the middle of the marks', '> > ', 2],
		['a line outside quotes', 'a\n', 2],
		['an empty list item in a quote (lists handle it)', '> - a\n> - ', 10],
		['a blank line between quoted lines', '> a\n> \n> b', 6],
		['an empty line in a code block in a quote', '> ```js\n> \n> ```', 10]
	])('leaves %s to Enter', (_label, doc, cursor) => {
		expect(run(exitQuote, doc, cursor).handled).toBe(false);
	});
});
