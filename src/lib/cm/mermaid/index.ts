import { EditorView } from '@codemirror/view';
import type { Extension } from '@codemirror/state';
import { blockPreviews } from '../blocks.js';
import { editorFocus } from '../focus.js';
import { fadeInOnMount } from '../motion.js';
import { mermaidDecorations, mermaidRenderer } from './decorations.js';
import { mermaidBlocks } from './model.js';
import { createRenderer, type MermaidLoader } from './renderer.js';
import { DIAGRAM_CLASS, ERROR_CLASS, LOADING_CLASS } from './widget.js';

const mermaidTheme = EditorView.theme({
	// Padding, not margins: CodeMirror's height map doesn't see margins.
	[`.${DIAGRAM_CLASS}`]: {
		paddingBlock: '0.5em',
		overflowX: 'auto',
		textAlign: 'center',
		cursor: 'pointer'
	},
	[`.${DIAGRAM_CLASS}[data-mode="preview"]`]: { cursor: 'default' },
	[`.${DIAGRAM_CLASS} svg`]: { maxWidth: '100%', height: 'auto' },
	...fadeInOnMount(`.${DIAGRAM_CLASS}[data-mode="replace"]`),
	[`.${LOADING_CLASS}`]: {
		minHeight: '4em',
		backgroundColor: 'var(--sd-image-placeholder-bg, #f3f4f6)',
		borderRadius: '4px'
	},
	[`.${ERROR_CLASS}`]: {
		marginTop: '0.25em',
		padding: '0.25em 0.75em',
		border: `1px dashed var(--sd-error-color, #dc2626)`,
		borderRadius: '4px',
		color: 'var(--sd-error-color, #dc2626)',
		fontFamily: 'var(--sd-font-mono, ui-monospace, monospace)',
		fontSize: '0.85em',
		textAlign: 'left',
		whiteSpace: 'pre-wrap'
	},
	[`.${ERROR_CLASS}[hidden]`]: { display: 'none' }
});

/**
 * ```mermaid fences render as diagrams (GitHub's convention). With the cursor inside, the
 * source shows with a live preview below it. Mermaid is loaded through `load` the first time
 * a diagram shows; without a loader, the fences stay code.
 */
export function mermaid(load: MermaidLoader | undefined): Extension {
	if (!load) return [];
	return [
		editorFocus,
		mermaidRenderer.of(createRenderer(load)),
		mermaidDecorations,
		blockPreviews.of(mermaidBlocks),
		mermaidTheme
	];
}

export type { MermaidApi, MermaidLoader } from './renderer.js';
