import { describe, expect, test } from 'vitest';
import { findNode, markdownState } from '../../../tests/markdownState.js';
import { parseSize, readImage, safeImageSrc } from './syntax.js';

const imageIn = (doc: string) => {
	const state = markdownState(doc);
	return readImage(state, findNode(state, 'Image'));
};

describe('readImage', () => {
	test('reads src, alt, title and an Obsidian-style size', () => {
		const doc = '![cat|300x200](img/a.png "Title")';

		expect(imageIn(doc)).toEqual({
			from: 0,
			to: doc.length,
			src: 'img/a.png',
			alt: 'cat',
			title: 'Title',
			width: 300,
			height: 200
		});
	});

	test('decodes escapes and entities in the src', () => {
		expect(imageIn('![a](my\\_img.png?a=1&amp;b=2)')?.src).toBe('my_img.png?a=1&b=2');
	});

	test('unwraps an angle-bracketed src', () => {
		expect(imageIn('![a](<b c.png>)')?.src).toBe('b c.png');
	});

	test('reads an image with an empty alt and no title', () => {
		expect(imageIn('![](a.png)')).toMatchObject({ alt: '', title: null, width: null });
	});

	test.each([
		['an empty src, as in an upload placeholder', '![Uploading a.png…]()'],
		['a reference-style image', '![a][ref]\n\n[ref]: a.png']
	])('returns null for %s', (_, doc) => {
		expect(imageIn(doc)).toBeNull();
	});
});

describe('parseSize', () => {
	test.each([
		['cat|300', { alt: 'cat', width: 300, height: null }],
		['cat | 300x200', { alt: 'cat', width: 300, height: 200 }],
		['|300', { alt: '', width: 300, height: null }],
		['a|b', { alt: 'a|b', width: null, height: null }],
		['plain', { alt: 'plain', width: null, height: null }],
		['shot\\|2', { alt: 'shot|2', width: null, height: null }],
		['\\[draft\\]|300', { alt: '[draft]', width: 300, height: null }]
	])('parses %j', (label, expected) => {
		expect(parseSize(label)).toEqual(expected);
	});
});

describe('safeImageSrc', () => {
	test.each([
		'https://example.com/a.png',
		'http://example.com/a.png',
		'blob:https://example.com/1234',
		'data:image/png;base64,AAAA',
		'data:image/svg+xml,%3Csvg%3E',
		'img/a.png',
		'/abs/a.png',
		'../a.png'
	])('allows %s', (src) => {
		expect(safeImageSrc(src)).toBe(src);
	});

	test.each([
		'javascript:alert(1)',
		'JaVa\tscript:alert(1)',
		'data:text/html,<script>alert(1)</script>',
		'file:///etc/passwd',
		'vbscript:x'
	])('blocks %j', (src) => {
		expect(safeImageSrc(src)).toBeNull();
	});
});
