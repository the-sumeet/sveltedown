import { describe, expect, test } from 'vitest';
import { EditorState } from '@codemirror/state';
import { ensureSyntaxTree } from '@codemirror/language';
import type { Decoration } from '@codemirror/view';
import { createExtensions } from './setup.js';
import { buildDecorations } from './livePreview.js';

interface Hidden {
	from: number;
	text: string;
}

type Visit = (from: number, to: number, decoration: Decoration) => void;

/** Runs `buildDecorations` over the whole doc with the cursor at `cursor`. */
function eachDecoration(doc: string, cursor: number, isFocused: boolean, visit: Visit) {
	const state = EditorState.create({
		doc,
		selection: { anchor: cursor },
		extensions: createExtensions()
	});
	ensureSyntaxTree(state, state.doc.length);
	buildDecorations(state, [{ from: 0, to: state.doc.length }], isFocused).between(
		0,
		state.doc.length,
		visit
	);
}

/** The slices of `doc` that live preview hides with the cursor at `cursor`. */
function hiddenSlices(doc: string, cursor: number, isFocused = true): Hidden[] {
	const hidden: Hidden[] = [];
	// Each hidden slice is a replace (point) decoration plus a wrapping mark; count it once.
	eachDecoration(doc, cursor, isFocused, (from, to, decoration) => {
		// Line decorations (heading classes) are points too, but hide nothing.
		if (decoration.point && from < to) hidden.push({ from, text: doc.slice(from, to) });
	});
	return hidden.sort((a, b) => a.from - b.from);
}

