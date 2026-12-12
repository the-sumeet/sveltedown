import { describe, expect, test } from 'vitest';
import { minimalChange } from './diff.js';

describe('minimalChange', () => {
	test.each([
		['an insertion at the start', 'alpha', 'X alpha', { from: 0, to: 0, insert: 'X ' }],
		['an insertion in the middle', 'ab', 'aXb', { from: 1, to: 1, insert: 'X' }],
		['a deletion', 'abcd', 'ad', { from: 1, to: 3, insert: '' }],
		['a replacement', 'cat', 'cot', { from: 1, to: 2, insert: 'o' }],
		['repeated letters', 'aaa', 'aaaa', { from: 3, to: 3, insert: 'a' }],
		['no change', 'same', 'same', { from: 4, to: 4, insert: '' }]
	])('covers %s', (_label, from, to, expected) => {
		expect(minimalChange(from, to)).toEqual(expected);
	});
});
