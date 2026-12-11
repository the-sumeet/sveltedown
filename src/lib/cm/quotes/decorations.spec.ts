import { describe, expect, test } from 'vitest';
import type { Decoration } from '@codemirror/view';
import { markdownState } from '../../../tests/markdownState.js';
import { buildQuoteDecorations } from './decorations.js';
import { quotes } from './index.js';
import { CalloutIconWidget, FoldWidget } from './widgets.js';

/** Decorations as readable labels, in document order. */
function decorationsOf(doc: string, cursor: number, isFocused = true): string[] {
	const state = markdownState(doc, cursor, [quotes]);
	const found: { from: number; order: number; label: string }[] = [];
	buildQuoteDecorations(state, [{ from: 0, to: doc.length }], isFocused).between(
		0,
		doc.length,
		(from, to, decoration: Decoration) => {
			const { widget, class: className = '', attributes } = decoration.spec;
			const text = doc.slice(from, to);
			if (className === 'cm-sd-hidden') return;
			let label: string;
			if (widget instanceof CalloutIconWidget)
				label = `icon(${widget.kind},${widget.label}):${JSON.stringify(text)}`;
			else if (widget instanceof FoldWidget) label = `fold(${widget.isFolded})`;
			else if (attributes?.style)
				label = `line@${state.doc.lineAt(from).number}.${className}:${attributes.style}`;
			else if (decoration.point) label = `hidden:${JSON.stringify(text)}`;
			else label = `${className}:${JSON.stringify(text)}`;
			found.push({ from, order: found.length, label });
		}
	);
	return found.sort((a, b) => a.from - b.from || a.order - b.order).map(({ label }) => label);
}

describe('buildQuoteDecorations', () => {
	test('hides the `>` marks of lines the cursor is not on, and indents by depth', () => {
		expect(decorationsOf('x\n> a\n> > b', 0)).toEqual([
			'line@2.cm-sd-quote-line:--sd-quote-depth: 1; --sd-quote-marks: 1',
			'hidden:"> "',
			'line@3.cm-sd-quote-line:--sd-quote-depth: 2; --sd-quote-marks: 2',
			'hidden:"> > "'
		]);
	});

	test('reveals the marks of the line the cursor is on, one fixed slot per level', () => {
		expect(decorationsOf('> > b', 5)).toEqual([
			'line@1.cm-sd-quote-line cm-sd-quote-revealed:--sd-quote-depth: 2; --sd-quote-marks: 2',
			'cm-sd-quote-mark:"> "',
			'cm-sd-revealed:"> "',
			'cm-sd-quote-mark:"> "',
			'cm-sd-revealed:"> "'
		]);
	});

	test('hides everything while the editor is unfocused', () => {
		expect(decorationsOf('> a', 3, false)).toEqual([
			'line@1.cm-sd-quote-line:--sd-quote-depth: 1; --sd-quote-marks: 1',
			'hidden:"> "'
		]);
	});

	test('gives lazy lines the quote’s indent but nothing to hide', () => {
		expect(decorationsOf('> a\nlazy', 0)).toEqual([
			'line@1.cm-sd-quote-line cm-sd-quote-revealed:--sd-quote-depth: 1; --sd-quote-marks: 1',
			'cm-sd-quote-mark:"> "',
			'cm-sd-revealed:"> "',
			'line@2.cm-sd-quote-line:--sd-quote-depth: 1; --sd-quote-marks: 0'
		]);
	});
});

describe('callouts', () => {
	const doc = 'x\n> [!tip] Remember\n> body';

	test('show an icon for the marker, the custom title as text, and the kind on every line', () => {
		expect(decorationsOf(doc, 0)).toEqual([
			'line@2.cm-sd-quote-line cm-sd-callout cm-sd-callout-tip cm-sd-callout-title:--sd-quote-depth: 1; --sd-quote-marks: 1',
			'hidden:"> "',
			'icon(tip,null):"[!tip] "',
			'cm-sd-callout-title-text:"Remember"',
			'line@3.cm-sd-quote-line cm-sd-callout cm-sd-callout-tip cm-sd-callout-last:--sd-quote-depth: 1; --sd-quote-marks: 1',
			'hidden:"> "'
		]);
	});

	test('show the type as the title when there is no custom one', () => {
		expect(decorationsOf('x\n> [!WARNING]\n> careful', 0)).toContain(
			'icon(warning,Warning):"[!WARNING]"'
		);
	});

	test('reveal the raw marker while the cursor is on the title line', () => {
		expect(decorationsOf(doc, 8)).toEqual(
			expect.arrayContaining([
				'cm-sd-callout-marker:"[!tip]"',
				'cm-sd-callout-title-text:"Remember"'
			])
		);
		expect(decorationsOf(doc, 8).some((label) => label.startsWith('icon('))).toBe(false);
	});

	test('end the box at the title line while folded, and at the body when open', () => {
		const lastLines = (doc: string, cursor = 0) =>
			decorationsOf(doc, cursor)
				.filter((label) => label.includes('cm-sd-callout-last'))
				.map((label) => label.split('.')[0]);

		expect(lastLines('x\n> [!faq]- Why?\n> Because.')).toEqual(['line@2']);
		expect(lastLines('x\n> [!faq]+ Why?\n> Because.')).toEqual(['line@3']);
		// The cursor in the body opens it.
		expect(lastLines('x\n> [!faq]- Why?\n> Because.', 20)).toEqual(['line@3']);
	});

	test('show the fold toggle open while the selection has the body open', () => {
		const doc = 'x\n> [!faq]- Why?\n> Because.';

		expect(decorationsOf(doc, doc.indexOf('Because'))).toContain('fold(false)');
	});

	test('get no fold toggle without a body to fold', () => {
		expect(
			decorationsOf('x\n> [!faq]- Just a question', 0).some((l) => l.startsWith('fold('))
		).toBe(false);
	});

	test('get a fold toggle when foldable, showing whether they are folded', () => {
		expect(decorationsOf('x\n> [!faq]- Why?\n> Because.', 0)).toContain('fold(true)');
		expect(decorationsOf('x\n> [!faq]+ Why?\n> Because.', 0)).toContain('fold(false)');
		expect(decorationsOf(doc, 0).some((label) => label.startsWith('fold('))).toBe(false);
	});
});
