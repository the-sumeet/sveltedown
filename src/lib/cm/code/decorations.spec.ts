import { describe, expect, test } from 'vitest';
import type { Extension } from '@codemirror/state';
import type { Decoration } from '@codemirror/view';
import { mermaidRenderer } from '../mermaid/decorations.js';
import { createRenderer } from '../mermaid/renderer.js';
import { markdownState } from '../../../tests/markdownState.js';
import { buildCodeDecorations } from './decorations.js';
import { HeaderWidget } from './widgets.js';

const DOC = 'intro\n\n```js\nlet a\n```\n\nend';

/** Line classes, hidden and revealed slices, and header widgets, in document order. */
function decorationsOf(
	doc: string,
	cursor: number,
	isFocused = true,
	extensions: Extension[] = []
) {
	const found: string[] = [];
	const state = markdownState(doc, cursor, extensions);
	buildCodeDecorations(state, [{ from: 0, to: doc.length }], isFocused).between(
		0,
		doc.length,
		(from, to, decoration: Decoration) => {
			const { spec } = decoration;
			const line = state.doc.lineAt(from).number;
			if (spec.widget instanceof HeaderWidget) {
				found.push(`${line}: header(${spec.widget.language})`);
			} else if (spec.attributes?.class) {
				found.push(`${line}: line ${spec.attributes.class}`);
			} else if (decoration.point) {
				found.push(`${line}: hide ${JSON.stringify(doc.slice(from, to))}`);
			} else if (spec.class === 'cm-sd-revealed') {
				found.push(`${line}: reveal ${JSON.stringify(doc.slice(from, to))}`);
			}
		}
	);
	// RangeSet.between reports point and mark ranges in separate passes; order by line.
	return found.sort((a, b) => parseInt(a) - parseInt(b));
}

describe('buildCodeDecorations', () => {
	test('boxes a fenced block, hiding its fences behind a header with the language', () => {
		expect(decorationsOf(DOC, 0)).toEqual([
			'3: line cm-sd-code-line cm-sd-code-first',
			'3: header(js)',
			'3: hide "```js"',
			'4: line cm-sd-code-line',
			'5: line cm-sd-code-line cm-sd-code-last',
			'5: hide "```"'
		]);
	});

	test('reveals the fences while the cursor is in the block', () => {
		expect(decorationsOf(DOC, DOC.indexOf('let'))).toEqual([
			'3: line cm-sd-code-line cm-sd-code-first',
			'3: reveal "```js"',
			'4: line cm-sd-code-line',
			'5: line cm-sd-code-line cm-sd-code-last',
			'5: reveal "```"'
		]);
	});

	test('hides the fences of every block while unfocused', () => {
		expect(decorationsOf(DOC, DOC.indexOf('let'), false)).toContain('3: hide "```js"');
	});

	test('boxes an indented block without a header', () => {
		expect(decorationsOf('text\n\n    code\n    more', 0)).toEqual([
			'3: line cm-sd-code-line cm-sd-code-first',
			'4: line cm-sd-code-line cm-sd-code-last'
		]);
	});

	test('boxes a one-line unclosed fence as both first and last line', () => {
		expect(decorationsOf('```', 3)).toEqual([
			'1: line cm-sd-code-line cm-sd-code-first cm-sd-code-last',
			'1: reveal "```"'
		]);
	});

	test('leaves a rendered diagram to the diagram, boxing it only while it is edited', () => {
		const doc = 'intro\n\n```mermaid\ngraph TD\n```';
		const diagrams = [mermaidRenderer.of(createRenderer(() => new Promise(() => {})))];

		expect(decorationsOf(doc, 0, true, diagrams)).toEqual([]);
		expect(decorationsOf(doc, doc.indexOf('graph'), true, diagrams)).toContain(
			'3: reveal "```mermaid"'
		);
		expect(decorationsOf(doc, 0)).toContain('3: header(mermaid)');
	});

	test('leaves a fence opened on a list item line to the list', () => {
		expect(decorationsOf('- ```py\n  x\n  ```', 12)).toEqual([]);
	});

	test('keeps the header widget across edits elsewhere in the note', () => {
		const header = (doc: string) => {
			let widget: HeaderWidget | null = null;
			buildCodeDecorations(markdownState(doc), [{ from: 0, to: doc.length }], false).between(
				0,
				doc.length,
				(_f, _t, d) => {
					if (d.spec.widget instanceof HeaderWidget) widget = d.spec.widget;
				}
			);
			return widget as unknown as HeaderWidget;
		};

		expect(header(`a\n\n${DOC}`).eq(header(`abc\n\n${DOC}`))).toBe(true);
		expect(header(DOC).eq(header(DOC.replace('let a', 'let b')))).toBe(false);
	});
});
