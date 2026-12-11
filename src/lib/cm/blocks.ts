import { Facet, Prec, type EditorState } from '@codemirror/state';
import { keymap, type Command } from '@codemirror/view';

interface Span {
	from: number;
	to: number;
}

/** Ranges that may render as block widgets (tables, diagrams), for keyboard navigation. */
export const blockPreviews = Facet.define<(state: EditorState) => readonly Span[]>();

/**
 * ArrowUp / ArrowDown: CodeMirror's vertical motion jumps over block widgets, so a rendered
 * block could never be entered from the keyboard. When the motion would cross one, stop at
 * the block's edge line instead, which reveals it.
 */
function enterBlockVertically(forward: boolean): Command {
	return (view) => {
		const { state } = view;
		const { main } = state.selection;
		if (!main.empty) return false;
		const target = view.moveVertically(main, forward).head;
		const [low, high] = forward ? [main.head, target] : [target, main.head];
		const crossed = state
			.facet(blockPreviews)
			.flatMap((provider) => provider(state))
			.filter((block) => low < block.from && block.to < high)
			.sort((a, b) => (forward ? a.from - b.from : b.to - a.to))[0];
		if (!crossed) return false;

		const anchor = forward ? crossed.from : state.doc.lineAt(crossed.to).from;
		view.dispatch({ selection: { anchor }, scrollIntoView: true, userEvent: 'select' });
		return true;
	};
}

export const blockNavigation = Prec.high(
	keymap.of([
		{ key: 'ArrowDown', run: enterBlockVertically(true) },
		{ key: 'ArrowUp', run: enterBlockVertically(false) }
	])
);
