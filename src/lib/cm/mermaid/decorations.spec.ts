import { describe, expect, test } from 'vitest';
import type { Decoration } from '@codemirror/view';
import { markdownState } from '../../../tests/markdownState.js';
import { buildMermaidDecorations } from './decorations.js';
import { createRenderer, type MermaidRenderer } from './renderer.js';
import { DiagramWidget } from './widget.js';

const renderer: MermaidRenderer = createRenderer(() => new Promise(() => {}));

const DOC = 'intro\n\n```mermaid\ngraph TD\n```\n\nend';
const FENCE = '```mermaid\ngraph TD\n```';

function decorationsOf(
	doc: string,
	cursor: number,
	isFocused = true,
	with_: MermaidRenderer | null = renderer
) {
	const found: string[] = [];
	buildMermaidDecorations(markdownState(doc, cursor), isFocused, with_).between(
		0,
		doc.length,
		(from, to, decoration: Decoration) => {
			const widget = decoration.spec.widget;
			if (!(widget instanceof DiagramWidget)) return;
			const block = decoration.spec.block ? 'block ' : '';
			found.push(`${block}${widget.mode}(${widget.source}):${JSON.stringify(doc.slice(from, to))}`);
		}
	);
	return found;
}

describe('buildMermaidDecorations', () => {
	test('replaces a diagram the cursor is not on with its rendering', () => {
		expect(decorationsOf(DOC, 0)).toEqual([`block replace(graph TD):${JSON.stringify(FENCE)}`]);
	});

	test('shows the source with a live preview below while the cursor is in it', () => {
		expect(decorationsOf(DOC, DOC.indexOf('graph'))).toEqual(['block preview(graph TD):""']);
	});

	test('renders every diagram while unfocused', () => {
		expect(decorationsOf(DOC, DOC.indexOf('graph'), false)).toEqual([
			`block replace(graph TD):${JSON.stringify(FENCE)}`
		]);
	});

	test('leaves other code blocks alone', () => {
		expect(decorationsOf('```js\nx\n```', 0)).toEqual([]);
	});

	test('does nothing without a renderer (no loadMermaid)', () => {
		expect(decorationsOf(DOC, 0, true, null)).toEqual([]);
	});

	test('keeps the widget across edits elsewhere', () => {
		const widgetIn = (doc: string) => {
			let widget: DiagramWidget | null = null;
			buildMermaidDecorations(markdownState(doc), false, renderer).between(
				0,
				doc.length,
				(_f, _t, d) => {
					widget = d.spec.widget;
				}
			);
			return widget as unknown as DiagramWidget;
		};

		expect(widgetIn(`a\n\n${FENCE}`).eq(widgetIn(`abc\n\n${FENCE}`))).toBe(true);
	});
});
