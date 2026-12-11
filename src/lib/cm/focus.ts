import { StateEffect, StateField } from '@codemirror/state';
import { EditorView } from '@codemirror/view';

/** Sets `editorFocus` (dispatched by CodeMirror on focus changes; tests use it directly). */
export const setFocus = StateEffect.define<boolean>();

/**
 * Whether the editor has focus, as editor state. Block decorations must come from state,
 * which can't read `view.hasFocus`.
 */
export const editorFocus = StateField.define<boolean>({
	create: () => false,
	update: (isFocused, tr) =>
		tr.effects.reduce((value, effect) => (effect.is(setFocus) ? effect.value : value), isFocused),
	provide: () => EditorView.focusChangeEffect.of((_state, focusing) => setFocus.of(focusing))
});

/** Brings `editorFocus` in line with the DOM, e.g. after `view.setState` reset it. */
export function syncEditorFocus(view: EditorView): void {
	if (view.state.field(editorFocus) !== view.hasFocus) {
		view.dispatch({ effects: setFocus.of(view.hasFocus) });
	}
}
