import { describe, expect, test, vi } from 'vitest';
import { EditorState, type Extension } from '@codemirror/state';
import type { Decoration } from '@codemirror/view';
import { drawingEditing, drawingOverrides, drawingSaved } from '../drawings/state.js';
import { markdownState } from '../../../tests/markdownState.js';
import { buildImageDecorations } from './decorations.js';
import { createImageSources } from './sources.js';
import { ImageWidget } from './widget.js';

interface Found {
	kind: 'hidden' | 'revealed' | 'image';
	text: string;
}

function decorationsOf(
	doc: string,
	cursor: number,
	isFocused = true,
	sources = createImageSources()
): Found[] {
	const state = markdownState(doc, cursor);
	const found: (Found & { from: number })[] = [];
	const set = buildImageDecorations(state, [{ from: 0, to: doc.length }], isFocused, sources);
	set.between(0, doc.length, (from, to, decoration: Decoration) => {
		const kind =
			decoration.spec.widget instanceof ImageWidget
				? 'image'
				: decoration.point
					? 'hidden'
					: 'revealed';
		found.push({ from, kind, text: doc.slice(from, to) });
	});
	return found.sort((a, b) => a.from - b.from).map(({ kind, text }) => ({ kind, text }));
}

const IMAGE = '![a](a.png)';

describe('buildImageDecorations', () => {
	test('hides the source of an image the cursor is not on, with the image after it', () => {
		expect(decorationsOf(`x\n\n${IMAGE}`, 0)).toEqual([
			{ kind: 'hidden', text: IMAGE },
			{ kind: 'image', text: '' }
		]);
	});

	test.each([
		['inside', 4],
		['right after', IMAGE.length]
	])('reveals the source, keeping the image, when the cursor is %s it', async (_, cursor) => {
		const sources = createImageSources();
		await sources.resolve('a.png');

		expect(decorationsOf(IMAGE, cursor, true, sources)).toEqual([
			{ kind: 'revealed', text: IMAGE },
			{ kind: 'image', text: '' }
		]);
	});

	test('loads nothing for a src still being typed, until the cursor leaves it', () => {
		const resolver = vi.fn((src: string) => src);
		const sources = createImageSources(resolver);

		expect(decorationsOf('![a](https://ex)', 15, true, sources)).toEqual([
			{ kind: 'revealed', text: '![a](https://ex)' }
		]);
		expect(resolver).not.toHaveBeenCalled();
	});

	test('shows the source of an image that spans a line break, with the image', () => {
		expect(decorationsOf('x\n\n![multi\nline](a.png)', 0)).toEqual([{ kind: 'image', text: '' }]);
	});

	test('hides every source while unfocused', () => {
		expect(decorationsOf(IMAGE, 4, false)[0].kind).toBe('hidden');
	});

	test('leaves images without a src, such as upload placeholders, as text', () => {
		expect(decorationsOf('![Uploading a.png…]()', 0)).toEqual([]);
	});

	test('leaves images in top-level tables to the table', () => {
		expect(decorationsOf(`x\n\n| ${IMAGE} |\n| - |`, 0)).toEqual([]);
	});

	test('gives the same widget to an unchanged image after edits elsewhere', () => {
		const sources = createImageSources();
		const widgetIn = (doc: string) => {
			let widget: ImageWidget | null = null;
			buildImageDecorations(
				markdownState(doc),
				[{ from: 0, to: doc.length }],
				false,
				sources
			).between(0, doc.length, (_from, _to, decoration) => {
				if (decoration.spec.widget) widget = decoration.spec.widget;
			});
			return widget as unknown as ImageWidget;
		};

		expect(widgetIn(`x ${IMAGE}`).eq(widgetIn(`xyz ${IMAGE}`))).toBe(true);
		expect(widgetIn(IMAGE).eq(widgetIn('![b](a.png)'))).toBe(false);
	});
});

describe('drawings', () => {
	const DRAWING = '![d](sketch.excalidraw.svg)';
	const open = () => {};

	function drawingOf(doc: string, extensions: Extension[]) {
		const state = markdownState(doc, 0, extensions);
		let widget: ImageWidget | null = null;
		buildImageDecorations(
			state,
			[{ from: 0, to: doc.length }],
			false,
			createImageSources()
		).between(0, doc.length, (_from, _to, decoration) => {
			if (decoration.spec.widget instanceof ImageWidget) widget = decoration.spec.widget;
		});
		return (widget as ImageWidget | null)?.drawing;
	}

	test('marks a drawing editable when the app opens drawings', () => {
		expect(drawingOf(DRAWING, [drawingEditing.of(open)])).toEqual({ open, override: null });
	});

	test('leaves drawings uneditable without an opener, or while read-only', () => {
		expect(drawingOf(DRAWING, [])).toEqual({ open: null, override: null });
		expect(drawingOf(DRAWING, [drawingEditing.of(open), EditorState.readOnly.of(true)])).toEqual({
			open: null,
			override: null
		});
	});

	test('shows a saved drawing from its saved URL', () => {
		const state = markdownState(DRAWING, 0, [drawingOverrides]);
		const saved = state.update({
			effects: drawingSaved.of({ src: 'sketch.excalidraw.svg', url: 'blob:new' })
		}).state;
		let widget: ImageWidget | null = null;
		buildImageDecorations(
			saved,
			[{ from: 0, to: DRAWING.length }],
			false,
			createImageSources()
		).between(0, DRAWING.length, (_from, _to, decoration) => {
			widget = decoration.spec.widget;
		});

		expect((widget as ImageWidget | null)?.drawing?.override).toBe('blob:new');
	});

	test('treats other images as plain images', () => {
		expect(drawingOf('![a](a.svg)', [drawingEditing.of(open)])).toBeNull();
	});
});
