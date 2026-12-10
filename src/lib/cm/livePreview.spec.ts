import { describe, expect, test } from 'vitest';
import { EditorState } from '@codemirror/state';
import { ensureSyntaxTree } from '@codemirror/language';
import { createExtensions } from './setup.js';
import { buildDecorations } from './livePreview.js';

interface Hidden {
	from: number;
	text: string;
}

/** Returns the slices of `doc` that live preview hides with the cursor at `cursor`. */
function hiddenSlices(doc: string, cursor: number, isFocused = true): Hidden[] {
	const state = EditorState.create({
		doc,
		selection: { anchor: cursor },
		extensions: createExtensions()
	});
	ensureSyntaxTree(state, state.doc.length);
	const decorations = buildDecorations(state, [{ from: 0, to: state.doc.length }], isFocused);

	const hidden: Hidden[] = [];
	// Each hidden slice is a replace (point) decoration plus a wrapping mark; count it once.
	decorations.between(0, state.doc.length, (from, to, decoration) => {
		if (decoration.point) hidden.push({ from, text: state.sliceDoc(from, to) });
	});
	return hidden.sort((a, b) => a.from - b.from);
}

const texts = (hidden: Hidden[]) => hidden.map((h) => h.text);

describe('headings', () => {
	test.each([1, 2, 3, 4, 5, 6])('hides the marks of a level %i heading off its line', (level) => {
		// Arrange
		const marks = '#'.repeat(level);
		const doc = `${marks} Title\n\nbody`;

		// Act
		const hidden = hiddenSlices(doc, doc.length);

		// Assert
		expect(texts(hidden)).toEqual([`${marks} `]);
	});

	test('shows the marks when the cursor is anywhere on the heading line', () => {
		const doc = '## Title\n\nbody';

		expect(hiddenSlices(doc, 0)).toEqual([]);
		expect(hiddenSlices(doc, 8)).toEqual([]);
	});

	test('hides a closing sequence too', () => {
		const doc = '# Title ##\n\nbody';

		expect(texts(hiddenSlices(doc, doc.length))).toEqual(['# ', ' ##']);
	});

	test('leaves an empty heading alone', () => {
		const doc = '#\n\nbody';

		expect(hiddenSlices(doc, doc.length)).toEqual([]);
	});
});

describe('inline emphasis', () => {
	test.each([
		['**bold**', '**'],
		['__bold__', '__'],
		['*it*', '*'],
		['_it_', '_'],
		['~~gone~~', '~~']
	])('hides the marks of %s when the cursor is elsewhere', (markup, mark) => {
		const doc = `${markup} end`;

		expect(texts(hiddenSlices(doc, doc.length))).toEqual([mark, mark]);
	});

	test.each([
		['inside', 3],
		['just before', 0],
		['just after', 8]
	])('shows the marks when the cursor is %s the node', (_where, cursor) => {
		expect(hiddenSlices('**bold** end', cursor)).toEqual([]);
	});

	test('only reveals the element the cursor touches', () => {
		// Arrange: cursor inside "a"
		const doc = '**a** and **b**';

		// Act
		const hidden = hiddenSlices(doc, 2);

		// Assert: only the marks around "b" (starting at offset 10) stay hidden
		expect(hidden).toEqual([
			{ from: 10, text: '**' },
			{ from: 13, text: '**' }
		]);
	});

	test('hides every mark of nested emphasis', () => {
		const doc = '***x*** end';

		expect(texts(hiddenSlices(doc, doc.length)).join('')).toBe('******');
	});

	test('leaves unclosed syntax alone', () => {
		const doc = '**abc end';

		expect(hiddenSlices(doc, doc.length)).toEqual([]);
	});
});

describe('focus', () => {
	test('hides everything while the editor is unfocused', () => {
		const doc = '# **Title**';

		expect(texts(hiddenSlices(doc, 4, false))).toEqual(['# ', '**', '**']);
	});
});
