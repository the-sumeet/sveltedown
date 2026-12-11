import { describe, expect, test } from 'vitest';
import type { Decoration } from '@codemirror/view';
import { markdownState } from '../../../tests/markdownState.js';
import { buildListDecorations } from './decorations.js';
import { BulletWidget, CheckboxWidget } from './widgets.js';

/** Decorations as `kind:text` (or `kind@line`) strings in document order. */
function decorationsOf(doc: string, cursor: number, isFocused = true): string[] {
	const state = markdownState(doc, cursor);
	const found: { from: number; order: number; label: string }[] = [];
	buildListDecorations(state, [{ from: 0, to: doc.length }], isFocused).between(
		0,
		doc.length,
		(from, to, decoration: Decoration) => {
			const { widget, class: className = '', attributes } = decoration.spec;
			const text = doc.slice(from, to);
			// Each hidden range is a replacement plus a wrapping mark; count it once.
			if (className === 'cm-sd-hidden') return;
			let label: string;
			if (widget instanceof BulletWidget) label = `bullet(${widget.depth}):${text}`;
			else if (widget instanceof CheckboxWidget) label = `checkbox(${widget.checked}):${text}`;
			else if (attributes?.style)
				label = `line@${state.doc.lineAt(from).number}:${attributes.style}`;
			else if (decoration.point) label = `hidden:${text}`;
			else label = `${className.split(' ').join('+')}:${text}`;
			found.push({ from, order: found.length, label });
		}
	);
	return found.sort((a, b) => a.from - b.from || a.order - b.order).map(({ label }) => label);
}

describe('buildListDecorations', () => {
	test('replaces bullets with a glyph for their depth and hides indentation', () => {
		expect(decorationsOf('x\n\n- a\n  - b', 0)).toEqual([
			'line@3:--sd-list-depth: 0',
			'bullet(0):- ',
			'line@4:--sd-list-depth: 1',
			'hidden:  ',
			'bullet(1):- '
		]);
	});

	test('reveals the marker the cursor is on, keeping its width', () => {
		expect(decorationsOf('- a', 0)).toEqual([
			'line@1:--sd-list-depth: 0',
			'cm-sd-list-marker:- ',
			'cm-sd-revealed:- '
		]);
	});

	test('keeps the bullet while the cursor is in the item text', () => {
		expect(decorationsOf('- a', 2)).toEqual(['line@1:--sd-list-depth: 0', 'bullet(0):- ']);
	});

	test('keeps every bullet while unfocused', () => {
		expect(decorationsOf('- a', 0, false)).toEqual(['line@1:--sd-list-depth: 0', 'bullet(0):- ']);
	});

	test('shows ordered markers as text', () => {
		expect(decorationsOf('x\n\n1. a', 0)).toEqual([
			'line@3:--sd-list-depth: 0',
			'cm-sd-list-marker+cm-sd-list-number:1. '
		]);
	});

	test('replaces a task with a checkbox and marks done tasks', () => {
		expect(decorationsOf('x\n\n- [ ] open\n- [x] done', 0)).toEqual([
			'line@3:--sd-list-depth: 0',
			'checkbox(false):- [ ] ',
			'line@4:--sd-list-depth: 0',
			'checkbox(true):- [x] ',
			'cm-sd-task-done:done'
		]);
	});

	test('gives an ordered task its number and a checkbox', () => {
		expect(decorationsOf('x\n\n1. [ ] a', 0)).toEqual([
			'line@3:--sd-list-depth: 0',
			'cm-sd-list-marker+cm-sd-list-number:1. ',
			'checkbox(false):[ ] '
		]);
	});

	test('reveals a task marker the cursor is on', () => {
		expect(decorationsOf('- [ ] a', 3)).toEqual([
			'line@1:--sd-list-depth: 0',
			'cm-sd-list-marker:- [ ] ',
			'cm-sd-revealed:- [ ] '
		]);
	});

	test('hangs continuation lines at the item text', () => {
		expect(decorationsOf('x\n\n- a\n  more', 0)).toEqual([
			'line@3:--sd-list-depth: 0',
			'bullet(0):- ',
			'line@4:--sd-list-depth: 0',
			'hidden:  '
		]);
	});
});
