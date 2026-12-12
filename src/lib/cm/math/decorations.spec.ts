import { describe, expect, test } from 'vitest';
import type { EditorState } from '@codemirror/state';
import type { Decoration } from '@codemirror/view';
import { markdownState } from '../../../tests/markdownState.js';
import { setFocus } from '../focus.js';
import { buildInlineMath, mathBlockDecorations } from './decorations.js';
import { math } from './index.js';
import { createMathRenderer } from './renderer.js';
import { MathWidget } from './widget.js';

const renderer = createMathRenderer(async () => ({
	default: { renderToString: (tex: string) => tex }
}));
const withMath = (doc: string, cursor: number) =>
	markdownState(doc, cursor, [
		math(async () => ({ default: { renderToString: (t: string) => t } }))
	]).update({ effects: setFocus.of(true) }).state;

function inlineOf(state: EditorState, withRenderer = true): string[] {
	const found: string[] = [];
	buildInlineMath(
		state,
		[{ from: 0, to: state.doc.length }],
		true,
		withRenderer ? renderer : null
	).between(0, state.doc.length, (from, to, deco: Decoration) => {
		const { widget, class: className } = deco.spec;
		found.push(
			widget instanceof MathWidget
				? `math(${widget.tex}):${state.sliceDoc(from, to)}`
				: `${className}:${state.sliceDoc(from, to)}`
		);
	});
	return found;
}

describe('inline math', () => {
	const doc = 'see $x^2$ here';

	test('renders while the cursor is elsewhere', () => {
		expect(inlineOf(withMath(doc, 0))).toEqual(['math(x^2):$x^2$']);
	});

	test('shows its source, marks muted, while the cursor is on it', () => {
		expect(inlineOf(withMath(doc, 6))).toEqual([
			'cm-sd-math-mark:$',
			'cm-sd-math-source:x^2',
			'cm-sd-math-mark:$'
		]);
	});

	test('stays source without a renderer', () => {
		expect(inlineOf(withMath(doc, 0), false)).toEqual([
			'cm-sd-math-mark:$',
			'cm-sd-math-source:x^2',
			'cm-sd-math-mark:$'
		]);
	});
});

describe('block math', () => {
	const doc = 'a\n\n$$\nx^2\n$$\n\nb';
	const blocksOf = (state: EditorState) => {
		const found: string[] = [];
		state.field(mathBlockDecorations).between(0, state.doc.length, (from, to, deco) => {
			const widget = deco.spec.widget as MathWidget;
			found.push(`${widget.mode}(${widget.tex}):${from}-${to}`);
		});
		return found;
	};

	test('replaces the block while the cursor is elsewhere', () => {
		expect(blocksOf(withMath(doc, 0))).toEqual(['block(x^2):3-12']);
	});

	test('shows its source with a live preview below while the cursor is in it', () => {
		expect(blocksOf(withMath(doc, 7))).toEqual(['preview(x^2):12-12']);
	});
});
