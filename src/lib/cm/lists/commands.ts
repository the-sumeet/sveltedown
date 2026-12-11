import { isolateHistory } from '@codemirror/commands';
import { syntaxTree } from '@codemirror/language';
import type {
	ChangeSpec,
	EditorState,
	Line,
	StateCommand,
	TransactionSpec
} from '@codemirror/state';
import type { SyntaxNode } from '@lezer/common';
import { listLines, RAW_BLOCKS, type Task } from './model.js';

/** A command's edit as its own undo step. Shared with other commands, e.g. code fences. */
export const UNDO_STEP = { userEvent: 'input', annotations: isolateHistory.of('full') } as const;

function taskOnLine(state: EditorState, pos: number): Task | null {
	const { from } = state.doc.lineAt(pos);
	return listLines(state, from, from)[0]?.item?.task ?? null;
}

const setTask = (task: Task, checked: boolean): ChangeSpec => ({
	from: task.marker.from + 1,
	to: task.marker.from + 2,
	insert: checked ? 'x' : ' '
});

/** Flips the task on `pos`'s line, as its own undo step. Null where there is nothing to flip. */
export function toggleTask(state: EditorState, pos: number): TransactionSpec | null {
	const task = state.readOnly ? null : taskOnLine(state, pos);
	return task ? { changes: setTask(task, !task.checked), ...UNDO_STEP } : null;
}

/**
 * Mod-Enter: toggles the tasks on the selected lines, checking them all if any is open.
 * Not handled off task lines, so Mod-Enter keeps its default there.
 */
export const toggleTasks: StateCommand = ({ state, dispatch }) => {
	if (state.readOnly) return false;
	const allTasks = state.selection.ranges.flatMap((range) =>
		listLines(state, range.from, range.to).flatMap((line) => line.item?.task ?? [])
	);
	// Several cursors on one line must flip its task once, not insert the change twice.
	const tasks = [...new Map(allTasks.map((task) => [task.marker.from, task])).values()];
	if (tasks.length === 0) return false;
	const checked = tasks.some((task) => !task.checked);
	dispatch(state.update({ changes: tasks.map((task) => setTask(task, checked)), ...UNDO_STEP }));
	return true;
};

/** CommonMark tab stops are 4 columns apart. */
const TAB_WIDTH = 4;

/** The column `pos` is at on its line, with tabs expanded. */
function columnAt(state: EditorState, pos: number): number {
	const line = state.doc.lineAt(pos);
	let column = 0;
	for (const ch of state.sliceDoc(line.from, pos)) {
		column = ch === '\t' ? column + TAB_WIDTH - (column % TAB_WIDTH) : column + 1;
	}
	return column;
}

/**
 * The innermost list item on the line of `pos`, read from the line's text, so the start of
 * a nested item's line (where its indentation is hidden) counts as that item. Null inside a
 * block quote, or in code or another raw block inside the item.
 */
function listItemAt(state: EditorState, pos: number): SyntaxNode | null {
	const line = state.doc.lineAt(pos);
	const textStart = line.from + line.text.length - line.text.trimStart().length;
	const at = Math.max(pos, Math.min(textStart, line.to));
	for (const side of [1, -1] as const) {
		for (
			let node: SyntaxNode | null = syntaxTree(state).resolveInner(at, side);
			node;
			node = node.parent
		) {
			if (node.name === 'Blockquote' || RAW_BLOCKS.test(node.name)) return null;
			if (node.name === 'ListItem') return node;
		}
	}
	return null;
}

/** How far an item's text sits from its marker: `- ` is 2, `1. ` is 3. Children nest by this. */
function contentOffset(state: EditorState, item: SyntaxNode): number {
	const mark = item.getChild('ListMark');
	if (!mark) return 0;
	const line = state.doc.lineAt(mark.to);
	let to = mark.to;
	while (to < line.to && state.sliceDoc(to, to + 1) === ' ') to++;
	return Math.max(to - mark.from, mark.to - mark.from + 1);
}

/** The non-blank lines of `item`, its children included. */
function itemLines(state: EditorState, item: SyntaxNode) {
	const first = state.doc.lineAt(item.from).number;
	const last = state.doc.lineAt(item.to).number;
	return Array.from({ length: last - first + 1 }, (_, i) => state.doc.line(first + i)).filter(
		(line) => line.text.trim() !== ''
	);
}

/**
 * The items the selection covers: the item at each range's start, and every item that
 * starts on a selected line. Items inside another selected item move with it, so they drop.
 */
