import { describe, expect, test } from 'vitest';
import { syntaxTree } from '@codemirror/language';
import { markdownState } from '../../../tests/markdownState.js';

/** `Name"text"` for every wiki-link node in `doc`. */
function wikiNodes(doc: string): string[] {
	const state = markdownState(doc);
	const nodes: string[] = [];
	syntaxTree(state).iterate({
		enter: ({ name, from, to }) => {
			if (name.startsWith('WikiLink')) nodes.push(`${name}${JSON.stringify(doc.slice(from, to))}`);
		}
	});
	return nodes;
}

describe('WikiLink', () => {
	test('parses a target', () => {
		expect(wikiNodes('see [[My Note]] here')).toEqual([
			'WikiLink"[[My Note]]"',
			'WikiLinkMark"[["',
			'WikiLinkTarget"My Note"',
			'WikiLinkMark"]]"'
		]);
	});

	test('parses an alias after a pipe', () => {
		expect(wikiNodes('[[note#Heading|shown]]')).toEqual([
			'WikiLink"[[note#Heading|shown]]"',
			'WikiLinkMark"[["',
			'WikiLinkTarget"note#Heading"',
			'WikiLinkMark"|"',
			'WikiLinkAlias"shown"',
			'WikiLinkMark"]]"'
		]);
	});

	test('reads an escaped pipe as the alias separator, as Obsidian does in tables', () => {
		expect(wikiNodes('[[Note\\|Alias]]')).toEqual([
			'WikiLink"[[Note\\\\|Alias]]"',
			'WikiLinkMark"[["',
			'WikiLinkTarget"Note"',
			'WikiLinkMark"\\\\|"',
			'WikiLinkAlias"Alias"',
			'WikiLinkMark"]]"'
		]);
	});

	test('treats an empty alias as no alias', () => {
		expect(wikiNodes('[[note|]]')).toEqual([
			'WikiLink"[[note|]]"',
			'WikiLinkMark"[["',
			'WikiLinkTarget"note"',
			'WikiLinkMark"|]]"'
		]);
	});

	test.each([
		['an empty target', '[[]]'],
		['an unclosed link', '[[note'],
		['a link across lines', '[[no\nte]]'],
		['inline code', '`[[note]]`']
	])('does not parse %s', (_, doc) => {
		expect(wikiNodes(doc)).toEqual([]);
	});
});
