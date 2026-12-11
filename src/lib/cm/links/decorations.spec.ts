import { describe, expect, test } from 'vitest';
import type { Decoration } from '@codemirror/view';
import { markdownState } from '../../../tests/markdownState.js';
import { buildLinkDecorations } from './decorations.js';

type Kind = 'hidden' | 'revealed' | 'link';

/** Link decorations over all of `doc`, as `kind:text` strings in document order. */
function decorationsOf(doc: string, cursor: number, isFocused = true): string[] {
	const state = markdownState(doc, cursor);
	const found: { from: number; kind: Kind; text: string }[] = [];
	buildLinkDecorations(state, [{ from: 0, to: doc.length }], isFocused).between(
		0,
		doc.length,
		(from, to, decoration: Decoration) => {
			const className: string = decoration.spec.class ?? '';
			let kind: Kind | null = null;
			if (decoration.point) kind = 'hidden';
			else if (className.includes('cm-sd-revealed')) kind = 'revealed';
			else if (className.includes('cm-sd-link')) kind = 'link';
			if (kind) found.push({ from, kind, text: doc.slice(from, to) });
		}
	);
	return found
		.sort((a, b) => a.from - b.from || a.kind.localeCompare(b.kind))
		.map(({ kind, text }) => `${kind}:${text}`);
}

const titleOf = (doc: string) => {
	let title: string | undefined;
	buildLinkDecorations(markdownState(doc), [{ from: 0, to: doc.length }], false).between(
		0,
		doc.length,
		(_from, _to, decoration) => {
			title ??= decoration.spec.attributes?.title;
		}
	);
	return title;
};

describe('buildLinkDecorations', () => {
	test.each([
		[
			'an inline link',
			'x [text](https://a.com "T")',
			['hidden:[', 'link:text', 'hidden:](https://a.com "T")']
		],
		[
			'a reference link',
			'x [text][r]\n\n[r]: https://r.com',
			['hidden:[', 'link:text', 'hidden:][r]']
		],
		['an autolink', 'x <https://a.com>', ['hidden:<', 'link:https://a.com', 'hidden:>']],
		['a bare URL', 'x https://a.com', ['link:https://a.com']],
		['a wiki link', 'x [[note]]', ['hidden:[[', 'link:note', 'hidden:]]']],
		[
			'an aliased wiki link',
			'x [[note|shown]]',
			['hidden:[[', 'hidden:note|', 'link:shown', 'hidden:]]']
		]
	])('hides the syntax of %s the cursor is not on', (_, doc, expected) => {
		expect(decorationsOf(doc, 0)).toEqual(expected);
	});

	test('leaves syntax that spans a line break visible', () => {
		expect(decorationsOf('[a](https://x.com\n"T")', 0, false)).toEqual(['hidden:[', 'link:a']);
	});

	test('marks a URL inside link text only as part of that link', () => {
		expect(decorationsOf('[*https://a.com*](https://b.com)', 0, false)).toEqual([
			'hidden:[',
			'link:*https://a.com*',
			'hidden:](https://b.com)'
		]);
	});

	test('reveals the syntax of the link the cursor touches', () => {
		expect(decorationsOf('[text](a.md)', 2)).toEqual([
			'revealed:[',
			'link:text',
			'revealed:](a.md)'
		]);
	});

	test('hides everything while unfocused', () => {
		expect(decorationsOf('[text](a.md)', 2, false)).toEqual([
			'hidden:[',
			'link:text',
			'hidden:](a.md)'
		]);
	});

	test.each([
		['an undefined reference', 'see [x] here'],
		['a link without a destination', '[text]()'],
		['a task marker', '- [ ] task'],
		['a link in a top-level table', '| [a](b.md) |\n| - |']
	])('leaves %s alone', (_, doc) => {
		expect(decorationsOf(doc, doc.length)).toEqual([]);
	});

	test('gives the link text a tooltip naming its target', () => {
		expect(titleOf('[text](https://a.com)')).toMatch(/^https:\/\/a\.com · .+-click to open$/);
	});
});
