import { syntaxTree } from '@codemirror/language';
import { StateField, type EditorState, type Range } from '@codemirror/state';
import { Decoration, EditorView, type DecorationSet } from '@codemirror/view';
import { editorFocus } from '../focus.js';
import { mathRenderer } from '../math/decorations.js';
import { touches } from '../selection.js';
import { readTable } from './model.js';
import { TableWidget } from './widget.js';

/**
 * Top-level tables render as a block widget, except while the focused selection touches
 * them: then their raw Markdown shows.
 */
export function buildTableDecorations(state: EditorState, isFocused: boolean): DecorationSet {
	const decorations: Range<Decoration>[] = [];
	for (let node = syntaxTree(state).topNode.firstChild; node; node = node.nextSibling) {
		const table = node.name === 'Table' ? readTable(state, node) : null;
		if (!table) continue;

		if (isFocused && touches(state, table.from, table.to)) continue;
		const widget = new TableWidget(state, table);
		decorations.push(Decoration.replace({ widget, block: true }).range(table.from, table.to));
	}
	return Decoration.set(decorations);
}

const build = (state: EditorState) => buildTableDecorations(state, state.field(editorFocus));

export const tableDecorations = StateField.define<DecorationSet>({
	create: build,
	update: (decorations, tr) => {
		const hasFocusChanged = tr.startState.field(editorFocus) !== tr.state.field(editorFocus);
		const hasTreeChanged = syntaxTree(tr.startState) !== syntaxTree(tr.state);
		const hasMathChanged = tr.startState.facet(mathRenderer) !== tr.state.facet(mathRenderer);
		return tr.docChanged || tr.selection || hasFocusChanged || hasTreeChanged || hasMathChanged
			? build(tr.state)
			: decorations;
	},
	provide: (field) => EditorView.decorations.from(field)
});
