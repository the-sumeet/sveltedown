import { describe, expect, test } from 'vitest';
import { undo } from '@codemirror/commands';
import { EditorSelection, EditorState, type StateCommand } from '@codemirror/state';
import { markdownState } from '../../../tests/markdownState.js';
import { exitList, indentListItem, outdentListItem, toggleTask, toggleTasks } from './commands.js';

function run(command: StateCommand, doc: string, anchor: number, head = anchor) {
	let state = markdownState(doc).update({ selection: { anchor, head } }).state;
	const handled = command({ state, dispatch: (tr) => (state = tr.state) });
	return { handled, doc: state.doc.toString(), cursor: state.selection.main.head, state };
}

const at = (doc: string, text: string) => doc.indexOf(text);

describe('toggleTask', () => {
	test.each([
		['checks an open task', '- [ ] a', '- [x] a'],
		['unchecks a done task', '- [X] a', '- [ ] a']
	])('%s', (_, doc, expected) => {
		const state = markdownState(doc, doc.length);

		const spec = toggleTask(state, 2);

		expect(spec && state.update(spec).state.doc.toString()).toBe(expected);
	});

	test('does nothing where there is no task', () => {
		expect(toggleTask(markdownState('- a'), 0)).toBeNull();
	});

	test('does nothing in a read-only editor', () => {
		const state = markdownState('- [ ] a', 0, [EditorState.readOnly.of(true)]);

		expect(toggleTask(state, 2)).toBeNull();
	});
});

describe('toggleTasks (Mod-Enter)', () => {
	test('toggles a task once when several cursors are on its line', () => {
		let state = markdownState('- [ ] buy milk', 0, [EditorState.allowMultipleSelections.of(true)]);
		state = state.update({
			selection: EditorSelection.create([EditorSelection.cursor(8), EditorSelection.cursor(12)])
		}).state;

		toggleTasks({ state, dispatch: (tr) => (state = tr.state) });

		expect(state.doc.toString()).toBe('- [x] buy milk');
	});

	test('toggles the task on the cursor line, leaving the cursor', () => {
		expect(run(toggleTasks, '- [ ] a\n- [ ] b', 9)).toMatchObject({
			handled: true,
			doc: '- [ ] a\n- [x] b',
			cursor: 9
		});
	});

	test('checks every selected task if any is open, else unchecks them all', () => {
		expect(run(toggleTasks, '- [x] a\n- [ ] b', 0, 14).doc).toBe('- [x] a\n- [x] b');
		expect(run(toggleTasks, '- [x] a\n- [x] b', 0, 14).doc).toBe('- [ ] a\n- [ ] b');
	});

	test('one undo reverts it', () => {
		const { state } = run(toggleTasks, '- [ ] a', 7);
		let next = state;

		undo({ state, dispatch: (tr) => (next = tr.state) });

		expect(next.doc.toString()).toBe('- [ ] a');
	});

	test('is not handled off task lines, so Mod-Enter keeps its default', () => {
		expect(run(toggleTasks, '- a\ntext', 5).handled).toBe(false);
	});
});

describe('indentListItem (Tab)', () => {
	test('nests an item, with its children, under the item above', () => {
		const doc = '- a\n- b\n  - c\n- d';

		expect(run(indentListItem, doc, at(doc, 'b'))).toMatchObject({
			handled: true,
			doc: '- a\n  - b\n    - c\n- d',
			cursor: at('- a\n  - b', 'b')
		});
	});

	test("indents by the item above's marker width", () => {
		const doc = '1. a\n2. b';

		expect(run(indentListItem, doc, doc.length).doc).toBe('1. a\n   2. b');
	});

	test('takes continuation lines along', () => {
		const doc = '- a\n- b\n  more';

		expect(run(indentListItem, doc, at(doc, 'b')).doc).toBe('- a\n  - b\n    more');
	});

	test('acts on the item whose line the cursor is at the very start of', () => {
		const doc = '- z\n- a\n  - b';

		expect(run(indentListItem, doc, at(doc, '  - b')).doc).toBe(doc);
	});

	test('nests every selected item', () => {
		const doc = '- z\n- a\n- b';

		expect(run(indentListItem, doc, at(doc, 'a'), doc.length).doc).toBe('- z\n  - a\n  - b');
	});

	test('indents tab-indented items with a tab', () => {
		const doc = '- a\n\t- b\n\t- c';

		expect(run(indentListItem, doc, doc.length).doc).toBe('- a\n\t- b\n\t\t- c');
	});

	test('is not handled in code inside an item, so Tab indents the code', () => {
		const doc = '- z\n- a\n\n  ```\n  code\n  ```';

		expect(run(indentListItem, doc, at(doc, 'code')).handled).toBe(false);
	});

	test('does nothing (but keeps Tab) for a first item, which cannot nest', () => {
		expect(run(indentListItem, '- a\n- b', 2)).toMatchObject({ handled: true, doc: '- a\n- b' });
	});

	test('is not handled outside lists', () => {
		expect(run(indentListItem, 'text', 0).handled).toBe(false);
	});
});

describe('outdentListItem (Shift-Tab)', () => {
	test('moves an item, with its children, out to its parent level', () => {
		const doc = '- a\n  - b\n    - c';

		expect(run(outdentListItem, doc, at(doc, 'b'))).toMatchObject({
			handled: true,
			doc: '- a\n- b\n  - c',
			cursor: at('- a\n- b', 'b')
		});
	});

	test("outdents by the parent's marker width", () => {
		const doc = '1. a\n   - b';

		expect(run(outdentListItem, doc, doc.length).doc).toBe('1. a\n- b');
	});

	test('outdents an item indented further than its parent needs', () => {
		const doc = '- a\n    - b';

		expect(run(outdentListItem, doc, doc.length).doc).toBe('- a\n- b');
	});

	test('outdents a tab-indented item by one level', () => {
		const doc = '- a\n\t- b\n\t\t- c';

		expect(run(outdentListItem, doc, doc.length).doc).toBe('- a\n\t- b\n\t- c');
	});

	test('outdents every selected item', () => {
		const doc = '- a\n  - b\n  - c';

		expect(run(outdentListItem, doc, at(doc, 'b'), doc.length).doc).toBe('- a\n- b\n- c');
	});

	test('does nothing (but keeps Shift-Tab) at the top level', () => {
		expect(run(outdentListItem, '- a', 2)).toMatchObject({ handled: true, doc: '- a' });
	});

	test('is not handled outside lists', () => {
		expect(run(outdentListItem, 'text', 0).handled).toBe(false);
	});
});

describe('exitList (Enter on an empty last item)', () => {
	test('ends the list with a blank line, so the next text is not part of the last item', () => {
		const doc = '- a\n- ';

		expect(run(exitList, doc, doc.length)).toMatchObject({
			handled: true,
			doc: '- a\n\n',
			cursor: '- a\n\n'.length
		});
	});

	test('works for an empty ordered item, or one with only a task marker', () => {
		expect(run(exitList, '1. a\n2. ', 8).doc).toBe('1. a\n\n');
		expect(run(exitList, '- [ ] a\n- [ ] ', 14).doc).toBe('- [ ] a\n\n');
	});

	test.each([
		['an item with text', '- a\n- b', 7],
		['an empty item followed by another', '- a\n- \n- c', 6],
		['an empty nested item', '- a\n  - ', 8],
		['a line outside lists', 'text', 4]
	])('leaves %s to the default Enter', (_, doc, cursor) => {
		expect(run(exitList, doc, cursor).handled).toBe(false);
	});
});
