import { describe, expect, test } from 'vitest';
import { parseProperties } from './properties.js';

describe('parseProperties', () => {
	test('reads keys and values, one per top-level line', () => {
		expect(parseProperties('title: My note\ndate: 2026-12-11', 0)).toEqual([
			{ key: 'title', values: ['My note'], offset: 0 },
			{ key: 'date', values: ['2026-12-11'], offset: 15 }
		]);
	});

	test('reads lists, block and flow style, and strips quotes', () => {
		const yaml = 'tags:\n  - one\n  - "two"\naliases: [a, \'b c\']';

		expect(parseProperties(yaml, 10).map(({ key, values }) => ({ key, values }))).toEqual([
			{ key: 'tags', values: ['one', 'two'] },
			{ key: 'aliases', values: ['a', 'b c'] }
		]);
	});

	test('joins a multi-line value, skips comments, and gives an empty key no values', () => {
		const yaml = '# a comment\nsummary: >\n  first line\n  second line\nempty:';

		expect(parseProperties(yaml, 0).map(({ key, values }) => ({ key, values }))).toEqual([
			{ key: 'summary', values: ['first line second line'] },
			{ key: 'empty', values: [] }
		]);
	});

	test('reads list items written without indentation, as PyYAML writes them', () => {
		const yaml = 'tags:\n- ideas\n- dotmd\ndate: today';

		expect(parseProperties(yaml, 0).map(({ key, values }) => ({ key, values }))).toEqual([
			{ key: 'tags', values: ['ideas', 'dotmd'] },
			{ key: 'date', values: ['today'] }
		]);
	});

	test('keeps every list item when items run over several lines', () => {
		const yaml = 'authors:\n  - name: A\n    email: x\n  - name: B\n    email: y';

		expect(parseProperties(yaml, 0)[0].values).toEqual(['name: A email: x', 'name: B email: y']);
	});

	test('keeps a line it cannot read as a row of its own', () => {
		expect(parseProperties('just text', 0)).toEqual([
			{ key: '', values: ['just text'], offset: 0 }
		]);
	});
});
