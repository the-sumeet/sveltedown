import { describe, expect, test } from 'vitest';
import { markdownState } from '../../../tests/markdownState.js';
import { calloutsIn, quoteLines } from './model.js';

/** Quote lines as `depth|slot texts|text after the prefix`. */
function linesOf(doc: string): string[] {
	const state = markdownState(doc);
	return quoteLines(state, 0, doc.length).map((line) => {
		const slots = line.slots.map((s) => JSON.stringify(doc.slice(s.from, s.to))).join(',');
		return `${line.depth}|${slots}|${doc.slice(line.prefix.to, state.doc.lineAt(line.from).to)}`;
	});
}

describe('quoteLines', () => {
	test('gives each quote line its depth and the slots of its `>` marks', () => {
		expect(linesOf('> a\n> > b\n> c\n\nafter')).toEqual([
			'1|"> "|a',
			'2|"> ","> "|b',
			// A lazy continuation of the inner quote's paragraph: inside it, with one mark.
			'2|"> "|c'
		]);
	});

	test('counts lazy lines without marks, and blank `>` lines', () => {
		expect(linesOf('> a\nlazy\n>\n> b')).toEqual(['1|"> "|a', '1||lazy', '1|">"|', '1|"> "|b']);
	});

	test('splits run-together and indented marks into one slot per level', () => {
		expect(linesOf('>>x\n   > y')).toEqual(['2|">",">"|x', '2|"   > "|y']);
	});

	test('leaves quotes inside list items alone', () => {
		expect(linesOf('- > in a list\n  > more')).toEqual([]);
	});

	test('keeps the outer quote on a line whose list item holds its own quote', () => {
		expect(linesOf('> - item\n>   > q')).toEqual(['1|"> "|- item', '1|"> "|  > q']);
	});

	test('does not take a quote inside a list item for a callout', () => {
		expect(calloutsIn(markdownState('> - a\n>   > [!note]'), 0, 20)).toEqual([]);
	});

	test('keeps lists inside quotes as quote lines', () => {
		expect(linesOf('> - item')).toEqual(['1|"> "|- item']);
	});

	test('only returns lines in the range', () => {
		const doc = '> a\n> b\n> c';
		const state = markdownState(doc);

		expect(quoteLines(state, 4, 7).map((l) => l.from)).toEqual([4]);
	});
});

describe('calloutsIn', () => {
	const calloutOf = (doc: string) => {
		const [callout] = calloutsIn(markdownState(doc), 0, doc.length);
		if (!callout) return null;
		const { marker, body, title, kind, label, fold } = callout;
		return {
			marker: doc.slice(marker.from, marker.to),
			title,
			kind,
			label,
			fold,
			body: body && doc.slice(body.from, body.to)
		};
	};

	test('reads a GitHub alert', () => {
		expect(calloutOf('> [!NOTE]\n> Read this.')).toEqual({
			marker: '[!NOTE]',
			title: null,
			kind: 'note',
			label: 'Note',
			fold: null,
			body: '> Read this.'
		});
	});

	test('reads an Obsidian callout with a custom title and a fold sign', () => {
		expect(calloutOf('> [!faq]- Why tabs?\n> Because.\n>\n> More.')).toEqual({
			marker: '[!faq]-',
			title: 'Why tabs?',
			kind: 'question',
			label: 'Faq',
			fold: '-',
			body: '> Because.\n>\n> More.'
		});
	});

	test('reads a marker after more than one space', () => {
		expect(calloutOf('>  [!NOTE] Two spaces\n> body')).toMatchObject({
			marker: '[!NOTE]',
			title: 'Two spaces'
		});
	});

	test('has no body when the callout is only its title', () => {
		expect(calloutOf('> [!tip]+ Just a title')?.body).toBeNull();
	});

	test.each([
		['plain quote', '> just a quote'],
		['marker not on the first line', '> text\n> [!note]'],
		['text before the marker', '> see [!note]'],
		['no closing bracket', '> [!note']
	])('is not a callout: %s', (_label, doc) => {
		expect(calloutOf(doc)).toBeNull();
	});

	test('finds a callout nested in a quote', () => {
		const doc = '> outer\n>\n> > [!warning]\n> > careful';
		const [callout] = calloutsIn(markdownState(doc), 0, doc.length);

		expect([
			callout?.kind,
			callout?.depth,
			doc.slice(callout!.marker.from, callout!.marker.to)
		]).toEqual(['warning', 2, '[!warning]']);
	});
});
