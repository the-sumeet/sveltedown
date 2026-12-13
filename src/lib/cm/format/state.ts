import { syntaxTree } from '@codemirror/language';
import type { EditorState } from '@codemirror/state';
import type { SyntaxNode } from '@lezer/common';

export type FormatMark = 'bold' | 'italic' | 'strikethrough' | 'highlight' | 'code' | 'link';
export type FormatBlock =
	| 'paragraph'
	| 'h1'
	| 'h2'
	| 'h3'
	| 'h4'
	| 'h5'
	| 'h6'
	| 'bulletList'
	| 'orderedList'
	| 'taskList'
	| 'quote'
	| 'codeBlock';

/** The styles at the cursor (the main selection's head), for a toolbar to show. */
export interface FormatState {
	readonly marks: ReadonlySet<FormatMark>;
	readonly block: FormatBlock;
}

const MARKS: Readonly<Record<string, FormatMark>> = {
	StrongEmphasis: 'bold',
	Emphasis: 'italic',
	Strikethrough: 'strikethrough',
	Highlight: 'highlight',
	InlineCode: 'code',
	Link: 'link',
	WikiLink: 'link',
	Autolink: 'link',
	URL: 'link'
};

/** Nodes around `pos`, innermost first, whichever side of it they are on. */
function nodesAround(state: EditorState, pos: number): SyntaxNode[] {
	const seen = new Set<string>();
	const nodes: SyntaxNode[] = [];
	for (const side of [-1, 1] as const) {
		for (
			let node: SyntaxNode | null = syntaxTree(state).resolveInner(pos, side);
			node;
			node = node.parent
		) {
			const key = `${node.name}:${node.from}`;
			if (seen.has(key)) continue;
			seen.add(key);
			nodes.push(node);
		}
	}
	return nodes;
}

function blockOf(node: SyntaxNode): FormatBlock | null {
	const { name } = node;
	if (name === 'FencedCode' || name === 'CodeBlock') return 'codeBlock';
	const heading = /^(?:ATX|Setext)Heading([1-6])$/.exec(name);
	if (heading) return `h${heading[1]}` as FormatBlock;
	if (name === 'ListItem') {
		if (node.getChild('Task')) return 'taskList';
		return node.parent?.name === 'OrderedList' ? 'orderedList' : 'bulletList';
	}
	if (name === 'Blockquote') return 'quote';
	return null;
}

export function formatState(state: EditorState): FormatState {
	const pos = state.selection.main.head;
	const nodes = nodesAround(state, pos).filter((node) => node.from <= pos && node.to >= pos);
	const marks = new Set<FormatMark>();
	let block: FormatBlock | null = null;
	for (const node of nodes.sort((a, b) => a.to - a.from - (b.to - b.from))) {
		const mark = MARKS[node.name];
		// The cursor right after a closing mark is outside the style, as for typing.
		if (mark && pos > node.from && pos < node.to) marks.add(mark);
		block ??= blockOf(node);
	}
	return { marks, block: block ?? 'paragraph' };
}

/** Whether two states show the same thing. */
export function sameFormatState(a: FormatState, b: FormatState): boolean {
	return (
		a.block === b.block &&
		a.marks.size === b.marks.size &&
		[...a.marks].every((m) => b.marks.has(m))
	);
}
