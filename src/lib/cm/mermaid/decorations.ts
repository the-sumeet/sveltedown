import { syntaxTree } from '@codemirror/language';
import { Facet, StateField, type EditorState, type Range } from '@codemirror/state';
import { Decoration, EditorView, type DecorationSet } from '@codemirror/view';
import { editorFocus } from '../focus.js';
import { touches } from '../selection.js';
import { mermaidBlocks } from './model.js';
import type { MermaidRenderer } from './renderer.js';
import { DiagramWidget } from './widget.js';

/** The renderer for this editor, or null when the app gave no `loadMermaid`. */
export const mermaidRenderer = Facet.define<MermaidRenderer, MermaidRenderer | null>({
	combine: (renderers) => renderers[0] ?? null
});

/**
 * Each mermaid fence renders as its diagram. While the focused selection touches it, the
 * source shows instead, with a live preview of the diagram below it.
 */
export function buildMermaidDecorations(
	state: EditorState,
	isFocused: boolean,
	renderer: MermaidRenderer | null
): DecorationSet {
	if (!renderer) return Decoration.none;
	const decorations: Range<Decoration>[] = [];
	for (const block of mermaidBlocks(state)) {
		if (isFocused && touches(state, block.from, block.to)) {
			const widget = new DiagramWidget(block.source, 'preview', renderer);
			decorations.push(Decoration.widget({ widget, block: true, side: 1 }).range(block.to));
		} else {
			const widget = new DiagramWidget(block.source, 'replace', renderer);
			decorations.push(Decoration.replace({ widget, block: true }).range(block.from, block.to));
		}
	}
	return Decoration.set(decorations);
}

const build = (state: EditorState) =>
	buildMermaidDecorations(state, state.field(editorFocus), state.facet(mermaidRenderer));

export const mermaidDecorations = StateField.define<DecorationSet>({
	create: build,
	update: (decorations, tr) => {
		const hasChanged =
			tr.docChanged ||
			tr.selection ||
			tr.startState.field(editorFocus) !== tr.state.field(editorFocus) ||
			tr.startState.facet(mermaidRenderer) !== tr.state.facet(mermaidRenderer) ||
			syntaxTree(tr.startState) !== syntaxTree(tr.state);
		return hasChanged ? build(tr.state) : decorations;
	},
	provide: (field) => EditorView.decorations.from(field)
});
