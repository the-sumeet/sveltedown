import { describe, expect, test } from 'vitest';
import { findNode, markdownState } from '../../../tests/markdownState.js';
import { readTable } from './model.js';
import { safeHref } from '../url.js';
import { cellContent } from './inline.js';

/** Inline content of the single body cell of a one-column table. */
const contentOf = (cellMarkdown: string) => {
	const state = markdownState(`| h |\n| - |\n| ${cellMarkdown} |`);
	const table = readTable(state, findNode(state, 'Table'));
	if (!table) throw new Error('not a table');
	return cellContent(state, table.rows[1][0]);
};

const text = (value: string) => ({ type: 'text', text: value });

describe('cellContent', () => {
	test('plain text', () => {
		expect(contentOf('hello')).toEqual([text('hello')]);
	});

	test('an empty cell has no content', () => {
		expect(contentOf('')).toEqual([]);
	});

	test('bold, italic, strikethrough and code become elements without their marks', () => {
		expect(contentOf('a **b** *c* ~~d~~ `e`')).toEqual([
			text('a '),
			{ type: 'strong', children: [text('b')] },
			text(' '),
			{ type: 'em', children: [text('c')] },
			text(' '),
			{ type: 'del', children: [text('d')] },
			text(' '),
			{ type: 'code', children: [text('e')] }
		]);
	});

	test('highlights become marks, and tags tags', () => {
		expect(contentOf('==hi== #idea')).toEqual([
			{ type: 'mark', children: [text('hi')] },
			text(' '),
			{ type: 'tag', name: 'idea' }
		]);
	});

	test('a wiki link becomes a link to its note', () => {
		expect(contentOf('see [[note#h]]')).toEqual([
			text('see '),
			{ type: 'link', href: null, target: 'note#h', kind: 'wiki', children: [text('note#h')] }
		]);
	});

	test('an aliased wiki link shows its alias, with the escaped pipe kept out of the target', () => {
		expect(contentOf('[[Note\\|Alias]]')).toEqual([
			{ type: 'link', href: null, target: 'Note', kind: 'wiki', children: [text('Alias')] }
		]);
	});

	test('entity references are decoded', () => {
		expect(contentOf('x &amp; y')).toEqual([text('x '), text('&'), text(' y')]);
	});

	test('an undefined reference stays as text', () => {
		expect(contentOf('[z]')).toEqual([text('[z]')]);
	});

	test('links open the same targets as outside tables', () => {
		const state = markdownState(
			'| h |\n| - |\n| www.w.com <a@b.com> [x](<a b.md>) [y][r] [z] |\n\n[r]: https://r.com'
		);
		const table = readTable(state, findNode(state, 'Table'));
		const links = cellContent(state, table?.rows[1][0] ?? never()).filter(
			(node) => node.type === 'link'
		);

		expect(links.map((link) => link.type === 'link' && [link.target, link.href])).toEqual([
			['https://www.w.com', 'https://www.w.com'],
			['mailto:a@b.com', 'mailto:a@b.com'],
			['a b.md', 'a b.md'],
			['https://r.com', 'https://r.com']
		]);
	});

	test('nested emphasis nests', () => {
		expect(contentOf('**a *b***')).toEqual([
			{ type: 'strong', children: [text('a '), { type: 'em', children: [text('b')] }] }
		]);
	});

	test('links keep their label and a safe href', () => {
		expect(contentOf('[see **this**](https://x.dev "title")')).toEqual([
			{
				type: 'link',
				href: 'https://x.dev',
				target: 'https://x.dev',
				kind: 'url',
				children: [text('see '), { type: 'strong', children: [text('this')] }]
			}
		]);
	});

	test('unsafe links render as text-only links', () => {
		expect(contentOf('[x](javascript:alert(1))')).toEqual([
			{
				type: 'link',
				href: null,
				target: 'javascript:alert(1)',
				kind: 'url',
				children: [text('x')]
			}
		]);
	});

	test('escaped pipes and HTML stay as text', () => {
		expect(contentOf('a \\| <b>c</b>')).toEqual([
			text('a '),
			text('|'),
			text(' '),
			text('<b>'),
			text('c'),
			text('</b>')
		]);
	});
});

describe('safeHref', () => {
	test.each(['https://a.dev', 'http://a.dev', 'mailto:me@a.dev', 'notes/today.md', '#top'])(
		'allows %s',
		(url) => {
			expect(safeHref(url)).toBe(url);
		}
	);

	test.each([
		'javascript:alert(1)',
		'JavaScript:x',
		'java\tscript:x',
		'data:text/html,x',
		'vbscript:x'
	])('blocks %s', (url) => {
		expect(safeHref(url)).toBeNull();
	});
});

function never(): never {
	throw new Error('not a table');
}
