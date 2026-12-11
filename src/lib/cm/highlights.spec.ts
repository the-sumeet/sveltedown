import { describe, expect, test } from 'vitest';
import { markdownState } from '../../tests/markdownState.js';
import { syntaxTree } from '@codemirror/language';

/** Highlight and mark nodes as `Name:text`. */
function nodesOf(doc: string): string[] {
	const found: string[] = [];
	syntaxTree(markdownState(doc)).iterate({
		enter: ({ name, from, to }) => {
			if (name === 'Highlight' || name === 'HighlightMark')
				found.push(`${name}:${doc.slice(from, to)}`);
		}
	});
	return found;
}

describe('Highlight', () => {
	test('parses ==text== with its marks', () => {
		expect(nodesOf('a ==marked== b')).toEqual([
			'Highlight:==marked==',
			'HighlightMark:==',
			'HighlightMark:=='
		]);
	});

	test('can hold other inline styles', () => {
		expect(nodesOf('==**bold** too==')[0]).toBe('Highlight:==**bold** too==');
	});

	test.each([
		['spaces inside the marks', 'a == not == b'],
		['three equals signs', 'a ===x=== b'],
		['an unclosed mark', 'a ==open'],
		['code', '`==x==`']
	])('ignores %s', (_label, doc) => {
		expect(nodesOf(doc)).toEqual([]);
	});
});
