import { describe, expect, test } from 'vitest';
import { markdownState } from '../../../tests/markdownState.js';
import { drawingOverrides, drawingSaved } from './state.js';

describe('drawingOverrides', () => {
	test('shows a saved drawing from its new URL, replacing any earlier one', () => {
		let state = markdownState('', 0, [drawingOverrides]);

		state = state.update({
			effects: drawingSaved.of({ src: 'a.excalidraw.svg', url: 'blob:1' })
		}).state;
		state = state.update({
			effects: drawingSaved.of({ src: 'a.excalidraw.svg', url: 'blob:2' })
		}).state;
		state = state.update({
			effects: drawingSaved.of({ src: 'b.excalidraw.svg', url: 'blob:3' })
		}).state;

		expect(Object.fromEntries(state.field(drawingOverrides))).toEqual({
			'a.excalidraw.svg': 'blob:2',
			'b.excalidraw.svg': 'blob:3'
		});
	});

	test('survives document edits', () => {
		let state = markdownState('', 0, [drawingOverrides]);
		state = state.update({
			effects: drawingSaved.of({ src: 'a.excalidraw.svg', url: 'blob:1' })
		}).state;

		state = state.update({ changes: { from: 0, insert: 'x' } }).state;

		expect(state.field(drawingOverrides).get('a.excalidraw.svg')).toBe('blob:1');
	});
});
