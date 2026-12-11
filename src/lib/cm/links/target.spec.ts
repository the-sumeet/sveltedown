import { describe, expect, test } from 'vitest';
import { markdownState } from '../../../tests/markdownState.js';
import { linkAt, referenceDefinitions } from './target.js';

/** The link at the last occurrence of `text` in `doc`. */
function linkOn(doc: string, text: string) {
	const state = markdownState(doc);
	const link = linkAt(state, doc.lastIndexOf(text));
	return (
		link && { target: link.target, kind: link.kind, text: doc.slice(link.text.from, link.text.to) }
	);
}

describe('linkAt', () => {
	test.each([
		['an inline link', '[text](https://a.com "Title")', 'text', 'https://a.com', 'text'],
		['an angle-bracketed destination', '[a](<my note.md>)', 'a', 'my note.md', 'a'],
		['a full reference', '[text][r]\n\n[r]: https://r.com', 'text', 'https://r.com', 'text'],
		['a collapsed reference', '[Ref][]\n\n[ref]: https://r.com', 'Ref', 'https://r.com', 'Ref'],
		[
			'a shortcut reference',
			'[Ref  One]\n\n[ref one]: https://r.com',
			'Ref',
			'https://r.com',
			'Ref  One'
		],
		['a reference defined in a quote', '> [q]: https://q.com\n\n[q]', '[q]', 'https://q.com', 'q'],
		[
			'an autolink',
			'go <https://auto.com> now',
			'https://auto.com',
			'https://auto.com',
			'https://auto.com'
		],
		[
			'a bare URL',
			'go https://bare.com now',
			'https://bare.com',
			'https://bare.com',
			'https://bare.com'
		],
		['a www link', 'go www.w.com now', 'www.w.com', 'https://www.w.com', 'www.w.com'],
		['an email autolink', 'mail <a@b.com>', 'a@b.com', 'mailto:a@b.com', 'a@b.com'],
		['a bare email', 'mail c@d.com', 'c@d.com', 'mailto:c@d.com', 'c@d.com']
	])('reads %s', (_, doc, at, target, text) => {
		expect(linkOn(doc, at)).toEqual({ target, kind: 'url', text });
	});

	test('opens the outer link from a URL inside its text', () => {
		expect(linkOn('[*https://a.com*](https://b.com)', 'https://a.com')).toEqual({
			target: 'https://b.com',
			kind: 'url',
			text: '*https://a.com*'
		});
	});

	test.each([
		['backslash escapes', '[n](my\\_file.md)', 'my_file.md'],
		['entities', '[q](a?x=1&amp;y=2&#33;)', 'a?x=1&y=2!'],
		['escapes in a definition', '[r]\n\n[r]: my\\_file.md', 'my_file.md']
	])('decodes %s in destinations', (_, doc, target) => {
		expect(linkOn(doc, doc.startsWith('[r]') ? '[r]\n' : '[')?.target).toBe(target);
	});

	test('shows the target of a wiki link with an empty alias', () => {
		expect(linkOn('see [[note|]]', 'note')).toEqual({ target: 'note', kind: 'wiki', text: 'note' });
	});

	test('reads definitions once per syntax tree', () => {
		const state = markdownState('[r]\n\n[r]: https://r.com');

		expect(referenceDefinitions(state)).toBe(referenceDefinitions(state));
	});

	test('reads a wiki link, showing its alias', () => {
		expect(linkOn('see [[note#h|shown]]', 'shown')).toEqual({
			target: 'note#h',
			kind: 'wiki',
			text: 'shown'
		});
	});

	test('reads an aliased wiki link in a table, where its pipe is escaped', () => {
		expect(linkOn('| [[Note\\|Alias]] |\n| - |', 'Alias')).toEqual({
			target: 'Note',
			kind: 'wiki',
			text: 'Alias'
		});
	});

	test.each([
		['an undefined reference', 'see [x] here', 'x'],
		['a link without a destination', '[text]()', 'text'],
		['a link without text', '[](https://a.com)', '('],
		['plain text', 'just text', 'text'],
		['an image', '![alt](a.png)', 'alt']
	])('returns null for %s', (_, doc, at) => {
		expect(linkOn(doc, at)).toBeNull();
	});
});
