import { EditorView } from '@codemirror/view';

const CARET_GLIDE = '80ms ease-out';

/** Shared font and colour values, overridable through CSS custom properties. */
export const MONO_FONT = 'var(--sd-font-mono, ui-monospace, monospace)';
export const LINK_COLOR = 'var(--sd-link-color, #2563eb)';

/** Base look for a prose editor: no gutters, no focus outline, readable type, a gliding caret. */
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
		paddingBlock: 'var(--sd-padding-block, 1rem)',
		color: 'var(--sd-text-color, inherit)'
	},
	// Headings get room above them (the line's padding, so revealing `#` moves nothing).
	'.cm-sd-heading': { paddingTop: 'var(--sd-heading-space, 0)' },
	// CodeMirror reuses the cursor element and only moves it, so a transition makes it glide.
	'.cm-cursor': {
		transition: `left ${CARET_GLIDE}, top ${CARET_GLIDE}, height ${CARET_GLIDE}`,
		borderLeftColor: 'var(--sd-caret-color, currentColor)',
		borderLeftWidth: 'var(--sd-caret-width, 1.2px)'
	},
	// One colour, focused or not, when the app sets one; else CodeMirror's own (grey, or lilac
	// while focused).
	'.cm-selectionBackground': { background: 'var(--sd-selection-bg, #d9d9d9)' },
	'&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground': {
		background: 'var(--sd-selection-bg, #d7d4f0)'
	},
	'@media (prefers-reduced-motion: reduce)': {
		'.cm-cursor': { transition: 'none' }
	}
});
