import { describe, expect, test } from 'vitest';
import { markdownState } from '../../../tests/markdownState.js';
import { mathBlocks } from './model.js';

const blocksOf = (doc: string) =>
	mathBlocks(markdownState(doc)).map(({ from, to, tex }) => ({ text: doc.slice(from, to), tex }));

describe('mathBlocks', () => {
	test('finds $$ blocks and ```math fences with their TeX', () => {
		expect(blocksOf('a\n\n$$\nx^2\n$$\n\n```math\ny\n```\n\n$$ z $$')).toEqual([
			{ text: '$$\nx^2\n$$', tex: 'x^2' },
			{ text: '```math\ny\n```', tex: 'y' },
			{ text: '$$ z $$', tex: 'z' }
		]);
	});

	test.each([
		['an unclosed $$ block', '$$\nx'],
		['an unclosed math fence', '```math\nx'],
		['a fence in another language', '```js\nx\n```'],
		['a math fence in a list', '- ```math\n  x\n  ```']
	])('leaves out %s', (_label, doc) => {
		expect(blocksOf(doc)).toEqual([]);
	});
});
