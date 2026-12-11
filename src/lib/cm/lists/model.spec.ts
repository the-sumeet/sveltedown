import { describe, expect, test } from 'vitest';
import { markdownState } from '../../../tests/markdownState.js';
import { listLines, type ListLine } from './model.js';

/** List lines of `doc`, with spans shown as the text they cover. */
function linesOf(doc: string) {
	const state = markdownState(doc);
	const text = ({ from, to }: { from: number; to: number }) => doc.slice(from, to);
	return listLines(state, 0, doc.length).map((line: ListLine) => ({
		line: state.doc.lineAt(line.from).number,
		depth: line.depth,
		indent: text(line.indent),
		item: line.item && {
			mark: text(line.item.mark),
			ordered: line.item.ordered,
			task: line.item.task && {
				marker: text(line.item.task.marker),
				checked: line.item.task.checked,
				text: text(line.item.task.text)
			}
		}
	}));
}

const bullet = (mark: string) => ({ mark, ordered: false, task: null });

describe('listLines', () => {
	test('reads nested bullets with their depth, indentation and marker', () => {
		expect(linesOf('- a\n  * b\n    + c\n- d')).toEqual([
			{ line: 1, depth: 0, indent: '', item: bullet('- ') },
			{ line: 2, depth: 1, indent: '  ', item: bullet('* ') },
			{ line: 3, depth: 2, indent: '    ', item: bullet('+ ') },
			{ line: 4, depth: 0, indent: '', item: bullet('- ') }
		]);
	});

	test('reads ordered markers, including the space after them', () => {
		expect(linesOf('1. one\n2)  two')).toEqual([
			{ line: 1, depth: 0, indent: '', item: { mark: '1. ', ordered: true, task: null } },
			{ line: 2, depth: 0, indent: '', item: { mark: '2)  ', ordered: true, task: null } }
		]);
	});

	test('reads tasks: the marker with its space, the state and the text', () => {
		expect(linesOf('- [ ] open\n- [X] done **b**')).toEqual([
			{
				line: 1,
				depth: 0,
				indent: '',
				item: { mark: '- ', ordered: false, task: { marker: '[ ] ', checked: false, text: 'open' } }
			},
			{
				line: 2,
				depth: 0,
				indent: '',
				item: {
					mark: '- ',
					ordered: false,
					task: { marker: '[X] ', checked: true, text: 'done **b**' }
				}
			}
		]);
	});

	test('reads an empty item', () => {
		expect(linesOf('- a\n-')).toEqual([
			{ line: 1, depth: 0, indent: '', item: bullet('- ') },
			{ line: 2, depth: 0, indent: '', item: bullet('-') }
		]);
	});

	test('reads continuation lines of an item, indented or lazy', () => {
		expect(linesOf('- a\n  more\nlazy')).toEqual([
			{ line: 1, depth: 0, indent: '', item: bullet('- ') },
			{ line: 2, depth: 0, indent: '  ', item: null },
			{ line: 3, depth: 0, indent: '', item: null }
		]);
	});

	test.each([
		['blank lines and code inside items', '- a\n\n      code\n- b', [1, 4]],
		['lists inside block quotes', '> - q\n\n- r', [3]],
		['text outside lists', 'para\n\n- a', [3]]
	])('skips %s', (_, doc, lines) => {
		expect(linesOf(doc).map((line) => line.line)).toEqual(lines);
	});

	test('reads only the lines in the given range', () => {
		const doc = '- a\n- b\n- c';
		const state = markdownState(doc);

		expect(listLines(state, 4, 7).map((line) => line.from)).toEqual([4]);
	});
});
