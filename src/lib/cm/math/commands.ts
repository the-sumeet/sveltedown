import { language, syntaxTree } from '@codemirror/language';
import type { EditorState, StateCommand } from '@codemirror/state';
import type { Tree } from '@lezer/common';

/** Whether a parse has a top-level `$$` block with no closing `$$`. */
function hasUnclosedBlock(tree: Tree): boolean {
	for (let node = tree.topNode.firstChild; node; node = node.nextSibling) {
		if (node.name === 'BlockMath' && node.getChildren('BlockMathMark').length < 2) return true;
	}
	return false;
}

/**
 * Whether the `$$` line at `from`–`to` is a new block typed above an existing one: it then pairs
 * with that block's opening `$$`, leaving the old closing `$$` unclosed. Without the line, the
 * note would be balanced.
 */
function isNewOpener(state: EditorState, from: number, to: number): boolean {
	if (!hasUnclosedBlock(syntaxTree(state))) return false;
	const parser = state.facet(language)?.parser;
	if (!parser) return false;
	const without = state.sliceDoc(0, from) + state.sliceDoc(Math.min(to + 1, state.doc.length));
	return !hasUnclosedBlock(parser.parse(without));
}

/**
 * Enter at the end of a new `$$` line closes the block (`$$`, an empty line, `$$`) with the
 * cursor inside, as Enter does after a new code fence, including above an existing block.
 */
export const closeMathBlock: StateCommand = ({ state, dispatch }) => {
	const { main } = state.selection;
	if (state.readOnly || !main.empty || state.selection.ranges.length > 1) return false;
	const line = state.doc.lineAt(main.head);
	if (line.text.trim() !== '$$' || main.head !== line.to) return false;
	const node = syntaxTree(state).resolveInner(line.from + line.text.indexOf('$$'), 1);
	const block = node.name === 'BlockMath' ? node : node.parent;
	if (block?.name !== 'BlockMath' || block.from !== line.from + line.text.indexOf('$$'))
		return false;
	const isClosed = block.getChildren('BlockMathMark').length > 1;
	if (isClosed && !isNewOpener(state, line.from, line.to)) return false;

	dispatch(
		state.update({
			changes: { from: line.to, insert: '\n\n$$' },
			selection: { anchor: line.to + 1 },
			scrollIntoView: true,
			userEvent: 'input'
		})
	);
	return true;
};