function selectedItems(state: EditorState): SyntaxNode[] {
	const found = new Map<number, SyntaxNode>();
	for (const range of state.selection.ranges) {
		const first = state.doc.lineAt(range.from).number;
		const last = state.doc.lineAt(range.to).number;
		for (let number = first; number <= last; number++) {
			const line = state.doc.line(number);
			const item = listItemAt(state, number === first ? range.from : line.from);
			const startsHere = item && state.doc.lineAt(item.from).number === number;
			if (item && (number === first || startsHere)) found.set(item.from, item);
		}
	}
	const items = [...found.values()];
	return items.filter(
		(item) =>
			!items.some((other) => other !== item && other.from < item.from && item.to <= other.to)
	);
}

/** The column of an item's marker (the item's node may start before it, in its indentation). */
const markColumn = (state: EditorState, item: SyntaxNode) =>
	columnAt(state, item.getChild('ListMark')?.from ?? item.from);

/** Whether the item is indented with tabs, which then stay the indentation unit. */
const usesTabs = (state: EditorState, item: SyntaxNode) =>
	state.sliceDoc(state.doc.lineAt(item.from).from, item.from).includes('\t');

/** Removes up to `columns` columns of a line's leading whitespace. */
function dedent(line: Line, columns: number): ChangeSpec {
	let column = 0;
	let length = 0;
	while (column < columns && length < line.text.length) {
		const ch = line.text[length];
		if (ch !== ' ' && ch !== '\t') break;
		column = ch === '\t' ? column + TAB_WIDTH - (column % TAB_WIDTH) : column + 1;
		length++;
	}
	return { from: line.from, to: line.from + length };
}

/** The columns an item moves: positive to nest it, negative to un-nest it, 0 if it can't. */
type Shift = (state: EditorState, item: SyntaxNode) => number;

/**
 * Re-indents the selected items, with their children. Handled whenever the selection is in
 * a list, so Tab never falls through to indenting a single line there.
 */
function reindent(shift: Shift): StateCommand {
	return ({ state, dispatch }) => {
		if (state.readOnly) return false;
		const items = selectedItems(state);
		if (items.length === 0) return false;

		const changes = items.flatMap((item) => {
			const by = shift(state, item);
			if (by === 0) return [];
			const isTabbed = usesTabs(state, item);
			return itemLines(state, item).map((line): ChangeSpec => {
				if (by > 0) return { from: line.from, insert: isTabbed ? '\t' : ' '.repeat(by) };
				return dedent(line, isTabbed ? TAB_WIDTH : -by);
			});
		});
		if (changes.length > 0) dispatch(state.update({ changes, scrollIntoView: true, ...UNDO_STEP }));
		return true;
	};
}

/** Tab: nests the item, with its children, under the item above. A first item stays put. */
export const indentListItem = reindent((state, item) => {
	const previous = item.prevSibling;
	if (previous?.name !== 'ListItem') return 0;
	const contentColumn = markColumn(state, previous) + contentOffset(state, previous);
	return Math.max(0, contentColumn - markColumn(state, item));
});

/** Shift-Tab: moves the item, with its children, out to its parent's level. */
export const outdentListItem = reindent((state, item) => {
	const parent = item.parent?.parent;
	if (parent?.name !== 'ListItem') return 0;
	return Math.min(0, markColumn(state, parent) - markColumn(state, item));
});

/**
 * Enter on an empty last item of a top-level list ends the list with a blank line. Without
 * it, the text typed next would be a lazy continuation of the item above (CommonMark),
 * still part of the list. Anything else is left to lang-markdown's Enter.
 */
export const exitList: StateCommand = ({ state, dispatch }) => {
	const { main } = state.selection;
	if (state.readOnly || !main.empty) return false;
	const line = state.doc.lineAt(main.head);
	const [listLine] = listLines(state, line.from, line.from);
	if (!listLine?.item || listLine.depth > 0) return false;
	const item = listItemAt(state, listLine.item.mark.from);
	if (!item || item.nextSibling) return false;

	const { mark, task } = listLine.item;
	const contentFrom = task ? task.marker.to : mark.to;
	if (contentFrom < line.to || main.head < contentFrom) return false;

	dispatch(
		state.update({
			changes: { from: line.from, to: line.to, insert: '\n' },
			selection: { anchor: line.from + 1 },
			scrollIntoView: true,
			userEvent: 'input'
		})
	);
	return true;
};
