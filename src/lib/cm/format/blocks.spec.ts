import { describe, expect, test } from 'vitest';
import { undo } from '@codemirror/commands';
import { EditorSelection, type StateCommand } from '@codemirror/state';
import { markdownState } from '../../../tests/markdownState.js';
import {
	calloutCommand,
	insertCallout,
	insertMathBlock,
	insertRule,
	insertTable,
	tableCommand,
	setHeading,
	toggleBulletList,
	toggleCodeBlock,
	toggleOrderedList,
	toggleQuote,
	toggleTaskList
} from './blocks.js';

/** Runs `command` on `doc` (`|` the cursor, `[`…`]` a selection); returns the doc with `|` at the cursor. */
function run(command: StateCommand, marked: string): string {
	const anchor = marked.includes('[') ? marked.indexOf('[') : marked.indexOf('|');
	const head = marked.includes('[') ? marked.indexOf(']') - 1 : anchor;
	const doc = marked.replace(/[[\]|]/g, '');
	let state = markdownState(doc).update({ selection: EditorSelection.single(anchor, head) }).state;
	command({ state, dispatch: (tr) => (state = tr.state) });
	const text = state.doc.toString();
	const pos = state.selection.main.head;
	return `${text.slice(0, pos)}|${text.slice(pos)}`;
}

/** Runs `command` with the cursor at `pos` in a doc that may itself contain `[`, `]` or `|`. */
function docAfter(command: StateCommand, doc: string, pos: number): string {
	let state = markdownState(doc, pos);
	command({ state, dispatch: (tr) => (state = tr.state) });
	return state.doc.toString();
}

describe('setHeading', () => {
	test.each([
		['makes a paragraph a heading', 2, 'Ti|tle', '## Ti|tle'],
		['changes the level', 1, '### Ti|tle', '# Ti|tle'],
		['turns a heading back into a paragraph', 0, '## Ti|tle', 'Ti|tle'],
		['replaces a list marker', 2, '- Ti|tle', '## Ti|tle'],
		['leaves quote marks in place', 2, '> Ti|tle', '> ## Ti|tle']
	])('%s', (_label, level, before, after) => {
		expect(run(setHeading(level), before)).toBe(after);
	});
});

describe('lists', () => {
	test.each([
		['bullets every selected line', toggleBulletList, '[one\ntwo]', '- one\n- two|'],
		['takes bullets off when all have them', toggleBulletList, '[- one\n- two]', 'one\ntwo|'],
		['numbers lines in order', toggleOrderedList, '[one\ntwo]', '1. one\n2. two|'],
		['turns bullets into tasks', toggleTaskList, '- on|e', '- [ ] on|e'],
		['turns a heading into a bullet', toggleBulletList, '## on|e', '- on|e'],
		['keeps indentation', toggleBulletList, '  on|e', '  - on|e'],
		['skips blank lines', toggleBulletList, '[one\n\ntwo]', '- one\n\n- two|']
	])('%s', (_label, command, before, after) => {
		expect(run(command, before)).toBe(after);
	});
});

test('turns tasks into numbers', () => {
	expect(docAfter(toggleOrderedList, '- [x] one', 7)).toBe('1. one');
});

describe('toggleQuote', () => {
	test.each([
		['quotes lines', '[one\ntwo]', '> one\n> two|'],
		['unquotes them', '[> one\n> two]', 'one\ntwo|']
	])('%s', (_label, before, after) => {
		expect(run(toggleQuote, before)).toBe(after);
	});
});

describe('toggleCodeBlock', () => {
	test('fences the selected lines', () => {
		expect(run(toggleCodeBlock, '[a\nb]')).toBe('```\na\nb|\n```');
	});

	test('unfences a block the cursor is in', () => {
		expect(run(toggleCodeBlock, '```\na|\n```')).toBe('a|');
	});

	test('opens an empty block on an empty line', () => {
		expect(run(toggleCodeBlock, 'x\n\n|')).toBe('x\n\n```\n|\n```');
	});
});

describe('tableCommand', () => {
	const cursorIn = (command: StateCommand, doc: string) => {
		let state = markdownState(doc, doc.length);
		command({ state, dispatch: (tr) => (state = tr.state) });
		return [state.doc.toString(), state.selection.main.head] as const;
	};

	test('makes a header row and rows - 1 body rows, with the cursor in the first header cell', () => {
		const [doc, head] = cursorIn(tableCommand(3, 4), '');

		expect(doc).toBe(
			'| Column 1 | Column 2 | Column 3 | Column 4 |\n' +
				'| --- | --- | --- | --- |\n' +
				'| | | | |\n' +
				'| | | | |\n'
		);
		expect(doc.slice(head, head + 8)).toBe('Column 1');
	});

	test('a 1×1 table is just a header', () => {
		expect(cursorIn(tableCommand(1, 1), '')[0]).toBe('| Column 1 |\n| --- |\n');
	});

	test('clamps sizes to 1–20', () => {
		const [doc] = cursorIn(tableCommand(0, 50), '');

		expect(doc.split('\n')[0].match(/Column/g)).toHaveLength(20);
		expect(doc.trimEnd().split('\n')).toHaveLength(2);
	});
});

describe('calloutCommand', () => {
	test('inserts a callout of the kind, the cursor on its body line', () => {
		let state = markdownState('Text', 4);
		calloutCommand('warning')({ state, dispatch: (tr) => (state = tr.state) });

		expect(state.doc.toString()).toBe('Text\n\n> [!warning]\n> \n');
		expect(state.doc.lineAt(state.selection.main.head).text).toBe('> ');
		expect(state.selection.main.head).toBe(state.doc.lineAt(state.selection.main.head).to);
	});
});

describe('inserts', () => {
	test.each([
		['a table', insertTable, 'Text|', 'Text\n\n| Column 1 | Column 2 |\n| --- | --- |\n| | |\n'],
		['a math block', insertMathBlock, 'Text|', 'Text\n\n$$\n\n$$\n'],
		['a callout', insertCallout, 'Text|', 'Text\n\n> [!note]\n> \n'],
		['a rule', insertRule, 'Text|', 'Text\n\n---\n']
	])('%s as its own block after the line', (_label, command, before, after) => {
		expect(docAfter(command, before.replace('|', ''), before.indexOf('|'))).toBe(after);
	});

	test('leave one blank line before a following block, not two', () => {
		expect(docAfter(insertRule, 'end\n\nnext', 3)).toBe('end\n\n---\n\nnext');
	});

	test('keep a blank line before following text that has none', () => {
		expect(docAfter(insertRule, 'end\nnext', 3)).toBe('end\n\n---\n\nnext');
	});

	test('use the line itself when it is empty', () => {
		expect(docAfter(insertRule, 'a\n\n', 3)).toBe('a\n\n---\n');
	});
});

test('each command is one undo step', () => {
	let state = markdownState('one\ntwo').update({ selection: EditorSelection.single(0, 7) }).state;
	toggleBulletList({ state, dispatch: (tr) => (state = tr.state) });

	undo({ state, dispatch: (tr) => (state = tr.state) });

	expect(state.doc.toString()).toBe('one\ntwo');
});
