import { describe, expect, test } from 'vitest';
import type { EditorState } from '@codemirror/state';
import type { DecorationSet } from '@codemirror/view';
import { ensureSyntaxTree } from '@codemirror/language';
import { markdownState } from '../../../tests/markdownState.js';
import { calloutFolds, foldToggle, toggleCalloutFold } from './fold.js';
import { quotes } from './index.js';

const DOC = 'Intro\n> [!faq]- Why?\n> Because.\n> More.\n\nAfter';
const BODY = DOC.slice(DOC.indexOf('> Because.'), DOC.indexOf('\n\nAfter'));

/** The hidden (folded) ranges, as text. */
function foldedText(state: EditorState): string[] {
	const folds: string[] = [];
	(state.field(calloutFolds).decorations as DecorationSet).between(
		0,
		state.doc.length,
		(from, to) => {
			folds.push(state.sliceDoc(from, to));
		}
	);
	return folds;
}

const stateOf = (doc: string, cursor = 0) => markdownState(doc, cursor, [quotes]);

describe('calloutFolds', () => {
	test('starts folded for `-` and open for `+`', () => {
		expect(foldedText(stateOf(DOC))).toEqual([BODY]);
		expect(foldedText(stateOf(DOC.replace('[!faq]-', '[!faq]+')))).toEqual([]);
	});

	test('toggles without changing the document', () => {
		const state = stateOf(DOC);
		const start = DOC.indexOf('> [!faq]');

		const opened = state.update({ effects: toggleCalloutFold.of(start) }).state;
		const closed = opened.update({ effects: toggleCalloutFold.of(start) }).state;

		expect([foldedText(opened), foldedText(closed)]).toEqual([[], [BODY]]);
		expect(opened.doc.toString()).toBe(DOC);
	});

	test('keeps a toggle when text is added above the callout', () => {
		const state = stateOf(DOC);
		const opened = state.update({ effects: toggleCalloutFold.of(DOC.indexOf('> [!faq]')) }).state;

		const edited = opened.update({ changes: { from: 0, insert: 'New line\n' } }).state;
		ensureSyntaxTree(edited, edited.doc.length, Infinity);

		expect(foldedText(edited)).toEqual([]);
	});

	test('forgets a toggle once its callout is deleted, so a new one starts as its sign says', () => {
		const opened = stateOf(DOC).update({
			effects: toggleCalloutFold.of(DOC.indexOf('> [!faq]'))
		}).state;

		const cleared = opened.update({ changes: { from: 0, to: opened.doc.length } }).state;
		const retyped = cleared.update({ changes: { from: 0, insert: DOC } }).state;
		ensureSyntaxTree(retyped, retyped.doc.length, Infinity);

		expect(foldedText(retyped)).toEqual([BODY]);
	});

	test('forgets a toggle when the fold sign is edited', () => {
		const start = DOC.indexOf('> [!faq]');
		const opened = stateOf(DOC).update({ effects: toggleCalloutFold.of(start) }).state;
		const sign = DOC.indexOf('-');

		const plus = opened.update({ changes: { from: sign, to: sign + 1, insert: '+' } }).state;
		ensureSyntaxTree(plus, plus.doc.length, Infinity);

		expect(foldedText(plus)).toEqual([]);
	});

	test('folding with the cursor in the body moves it to the title, so the body hides', () => {
		const doc = DOC.replace('[!faq]-', '[!faq]+');
		const state = stateOf(doc, doc.indexOf('Because'));

		const folded = state.update(foldToggle(state, doc.indexOf('> [!faq]'))).state;

		expect(foldedText(folded)).toEqual([BODY]);
		expect(folded.selection.main.head).toBe(doc.indexOf('\n> Because'));
	});

	test('folding a folded callout the selection opened just moves the cursor out', () => {
		const state = stateOf(DOC, DOC.indexOf('Because'));

		const folded = state.update(foldToggle(state, DOC.indexOf('> [!faq]'))).state;
		const elsewhere = folded.update({ selection: { anchor: 0 } }).state;

		expect([foldedText(folded), foldedText(elsewhere)]).toEqual([[BODY], [BODY]]);
	});

	test('opens while the selection is inside the body', () => {
		expect(foldedText(stateOf(DOC, DOC.indexOf('Because')))).toEqual([]);
		expect(foldedText(stateOf(DOC, DOC.indexOf('Why?')))).toEqual([BODY]);
	});
});
