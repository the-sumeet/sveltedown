import { EditorView } from '@codemirror/view';

/** Base look for a prose editor: no gutters, no focus outline, readable type. */
export const baseTheme = EditorView.theme({
	'&': {
		height: '100%',
		fontSize: 'var(--sd-font-size, 1rem)'
	},
	'&.cm-focused': {
		outline: 'none'
	},
	'.cm-scroller': {
		fontFamily: 'var(--sd-font-family, system-ui, sans-serif)',
		lineHeight: 'var(--sd-line-height, 1.6)'
	},
	'.cm-content': {
		padding: 'var(--sd-padding, 1rem 0)'
	},
	'.cm-line': {
		padding: '0'
	}
});
