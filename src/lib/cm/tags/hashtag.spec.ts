import { describe, expect, test } from 'vitest';
import { syntaxTree } from '@codemirror/language';
import { markdownState } from '../../../tests/markdownState.js';
import { tagAt } from './hashtag.js';

const tagsIn = (doc: string): string[] => {
	const found: string[] = [];
	syntaxTree(markdownState(doc)).iterate({
		enter: ({ name, from, to }) => {
			if (name === 'Hashtag') found.push(doc.slice(from, to));
		}
	});
	return found;
};

describe('Hashtag', () => {
	test.each([
		['a plain tag', 'see #idea here', ['#idea']],
		['a nested tag', '#project/dotmd', ['#project/dotmd']],
		['dashes, underscores and digits', '#to-do_2026', ['#to-do_2026']],
		['letters in any script', '#café #日本', ['#café', '#日本']],
		['several tags', '#a #b', ['#a', '#b']],
		['a tag ending at punctuation', 'done #ship.', ['#ship']],
		['a tag in a heading', '# Title #draft', ['#draft']],
		['a tag in a list item', '- buy milk #errand', ['#errand']]
	])('finds %s', (_label, doc, expected) => {
		expect(tagsIn(doc)).toEqual(expected);
	});

	test.each([
		['a heading mark', '# Heading'],
		['digits only', 'issue #123'],
		['a # inside a word', 'C#sharp and page#anchor'],
		['a URL fragment', 'https://x.dev/#top'],
		['an escaped #', '\\#nope'],
		['code', '`#nope`'],
		['a lone #', 'a # b']
	])('ignores %s', (_label, doc) => {
		expect(tagsIn(doc)).toEqual([]);
	});
});

describe('tagAt', () => {
	test('gives the tag name (without #) at a position, or null', () => {
		const state = markdownState('see #project/dotmd now');

		expect(tagAt(state, 6)).toEqual({ from: 4, to: 18, name: 'project/dotmd' });
		expect(tagAt(state, 1)).toBeNull();
	});
});
