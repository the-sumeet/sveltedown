import { describe, expect, test } from 'vitest';
import { EditorSelection, EditorState, type StateCommand } from '@codemirror/state';
import { markdownState } from '../../../tests/markdownState.js';
import {
	insertLink,
	toggleBold,
	toggleCode,
	toggleHighlight,
	toggleItalic,
	toggleStrikethrough
} from './commands.js';

/** Runs `command` on `doc`, where `|` marks the cursor and `[`…`]` a selection; returns the same notation. */
function run(command: StateCommand, marked: string): string {
	const anchor = marked.includes('[') ? marked.indexOf('[') : marked.indexOf('|');
	const head = marked.includes('[') ? marked.indexOf(']') - 1 : anchor;
	const doc = marked.replace(/[[\]|]/g, '');
	let state = markdownState(doc).update({ selection: EditorSelection.single(anchor, head) }).state;
	command({ state, dispatch: (tr) => (state = tr.state) });
	const { from, to } = state.selection.main;
	const text = state.doc.toString();
	return from === to
		? `${text.slice(0, from)}|${text.slice(from)}`
		: `${text.slice(0, from)}[${text.slice(from, to)}]${text.slice(to)}`;
}

describe('toggleBold', () => {
	test.each([
		['wraps a selection', 'a [word] b', 'a **[word]** b'],
		['unwraps a bold selection', 'a **[word]** b', 'a [word] b'],
		['unwraps when the selection includes the marks', 'a [**word**] b', 'a [word] b'],
		['unwraps the bold text the cursor is in', 'a **wo|rd** b', 'a wo|rd b'],
		['starts bold text at an empty cursor', 'a | b', 'a **|** b'],
		['bolds part of an italic word', 'a *[word]* b', 'a ***[word]*** b'],
		['unwraps bold text the cursor is right after', 'a **bold**| b', 'a bold| b'],
		['keeps spaces around a selection outside the marks', '[word ]next', '**[word]** next'],
		['ignores a selection of only spaces', 'a[  ]b', 'a  **|**b'],
		['bolds the word the cursor is in', 'a wo|rd b', 'a **wo|rd** b'],
		[
			'styles each paragraph of a selection across a blank line',
			'[hello\n\nworld]',
			'**[hello**\n\n**world]**'
		],
		['merges with bold text the selection overlaps', '[a **b]** c', '**[a b]** c'],
		['styles each list item of a selection', '- [a\n- b]', '- **[a**\n- **b]**'],
		[
			'styles a heading and the text under it separately',
			'[# Title\ntext]',
			'# **[Title**\n**text]**'
		]
	])('%s', (_label, before, after) => {
		expect(run(toggleBold, before)).toBe(after);
	});
});

describe('toggleItalic', () => {
	test.each([
		['wraps a selection', 'a [word] b', 'a *[word]* b'],
		['unwraps an italic selection', 'a *[word]* b', 'a [word] b'],
		['unwraps the italic text the cursor is in', 'a *wo|rd* b', 'a wo|rd b'],
		['italicises bold text without unbolding it', 'a **[word]** b', 'a ***[word]*** b'],
		['unwraps italic inside bold', 'a ***[word]*** b', 'a **[word]** b'],
		['italicises inside an empty bold pair', 'a **|**', 'a ***|***'],
		['italicises the bold word the cursor is at the start of', 'a **|b** c', 'a ***|b*** c'],
		['does nothing right after other marks it would break', 'a **b**| c', 'a **b**| c']
	])('%s', (_label, before, after) => {
		expect(run(toggleItalic, before)).toBe(after);
	});
});

describe('toggleStrikethrough and toggleCode', () => {
	test.each([
		[toggleStrikethrough, 'a [word] b', 'a ~~[word]~~ b'],
		[toggleStrikethrough, 'a ~~wo|rd~~ b', 'a wo|rd b'],
		[toggleCode, 'a [word] b', 'a `[word]` b'],
		[toggleCode, 'a `wo|rd` b', 'a wo|rd b'],
		[toggleCode, '[a `b` c]', '``[a `b` c]``'],
		[toggleCode, '[`b and c]', '`` [`b and c] ``'],
		[toggleHighlight, 'a [word] b', 'a ==[word]== b'],
		[toggleHighlight, 'a ==wo|rd== b', 'a wo|rd b']
	])('%#', (command, before, after) => {
		expect(run(command, before)).toBe(after);
	});
});

describe('insertLink', () => {
	test.each([
		[
			'links the selected text, with the cursor where the URL goes',
			'see [docs] now',
			'see [docs](|) now'
		],
		[
			'links a selected URL, with the cursor where the text goes',
			'see [https://x.dev] now',
			'see [|](https://x.dev) now'
		],
		['starts an empty link at the cursor', 'see | now', 'see [|]() now'],
		['leaves a selection across paragraphs alone', '[one\n\ntwo]', '[one\n\ntwo]'],
		['leaves a selection across list items alone', '- [a\n- b]', '- [a\n- b]']
	])('%s', (_label, before, after) => {
		expect(run(insertLink, before)).toBe(after);
	});
});

describe('in code', () => {
	test.each([
		['a cursor on a space', '```js\nfoo( | )\n```'],
		['a selection of spaces', '```js\nfoo([  ])\n```'],
		['a cursor in inline math', 'a $x |y$ b']
	])('does nothing for %s', (_label, doc) => {
		expect(run(toggleBold, doc)).toBe(doc);
	});
});

describe('formatting with several cursors', () => {
	test('applies to every selection', () => {
		let state = markdownState('one two', 0, [EditorState.allowMultipleSelections.of(true)]).update({
			selection: EditorSelection.create([EditorSelection.range(0, 3), EditorSelection.range(4, 7)])
		}).state;

		toggleBold({ state, dispatch: (tr) => (state = tr.state) });

		expect(state.doc.toString()).toBe('**one** **two**');
	});
});
