import { describe, expect, test } from 'vitest';
import { undo } from '@codemirror/commands';
import type { StateCommand } from '@codemirror/state';
import { markdownState } from '../../../tests/markdownState.js';
import { closeFence } from './commands.js';

function run(command: StateCommand, doc: string, cursor = doc.length) {
	let state = markdownState(doc, cursor);
	const handled = command({ state, dispatch: (tr) => (state = tr.state) });
	return { handled, doc: state.doc.toString(), cursor: state.selection.main.head, state };
}

describe('closeFence (Enter)', () => {
	test('closes a new fence, leaving the cursor on the line inside', () => {
		expect(run(closeFence, 'text\n\n```js')).toMatchObject({
			handled: true,
			doc: 'text\n\n```js\n\n```',
			cursor: 'text\n\n```js\n'.length
		});
	});

	test('closes with the same fence characters and length', () => {
		expect(run(closeFence, '~~~~').doc).toBe('~~~~\n\n~~~~');
	});

	test('keeps the indentation of a fence in a list item', () => {
		expect(run(closeFence, '- a\n\n  ```').doc).toBe('- a\n\n  ```\n  \n  ```');
	});

	test('brings the text after an unclosed fence back out of the block', () => {
		expect(run(closeFence, '```\nlater', 3).doc).toBe('```\n\n```\nlater');
	});

	test.each([
		['a block with a language', '```mermaid\ngraph TD\n```'],
		['a block without one', '```\ncode\n```']
	])('closes a new fence typed above %s, which would otherwise pair with it', (_, below) => {
		const doc = `\`\`\`py\n\n${below}`;

		expect(run(closeFence, doc, 5).doc).toBe(`\`\`\`py\n\n\`\`\`\n\n${below}`);
	});

	test.each([
		['a block of the other fence character', '```js\nx\n```\n\n~~~\n```\n~~~'],
		['inline code that starts a paragraph', '```js\nx\n```\n\n```x``` here'],
		['a fence in a list below', '```js\nx\n```\n\n- ```\n  y\n  ```']
	])('leaves a closed block alone when it is followed by %s', (_, doc) => {
		expect(run(closeFence, doc, 5).handled).toBe(false);
	});

	test('ignores fences of the other character when pairing', () => {
		expect(run(closeFence, '```\n~~~\n```', 3).handled).toBe(false);
	});

	test.each([
		['a closed fence', '```\nx\n```', 3],
		['the middle of the fence line', '```js', 4],
		['a paragraph', 'text', 4],
		['a line inside the code', '```\nx', 5]
	])('leaves Enter alone on %s', (_, doc, cursor) => {
		expect(run(closeFence, doc, cursor).handled).toBe(false);
	});

	test('is one undo step', () => {
		const { state } = run(closeFence, '```');
		let undone = state;
		undo({ state, dispatch: (tr) => (undone = tr.state) });

		expect(undone.doc.toString()).toBe('```');
	});
});
