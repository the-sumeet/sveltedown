import { Prec } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { closeFence } from './commands.js';
import { codePreview, FIRST_CLASS, LAST_CLASS, LINE_CLASS } from './decorations.js';
import { COPY_CLASS, HEADER_CLASS, LABEL_CLASS } from './widgets.js';

const BACKGROUND = 'var(--sd-code-bg, #f6f8fa)';
const RADIUS = 'var(--sd-code-radius, 6px)';
const MUTED = 'var(--sd-mark-color, #9ca3af)';
/** Horizontal room inside the box, on top of CodeMirror's own line padding. */
const INSET = '0.75em';

const codeTheme = EditorView.theme({
	[`.${LINE_CLASS}`]: {
		backgroundColor: BACKGROUND,
		paddingInline: `calc(6px + ${INSET})`,
		fontFamily: 'var(--sd-font-mono, ui-monospace, monospace)',
		fontSize: 'var(--sd-code-font-size, 0.9em)',
		// One text row, even when a hidden fence is all the line holds, so revealing it moves nothing.
		minHeight: 'calc(var(--sd-line-height, 1.6) * 1em)'
	},
	[`.${FIRST_CLASS}`]: {
		position: 'relative',
		borderTopLeftRadius: RADIUS,
		borderTopRightRadius: RADIUS
	},
	[`.${LAST_CLASS}`]: { borderBottomLeftRadius: RADIUS, borderBottomRightRadius: RADIUS },
	// The header sits over the hidden opening fence, so it takes no room of its own.
	[`.${HEADER_CLASS}`]: {
		position: 'absolute',
		insetBlock: '0',
		right: INSET,
		display: 'flex',
		alignItems: 'center',
		gap: '0.75em',
		fontFamily: 'var(--sd-font-family, system-ui, sans-serif)',
		fontSize: '0.8em',
		color: MUTED,
		userSelect: 'none'
	},
	[`.${LABEL_CLASS}`]: { cursor: 'text' },
	[`.${COPY_CLASS}`]: {
		font: 'inherit',
		color: 'inherit',
		background: 'none',
		border: 'none',
		padding: '0',
		cursor: 'pointer',
		opacity: '0',
		transition: 'opacity 120ms ease-out'
	},
	[`.${FIRST_CLASS}:hover .${COPY_CLASS}, .${COPY_CLASS}:focus-visible`]: { opacity: '1' },
	[`.${COPY_CLASS}:hover`]: { color: 'var(--sd-link-color, #2563eb)' },
	'@media (prefers-reduced-motion: reduce)': { [`.${COPY_CLASS}`]: { transition: 'none' } }
});

/**
 * Code blocks are drawn as a box with syntax highlighting. Their fences hide behind a header
 * (language and copy button) until the cursor enters, and Enter after a new ```lang closes it.
 */
export const codeBlocks = [
	codePreview,
	Prec.highest(keymap.of([{ key: 'Enter', run: closeFence }])),
	codeTheme
];
