import { describe, expect, test } from 'vitest';
import { markdownState } from '../../../tests/markdownState.js';
import { codeBlocksIn } from './model.js';

const slice = (doc: string, span: { from: number; to: number } | null) =>
	span && doc.slice(span.from, span.to);

/** Each code block in `doc`, with its parts as text. */
function blocksOf(doc: string) {
	return codeBlocksIn(markdownState(doc), 0, doc.length).map((block) => ({
		lines: slice(doc, block.lines),
		open: slice(doc, block.open),
		close: slice(doc, block.close),
		language: block.language,
		code: block.code
	}));
}

describe('codeBlocksIn', () => {
	test('reads a fenced block: its fence lines, language and code', () => {
		const doc = 'intro\n\n```js {.x}\nlet a\nlet b\n```\n\nend';

		expect(blocksOf(doc)).toEqual([
			{
				lines: '```js {.x}\nlet a\nlet b\n```',
				open: '```js {.x}',
				close: '```',
				language: 'js',
				code: 'let a\nlet b'
			}
		]);
	});

	test('reads a tilde fence without a language', () => {
		expect(blocksOf('~~~~\nx\n~~~~')).toEqual([
			{ lines: '~~~~\nx\n~~~~', open: '~~~~', close: '~~~~', language: '', code: 'x' }
		]);
	});

	test('reads an unclosed fence, which runs to the end of the document', () => {
		expect(blocksOf('```py\nx\ny')).toMatchObject([{ open: '```py', close: null, code: 'x\ny' }]);
	});

	test('reads an indented block, from the start of its first line', () => {
		expect(blocksOf('text\n\n    code\n    more')).toEqual([
			{ lines: '    code\n    more', open: null, close: null, language: '', code: 'code\nmore' }
		]);
	});

	test('reads an empty fenced block', () => {
		expect(blocksOf('```\n```')).toMatchObject([{ open: '```', close: '```', code: '' }]);
	});

	test('finds blocks nested in lists, marking only the fence, not the list marker', () => {
		expect(blocksOf('- ```py\n  x\n  ```')).toMatchObject([
			{ lines: '- ```py\n  x\n  ```', open: '```py', close: '```', language: 'py' }
		]);
	});

	test('copies code in a quote without its quote marks', () => {
		expect(blocksOf('> ```py\n> print(1)\n>   x\n> ```').map((b) => b.code)).toEqual([
			'print(1)\n  x'
		]);
	});

	test('unindents by columns, keeping what is left of a wider tab', () => {
		expect(blocksOf('- ```\n\tx\n  ```').map((b) => b.code)).toEqual(['  x']);
	});

	test('only returns blocks that overlap the range', () => {
		const doc = '```\na\n```\n\ntext\n\n```\nb\n```';
		const state = markdownState(doc);

		expect(codeBlocksIn(state, doc.indexOf('text'), doc.indexOf('text') + 4)).toEqual([]);
	});
});
