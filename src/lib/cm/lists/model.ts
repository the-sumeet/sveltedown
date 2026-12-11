import { syntaxTree } from '@codemirror/language';
import type { EditorState, Line } from '@codemirror/state';
import type { SyntaxNode } from '@lezer/common';

export interface Span {
	from: number;
	to: number;
}

export interface Task {
	/** `[ ]` or `[x]`, with the space after it. */
	marker: Span;
	checked: boolean;
	/** The task's text after the marker. */
	text: Span;
}

export interface ListItemStart {
	/** The list marker (`-`, `1.`, …) with the spaces after it, up to a task marker or the text. */
	mark: Span;
	ordered: boolean;
	task: Task | null;
}

export interface ListLine {
	/** Start of the line. */
	from: number;
	/** 0 for a top-level item, 1 for its children, and so on. */
	depth: number;
	/** The line's leading whitespace. */
	indent: Span;
	/** Set on the line an item starts on; null on its continuation lines. */
	item: ListItemStart | null;
}

/** Blocks inside a list item whose lines keep their source layout. */
export const RAW_BLOCKS = /^(FencedCode|CodeBlock|HTMLBlock|Table)$/;

const isSpace = (ch: string) => ch === ' ' || ch === '\t';

/** The innermost list item containing the line's first character, or null to leave the line alone. */
function enclosingItem(state: EditorState, pos: number): SyntaxNode | null {
	let item: SyntaxNode | null = null;
	for (
		let node: SyntaxNode | null = syntaxTree(state).resolveInner(pos, 1);
		node;
		node = node.parent
	) {
		if (node.name === 'Blockquote') return null;
		if (!item && RAW_BLOCKS.test(node.name)) return null;
		if (!item && node.name === 'ListItem') item = node;
	}
	return item;
}

function depthOf(item: SyntaxNode): number {
	let depth = 0;
	for (let node = item.parent; node; node = node.parent) {
		if (node.name === 'ListItem') depth++;
	}
	return depth;
}

function skipSpaces(state: EditorState, from: number, to: number): number {
	let pos = from;
	while (pos < to && isSpace(state.sliceDoc(pos, pos + 1))) pos++;
	return pos;
}

function itemStart(state: EditorState, item: SyntaxNode, line: Line): ListItemStart | null {
	const listMark = item.getChild('ListMark');
	if (!listMark) return null;
	const mark = { from: listMark.from, to: skipSpaces(state, listMark.to, line.to) };
	const taskNode = item.getChild('Task');
	const taskMarker = taskNode?.getChild('TaskMarker');
	const task =
		taskNode && taskMarker
			? {
					marker: { from: taskMarker.from, to: skipSpaces(state, taskMarker.to, line.to) },
					checked: /x/i.test(state.sliceDoc(taskMarker.from + 1, taskMarker.to - 1)),
					text: { from: skipSpaces(state, taskMarker.to, line.to), to: taskNode.to }
				}
			: null;
	return { mark, ordered: item.parent?.name === 'OrderedList', task };
}

/** The list lines among the lines touching `[from, to]`. */
export function listLines(state: EditorState, from: number, to: number): ListLine[] {
	const lines: ListLine[] = [];
	for (let pos = from; pos <= to;) {
		const line = state.doc.lineAt(pos);
		pos = line.to + 1;
		const textStart = skipSpaces(state, line.from, line.to);
		if (textStart === line.to) continue;
		const item = enclosingItem(state, textStart);
		if (!item) continue;

		const isItemStart = item.from === textStart;
		const start = isItemStart ? itemStart(state, item, line) : null;
		if (isItemStart && !start) continue;
		lines.push({
			from: line.from,
			depth: depthOf(item),
			indent: { from: line.from, to: textStart },
			item: start
		});
	}
	return lines;
}
