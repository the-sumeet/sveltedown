import { EditorView } from '@codemirror/view';

/** Base look for a prose editor: no gutters, no focus outline, readable type. */
export const baseTheme = EditorView.theme({
	'&': {
		fontSize: 'var(--sd-font-size, 1rem)'
	},
	'&.cm-focused': {
		outline: 'none'
	},
	'.cm-scroller': {
		fontFamily: 'var(--sd-font-family, system-ui, sans-serif)',
		lineHeight: 'var(--sd-line-height, 1.6)'
	},
	// Only vertical padding here. CodeMirror's default `.cm-line` horizontal padding is kept
	// so the caret at the start of a line is not clipped by the scroller's overflow.
	'.cm-content': {
		paddingBlock: 'var(--sd-padding-block, 1rem)'
	}
});