/** The revealed mark slices of `doc`, each with the class live preview gives it. */
function revealedSlices(doc: string, cursor: number): { text: string; class: string }[] {
	const revealed: { from: number; text: string; class: string }[] = [];
	eachDecoration(doc, cursor, true, (from, to, decoration) => {
		const className: string = decoration.spec.class ?? '';
		if (className.includes('cm-sd-revealed')) {
			revealed.push({ from, text: doc.slice(from, to), class: className });
		}
	});
	return revealed.sort((a, b) => a.from - b.from).map(({ text, class: c }) => ({ text, class: c }));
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

describe('inline code', () => {
	test('hides the backticks unless the cursor touches the code', () => {
		expect(hiddenSlices('a `b` c', 0)).toEqual([
			{ from: 2, text: '`' },
			{ from: 4, text: '`' }
		]);
		expect(hiddenSlices('a `b` c', 3)).toEqual([]);
	});

	test('hides multi-backtick marks', () => {
		expect(hiddenSlices('x ``a ` b`` y', 0).map((h) => h.text)).toEqual(['``', '``']);
	});

	test('tints only the code, not its backticks', () => {
		const tinted: string[] = [];
		eachDecoration('a `b` c', 0, true, (from, to, decoration) => {
			if (decoration.spec.class === 'cm-sd-inline-code') tinted.push('a `b` c'.slice(from, to));
		});

		expect(tinted).toEqual(['b']);
	});
});

describe('tables', () => {
	test('leaves marks in top-level tables alone (the table widget renders them)', () => {
		expect(hiddenSlices('| **a** |\n| - |\n| 1 |', 0, false)).toEqual([]);
	});

	test('hides marks in tables nested in other blocks, which stay as text', () => {
		const doc = '> | **a** |\n> | - |\n> | 1 |';

		expect(texts(hiddenSlices(doc, 0, false))).toEqual(['**', '**']);
	});
});

describe('focus', () => {
	test('hides everything while the editor is unfocused', () => {
		const doc = '# **Title**';

		expect(texts(hiddenSlices(doc, 4, false))).toEqual(['# ', '**', '**']);
	});
});

describe('revealed marks', () => {
	test('revealed heading marks are tagged for the fade-in', () => {
		const doc = '## Title ##\n\nbody';

		expect(revealedSlices(doc, 4)).toEqual([
			{ text: '## ', class: 'cm-sd-revealed' },
			{ text: ' ##', class: 'cm-sd-revealed' }
		]);
	});

	test.each([
		['**bold**', '**'],
		['*it*', '*'],
		['~~gone~~', '~~']
	])('revealed %s marks are tagged for the fade-in', (markup, mark) => {
		expect(revealedSlices(`${markup} end`, 2)).toEqual([
			{ text: mark, class: 'cm-sd-revealed' },
			{ text: mark, class: 'cm-sd-revealed' }
		]);
	});

	test('hidden marks are not tagged as revealed', () => {
		const doc = '# Title\n\n**bold** end';

		expect(revealedSlices(doc, doc.length)).toEqual([]);
	});

	test('an empty heading has nothing to reveal', () => {
		expect(revealedSlices('#\n\nbody', 0)).toEqual([]);
	});
});

/** Replacing widgets as `Name:replaced text`. */
function widgetsOf(doc: string, cursor: number, isFocused = true): string[] {
	const found: { from: number; label: string }[] = [];
	eachDecoration(doc, cursor, isFocused, (from, to, decoration) => {
		const widget = decoration.spec.widget;
		if (widget) found.push({ from, label: `${widget.constructor.name}:${doc.slice(from, to)}` });
	});
	return found.sort((a, b) => a.from - b.from).map(({ label }) => label);
}

describe('horizontal rules', () => {
	test.each(['---', '***', '___', '- - -'])(
		'draw %s as a rule while the cursor is elsewhere',
		(rule) => {
			const doc = `a\n\n${rule}\n\nb`;

			expect(widgetsOf(doc, 0)).toEqual([`HorizontalRuleWidget:${rule}`]);
		}
	);

	test('show the raw rule while the cursor is on it', () => {
		const doc = 'a\n\n---\n\nb';

		expect(widgetsOf(doc, 4)).toEqual([]);
	});
});

describe('escapes and entities', () => {
	test('hide an escape’s backslash until the cursor is on it', () => {
		const doc = 'a \\*not italic\\* b';

		expect(hiddenSlices(doc, 0).map((h) => h.text)).toEqual(['\\', '\\']);
		expect(hiddenSlices(doc, 3).map((h) => h.text)).toEqual(['\\']);
	});

	test('show entities as their character until the cursor is on them', () => {
		const doc = 'Tom &amp; Jerry &copy; &#x41;';

		expect(widgetsOf(doc, 0)).toEqual([
			'EntityWidget:&amp;',
			'EntityWidget:&copy;',
			'EntityWidget:&#x41;'
		]);
		expect(widgetsOf(doc, 6)).toEqual(['EntityWidget:&copy;', 'EntityWidget:&#x41;']);
	});

	test('leave code alone', () => {
		const doc = 'x `&amp; \\*`';

		expect(widgetsOf(doc, 0)).toEqual([]);
		expect(hiddenSlices(doc, 0).map((h) => h.text)).toEqual(['`', '`']);
	});
});

describe('highlights', () => {
	test('hide their marks until the cursor is on them', () => {
		const doc = 'a ==marked== b';

		expect(hiddenSlices(doc, 0).map((h) => h.text)).toEqual(['==', '==']);
		expect(hiddenSlices(doc, 5)).toEqual([]);
	});
});

describe('heading lines', () => {
	/** Line classes as `line: classes`. */
	function lineClasses(doc: string, cursor: number): string[] {
		const found: string[] = [];
		eachDecoration(doc, cursor, true, (from, _to, decoration) => {
			const className = decoration.spec.class as string | undefined;
			if (decoration.spec.attributes === undefined && className?.includes('cm-sd-heading')) {
				found.push(
					`${doc.slice(from, doc.indexOf('\n', from) < 0 ? doc.length : doc.indexOf('\n', from))}: ${className}`
				);
			}
		});
		return found;
	}

	test('get a class for their level, revealed or not', () => {
		const doc = '# One\n\ntext\n\n### Three';

		expect(lineClasses(doc, 0)).toEqual([
			'# One: cm-sd-heading cm-sd-h1',
			'### Three: cm-sd-heading cm-sd-h3'
		]);
		expect(lineClasses(doc, doc.length)).toEqual([
			'# One: cm-sd-heading cm-sd-h1',
			'### Three: cm-sd-heading cm-sd-h3'
		]);
	});

	test('leave other lines alone', () => {
		expect(lineClasses('text\n\n- item', 0)).toEqual([]);
	});
});
