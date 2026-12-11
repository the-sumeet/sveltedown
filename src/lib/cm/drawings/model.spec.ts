import { describe, expect, test } from 'vitest';
import { markdownState } from '../../../tests/markdownState.js';
import {
	availableDrawingSrc,
	defaultDrawingSrc,
	insertDrawingMarkdown,
	isDrawingSrc
} from './model.js';

describe('isDrawingSrc', () => {
	test.each([
		'sketch.excalidraw.svg',
		'attachments/My Sketch.EXCALIDRAW.SVG',
		'a.excalidraw.svg?v=2',
		'a.excalidraw.svg#top'
	])('recognises %s', (src) => {
		expect(isDrawingSrc(src)).toBe(true);
	});

	test.each(['a.svg', 'excalidraw.svg.png', 'a.excalidraw', 'a.excalidraw.svg.bak', ''])(
		'rejects %s',
		(src) => {
			expect(isDrawingSrc(src)).toBe(false);
		}
	);
});

describe('defaultDrawingSrc', () => {
	test('names a drawing after the time it was made', () => {
		expect(defaultDrawingSrc(new Date(2026, 0, 2, 3, 4, 5))).toBe(
			'drawing-20260102-030405.excalidraw.svg'
		);
	});
});

describe('availableDrawingSrc', () => {
	test('keeps a src nothing uses', () => {
		expect(availableDrawingSrc('a.excalidraw.svg', () => false)).toBe('a.excalidraw.svg');
	});

	test('numbers a src that is taken, before the extension', () => {
		const taken = new Set(['dir/a.excalidraw.svg', 'dir/a-2.excalidraw.svg']);

		expect(availableDrawingSrc('dir/a.excalidraw.svg', (src) => taken.has(src))).toBe(
			'dir/a-3.excalidraw.svg'
		);
	});
});

describe('insertDrawingMarkdown', () => {
	const insert = (doc: string, cursor: number, src = 'a.excalidraw.svg') => {
		const state = markdownState(doc, cursor);
		return state.update(insertDrawingMarkdown(state, src)).state;
	};

	test('writes the image on an empty line as it is', () => {
		const state = insert('text\n\n', 6);

		expect(state.doc.toString()).toBe('text\n\n![Drawing](a.excalidraw.svg)');
		expect(state.selection.main.head).toBe(state.doc.length);
	});

	test('puts the image in its own paragraph after a line of text', () => {
		expect(insert('one\ntwo', 2).doc.toString()).toBe('one\n\n![Drawing](a.excalidraw.svg)\n\ntwo');
	});

	test('separates the image from the text after an empty line', () => {
		expect(insert('\nnext', 0).doc.toString()).toBe('![Drawing](a.excalidraw.svg)\n\nnext');
	});

	test.each([
		['between paragraphs', 'para\n\nnext', 5, 'para\n\n![Drawing](a.excalidraw.svg)\n\nnext'],
		['after a paragraph, at the end', 'para\n', 5, 'para\n\n![Drawing](a.excalidraw.svg)']
	])('keeps the image out of the paragraph above an empty line %s', (_, doc, cursor, expected) => {
		expect(insert(doc, cursor).doc.toString()).toBe(expected);
	});

	test('wraps a src with spaces in angle brackets', () => {
		expect(insert('', 0, 'My Sketch.excalidraw.svg').doc.toString()).toBe(
			'![Drawing](<My Sketch.excalidraw.svg>)'
		);
	});
});
