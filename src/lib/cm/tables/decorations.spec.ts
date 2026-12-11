import { describe, expect, test } from 'vitest';
import type { Decoration } from '@codemirror/view';
import { findNode, markdownState } from '../../../tests/markdownState.js';
import { buildTableDecorations } from './decorations.js';
import { readTable } from './model.js';
import { TableWidget } from './widget.js';

const DOC = 'intro\n\n| a | b |\n| - | - |\n| 1 | 2 |\n\nend';
const TABLE_FROM = DOC.indexOf('|');
const TABLE_TO = DOC.indexOf('\n\nend');

interface Found {
	from: number;
	to: number;
	kind: 'widget' | 'other';
}

function decorationsAt(doc: string, cursor: number, isFocused = true): Found[] {
	const found: Found[] = [];
	buildTableDecorations(markdownState(doc, cursor), isFocused).between(
		0,
		doc.length,
		(from, to, decoration: Decoration) => {
			found.push({ from, to, kind: decoration.spec.block ? 'widget' : 'other' });
		}
	);
	return found;
}

describe('buildTableDecorations', () => {
	test('renders the table as a block widget over its lines when the cursor is elsewhere', () => {
		expect(decorationsAt(DOC, 0)).toEqual([{ from: TABLE_FROM, to: TABLE_TO, kind: 'widget' }]);
		expect(decorationsAt(DOC, DOC.length)).toEqual([
			{ from: TABLE_FROM, to: TABLE_TO, kind: 'widget' }
		]);
	});

	test.each([
		['inside', TABLE_FROM + 3],
		['at the start of', TABLE_FROM],
		['at the end of', TABLE_TO]
	])('shows the raw Markdown when the cursor is %s the table', (_where, cursor) => {
		expect(decorationsAt(DOC, cursor)).toEqual([]);
	});

	test('renders the table while unfocused, even with the cursor inside', () => {
		expect(decorationsAt(DOC, TABLE_FROM + 3, false)).toEqual([
			{ from: TABLE_FROM, to: TABLE_TO, kind: 'widget' }
		]);
	});

	test('leaves tables nested in other blocks alone', () => {
		expect(decorationsAt('> | a | b |\n> | - | - |\n> | 1 | 2 |', 0)).toEqual([]);
	});
});

describe('TableWidget reuse', () => {
	test('a table is redrawn when a link definition it uses changes', () => {
		const widgetFor = (definition: string) => {
			const doc = `| [d][r] |\n| - |\n\n[r]: ${definition}`;
			const state = markdownState(doc);
			const table = readTable(state, findNode(state, 'Table'));
			if (!table) throw new Error('not a table');
			return new TableWidget(state, table);
		};

		expect(widgetFor('https://old.dev').eq(widgetFor('https://old.dev'))).toBe(true);
		expect(widgetFor('https://old.dev').eq(widgetFor('https://new.dev'))).toBe(false);
	});
});
