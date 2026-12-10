import { describe, expect, test } from 'vitest';
import { findNode, markdownState } from '../../../tests/markdownState.js';
import { readTable } from './model.js';

const read = (doc: string) => {
	const state = markdownState(doc);
	return readTable(state, findNode(state, 'Table'));
};

const texts = (doc: string) => read(doc)?.rows.map((row) => row.map((cell) => cell.text));

describe('readTable', () => {
	test('reads the header and body rows, skipping the delimiter row', () => {
		expect(texts('| a | b |\n| - | - |\n| 1 | 2 |\n| 3 | 4 |')).toEqual([
			['a', 'b'],
			['1', '2'],
			['3', '4']
		]);
	});

	test('reads rows without outer pipes', () => {
		expect(texts('a | b\n--|--\n1 | 2')).toEqual([
			['a', 'b'],
			['1', '2']
		]);
	});

	test('reads all four alignments', () => {
		expect(read('| a | b | c | d |\n| --- | :-- | :-: | --: |\n')?.alignments).toEqual([
			null,
			'left',
			'center',
			'right'
		]);
	});

	test('keeps empty cells', () => {
		expect(texts('| a | b | c |\n| - | - | - |\n|   | x |   |')).toEqual([
			['a', 'b', 'c'],
			['', 'x', '']
		]);
	});

	test('keeps rows with missing or extra cells as they are', () => {
		expect(texts('| a | b |\n| - | - |\n| 1 |\n| 1 | 2 | 3 |')).toEqual([
			['a', 'b'],
			['1'],
			['1', '2', '3']
		]);
	});

	test('gives a row that is only a pipe one empty cell at its end', () => {
		const doc = '| a |\n| - |\n|';
		const [, row] = read(doc)?.rows ?? [];

		expect(row).toEqual([{ from: doc.length, to: doc.length, text: '', end: doc.length }]);
	});

	test('treats an escaped pipe as cell text', () => {
		expect(texts('| a | b |\n| - | - |\n| x \\| y | z |')).toEqual([
			['a', 'b'],
			['x \\| y', 'z']
		]);
	});

	test('cell positions point at the trimmed content', () => {
		const doc = '| ab | c |\n| - | - |';
		const [header] = read(doc)?.rows ?? [];

		expect(header.map((cell) => doc.slice(cell.from, cell.to))).toEqual(['ab', 'c']);
	});

	test('spans whole lines', () => {
		const doc = 'before\n\n| a |\n| - |\n| 1 |\n\nafter';
		const table = read(doc);

		expect(doc.slice(table?.from, table?.to)).toBe('| a |\n| - |\n| 1 |');
	});

	test('ignores tables nested in other blocks', () => {
		expect(read('> | a | b |\n> | - | - |\n> | 1 | 2 |')).toBeNull();
	});
});
