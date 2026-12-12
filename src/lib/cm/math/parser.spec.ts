import { describe, expect, test } from 'vitest';
import { syntaxTree } from '@codemirror/language';
import { markdownState } from '../../../tests/markdownState.js';

/** Math nodes (and anything parsed inside them) as `Name:text`. */
function nodesOf(doc: string, names = /Math|Emphasis|Hashtag/): string[] {
	const found: string[] = [];
	syntaxTree(markdownState(doc)).iterate({
		enter: ({ name, from, to }) => {
			if (names.test(name)) found.push(`${name}:${doc.slice(from, to)}`);
		}
	});
	return found;
}

describe('inline math', () => {
	test('parses $…$ with its marks, and nothing inside it', () => {
		expect(nodesOf('so $a_b_c #x$ ok')).toEqual([
			'InlineMath:$a_b_c #x$',
			'InlineMathMark:$',
			'InlineMathMark:$'
		]);
	});

	test('skips escaped dollars inside', () => {
		expect(nodesOf('$a \\$ b$')[0]).toBe('InlineMath:$a \\$ b$');
	});

	test.each([
		['prices', 'costs $5 and $10'],
		['a space after the opening $', '$ x$'],
		['a space before the closing $', '$x $'],
		['a digit after the closing $', '$x$5'],
		['an escaped opening $', '\\$x$'],
		['code', '`$x$`'],
		['an empty pair', '$$ is not inline'],
		['math across a line break', 'Let $a +\nb$ be']
	])('ignores %s', (_label, doc) => {
		expect(nodesOf(doc, /InlineMath$/)).toEqual([]);
	});
});

test('reads $$…$$ inside a paragraph as one formula, not $ + math + $', () => {
	expect(nodesOf('Area is $$\\pi r^2$$ here', /InlineMath/)).toEqual([
		'InlineMath:$$\\pi r^2$$',
		'InlineMathMark:$$',
		'InlineMathMark:$$'
	]);
});

describe('block math', () => {
	test('parses $$ lines through the closing $$', () => {
		expect(nodesOf('text\n$$\nx^2\n$$\nafter', /BlockMath/)).toEqual([
			'BlockMath:$$\nx^2\n$$',
			'BlockMathMark:$$',
			'BlockMathMark:$$'
		]);
	});

	test('parses a block on one line', () => {
		expect(nodesOf('$$ e = mc^2 $$', /BlockMath$/)).toEqual(['BlockMath:$$ e = mc^2 $$']);
	});

	test('runs an unclosed block to the end, like an unclosed code fence', () => {
		expect(nodesOf('$$\nx\ny', /BlockMath/)).toEqual(['BlockMath:$$\nx\ny', 'BlockMathMark:$$']);
	});

	test('reads nothing inside as Markdown', () => {
		expect(nodesOf('$$\na_b_c\n# not a heading\n$$', /Emphasis|ATXHeading/)).toEqual([]);
	});

	test('is only parsed at the top level', () => {
		expect(nodesOf('> $$\n> x\n> $$', /BlockMath$/)).toEqual([]);
	});
});
