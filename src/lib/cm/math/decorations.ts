import { syntaxTree } from '@codemirror/language';
import { Facet, StateField, type EditorState, type Range } from '@codemirror/state';
import { Decoration, EditorView, type DecorationSet } from '@codemirror/view';
import { editorFocus } from '../focus.js';
import { previewPlugin } from '../previewPlugin.js';
import { touches } from '../selection.js';
import { mathBlocks } from './model.js';
import type { MathRenderer } from './renderer.js';
import { MathWidget } from './widget.js';

export const MARK_CLASS = 'cm-sd-math-mark';
export const SOURCE_CLASS = 'cm-sd-math-source';

/** The renderer for this editor, or null when the app gave no `loadKatex`. */
export const mathRenderer = Facet.define<MathRenderer, MathRenderer | null>({
	combine: (renderers) => renderers[0] ?? null
});

const mark = Decoration.mark({ class: MARK_CLASS });
const source = Decoration.mark({ class: SOURCE_CLASS });

/**
 * Inline `$…$` within `ranges`: rendered with KaTeX, or (while the focused selection touches
 * it, or without a renderer) its source with the `$` marks muted.
 */
export function buildInlineMath(
	state: EditorState,
	ranges: readonly { from: number; to: number }[],
	isFocused: boolean,
	renderer: MathRenderer | null
): DecorationSet {
	const decorations: Range<Decoration>[] = [];
	for (const { from, to } of ranges) {
		syntaxTree(state).iterate({
			from,
			to,
			enter: ({ name, node }) => {
				if (name !== 'InlineMath') return;
				const [open, close] = node.getChildren('InlineMathMark');
				const tex = state.sliceDoc(open.to, close.from);
				if (renderer && !(isFocused && touches(state, node.from, node.to))) {
					const widget = new MathWidget(tex, 'inline', renderer);
					decorations.push(Decoration.replace({ widget }).range(node.from, node.to));
				} else {
					decorations.push(
						mark.range(open.from, open.to),
						source.range(open.to, close.from),
						mark.range(close.from, close.to)
					);
				}
				return false;
			}
		});
	}
	return Decoration.set(decorations, true);
}

export const inlineMathPreview = previewPlugin((view) =>
	buildInlineMath(view.state, view.visibleRanges, view.hasFocus, view.state.facet(mathRenderer))
);

/**
 * Top-level display math renders as its formula. While the focused selection touches it, the
 * source shows instead, with a live preview of the formula below it.
 */
function buildBlocks(state: EditorState): DecorationSet {
	const renderer = state.facet(mathRenderer);
	if (!renderer) return Decoration.none;
	const isFocused = state.field(editorFocus, false) ?? false;
	const decorations: Range<Decoration>[] = [];
	for (const block of mathBlocks(state)) {
		if (isFocused && touches(state, block.from, block.to)) {
			const widget = new MathWidget(block.tex, 'preview', renderer);
			decorations.push(Decoration.widget({ widget, block: true, side: 1 }).range(block.to));
		} else {
			const widget = new MathWidget(block.tex, 'block', renderer);
			decorations.push(Decoration.replace({ widget, block: true }).range(block.from, block.to));
		}
	}
	return Decoration.set(decorations);
}

export const mathBlockDecorations = StateField.define<DecorationSet>({
	create: buildBlocks,
	update: (decorations, tr) =>
		tr.docChanged ||
		tr.selection ||
		tr.startState.field(editorFocus, false) !== tr.state.field(editorFocus, false) ||
		tr.startState.facet(mathRenderer) !== tr.state.facet(mathRenderer) ||
		syntaxTree(tr.startState) !== syntaxTree(tr.state)
			? buildBlocks(tr.state)
			: decorations,
	// Block widgets must come from state, not a plugin.
	provide: (field) => EditorView.decorations.from(field)
});
