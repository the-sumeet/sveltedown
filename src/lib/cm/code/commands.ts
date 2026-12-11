import { markdownLanguage } from '@codemirror/lang-markdown';
import { syntaxTree } from '@codemirror/language';
import type { EditorState, Line, StateCommand } from '@codemirror/state';
import type { SyntaxNode } from '@lezer/common';
import { UNDO_STEP } from '../lists/commands.js';

/** The fenced code block opened on `line`, if any. */
function fencedCodeOpenedOn(state: EditorState, line: Line): SyntaxNode | null {
	for (
		let node: SyntaxNode | null = syntaxTree(state).resolveInner(line.to, -1);
		node;
		node = node.parent
	) {
		if (node.name !== 'FencedCode') continue;
		return state.doc.lineAt(node.from).number === line.number ? node : null;
	}
	return null;
}

/** A line that can only open a fence: a fence followed by an info string. */
const OPENING_FENCE = /^[\s>]*(`{3,}|~{3,})[^\S\n]*[^\s`~]/;

/** Whether the rest of the note (from `from`) parses with every fence closed. */
function isBalanced(state: EditorState, from: number): boolean {
	let isClosed = true;
	markdownLanguage.parser.parse(state.sliceDoc(from)).iterate({
		enter: (node) => {
			if (!isClosed) return false;
			if (node.name !== 'FencedCode') return;
			isClosed = node.node.getChildren('CodeMark').length === 2;
			return false;
		}
	});
	return isClosed;
}

/** Whether a fence after `block` is left unclosed. */
function hasUnclosedFenceAfter(state: EditorState, block: SyntaxNode): boolean {
	let found = false;
	syntaxTree(state).iterate({
		from: block.to,
		enter: (node) => {
			if (found || node.name !== 'FencedCode' || node.from < block.to) return !found;
			found = node.node.getChildren('CodeMark').length < 2;
			return false;
		}
	});
	return found;
}

/**
 * Whether the fence `block` opens on `line` is new, with no closing fence of its own. The
 * tree can't always say: typed above another block, a new fence pairs with that block's fence.
 * Then either its body holds a line that can only open a fence (```lang), or the other block's
 * closing fence is left to open a fence that never closes, while without the new line the rest
 * of the note would be balanced.
 */
function isNewFence(state: EditorState, line: Line, block: SyntaxNode, fence: string): boolean {
	const marks = block.getChildren('CodeMark');
	if (marks.length < 2) return true;
	const bodyLines = state.sliceDoc(line.to, marks[1].from).split('\n');
	const opensInside = bodyLines.some((text) => OPENING_FENCE.exec(text)?.[1][0] === fence[0]);
	if (opensInside) return true;
	return (
		hasUnclosedFenceAfter(state, block) &&
		isBalanced(state, Math.min(line.to + 1, state.doc.length))
	);
}

/** List markers in a line's prefix become spaces; quote marks and indentation are kept. */
const continuationPrefix = (prefix: string) =>
	prefix.replace(/[-*+]|\d+[.)]/g, (marker) => ' '.repeat(marker.length));

/**
 * Enter at the end of a new opening fence (```js, say): adds the closing fence and puts the
 * cursor on the empty line between, as Typora and Notion do. Without it, the new fence would
 * turn the rest of the note into code, or pair with the next block's fence.
 */
export const closeFence: StateCommand = ({ state, dispatch }) => {
	const { main } = state.selection;
	if (state.readOnly || state.selection.ranges.length > 1 || !main.empty) return false;
	const line = state.doc.lineAt(main.head);
	if (main.head !== line.to) return false;
	const block = fencedCodeOpenedOn(state, line);
	const mark = block?.getChild('CodeMark');
	if (!block || !mark) return false;
	const fence = state.sliceDoc(mark.from, mark.to);
	if (!isNewFence(state, line, block, fence)) return false;

	const prefix = continuationPrefix(state.sliceDoc(line.from, mark.from));
	dispatch(
		state.update({
			changes: { from: line.to, insert: `\n${prefix}\n${prefix}${fence}` },
			selection: { anchor: line.to + 1 + prefix.length },
			scrollIntoView: true,
			...UNDO_STEP
		})
	);
	return true;
};
