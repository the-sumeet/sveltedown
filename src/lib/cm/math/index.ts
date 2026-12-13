import { Prec, type Extension } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { blockPreviews } from '../blocks.js';
import { editorFocus } from '../focus.js';
import { MONO_FONT } from '../theme.js';
import { closeMathBlock } from './commands.js';
import {
	inlineMathPreview,
	MARK_CLASS,
	mathBlockDecorations,
	mathRenderer,
	SOURCE_CLASS
} from './decorations.js';
import { mathBlocks } from './model.js';
import { createMathRenderer, type KatexLoader } from './renderer.js';
import {
	DISPLAY_CLASS,
	EMPTY_CLASS,
	ERROR_CLASS,
	INVALID_CLASS,
	MATH_CLASS,
	PENDING_CLASS
} from './widget.js';

const MUTED = 'var(--sd-mark-color, #9ca3af)';
const ERROR = 'var(--sd-error-color, #dc2626)';

const mathTheme = EditorView.theme({
	[`.${MARK_CLASS}`]: { color: MUTED },
	[`.${SOURCE_CLASS}`]: { fontFamily: MONO_FONT, fontSize: '0.9em' },
	[`.${MATH_CLASS}`]: { cursor: 'text' },
	[`.${DISPLAY_CLASS}`]: {
		padding: '0.5em 6px',
		textAlign: 'center',
		overflowX: 'auto',
		overflowY: 'hidden'
	},
	[`.${DISPLAY_CLASS} .katex-display`]: { margin: '0' },
	[`.${DISPLAY_CLASS}[data-mode="preview"]`]: {
		borderTop: '1px dashed var(--sd-table-border, #e5e7eb)',
		cursor: 'default'
	},
	[`.${PENDING_CLASS}`]: { color: MUTED, fontFamily: MONO_FONT, fontSize: '0.9em' },
	[`.${EMPTY_CLASS}`]: { color: MUTED, fontSize: '0.9em', fontStyle: 'italic' },
	[`.${INVALID_CLASS}`]: {
		fontFamily: MONO_FONT,
		fontSize: '0.9em',
		textDecoration: `wavy underline ${ERROR}`,
		textUnderlineOffset: '0.2em'
	},
	[`.${ERROR_CLASS}`]: {
		color: ERROR,
		fontSize: '0.85em',
		fontFamily: MONO_FONT,
		textAlign: 'left'
	}
});

/**
 * Math with KaTeX: `$…$` inline, and `$$…$$` blocks or ```math fences as display math. Each
 * shows its source while the cursor is on it (blocks with a live preview below). KaTeX is
 * loaded through `load` the first time a formula shows; without a loader, math stays source.
 */
export function math(load: KatexLoader | undefined): Extension {
	const base = [
		inlineMathPreview,
		Prec.highest(keymap.of([{ key: 'Enter', run: closeMathBlock }])),
		mathTheme
	];
	if (!load) return base;
	return [
		...base,
		editorFocus,
		mathRenderer.of(createMathRenderer(load)),
		mathBlockDecorations,
		blockPreviews.of(mathBlocks)
	];
}

export type { KatexApi, KatexLoader } from './renderer.js';
