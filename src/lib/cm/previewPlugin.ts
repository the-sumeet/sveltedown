import { syntaxTree } from '@codemirror/language';
import { ViewPlugin, type DecorationSet, type EditorView, type ViewUpdate } from '@codemirror/view';

/**
 * A plugin whose decorations are rebuilt whenever what they depend on can change: the
 * document, the visible ranges, the selection, focus, the (incrementally parsed) tree, the
 * configuration (props) or state effects (such as a drawing being saved).
 */
export function previewPlugin(build: (view: EditorView) => DecorationSet) {
	return ViewPlugin.fromClass(
		class {
			decorations: DecorationSet;

			constructor(view: EditorView) {
				this.decorations = build(view);
			}

			update(update: ViewUpdate) {
				if (
					update.docChanged ||
					update.viewportChanged ||
					update.selectionSet ||
					update.focusChanged ||
					syntaxTree(update.startState) !== syntaxTree(update.state) ||
					update.transactions.some((tr) => tr.reconfigured || tr.effects.length > 0)
				) {
					this.decorations = build(update.view);
				}
			}
		},
		{ decorations: (plugin) => plugin.decorations }
	);
}
