import { syntaxTree } from '@codemirror/language';
import type { EditorState } from '@codemirror/state';
import type { SyntaxNode } from '@lezer/common';

export interface Span {
	from: number;
	to: number;
}

export interface CodeBlock extends Span {
	/** Every line the block is on, from the start of its first line to the end of its last. */
	lines: Span;
	/** The opening fence with its info string. Null for indented code. */
	open: Span | null;
	/** The closing fence. Null for indented code and unclosed fences. */
	close: Span | null;
	/** The first word of the info string, or ''. */
	language: string;
	/** The code, without fences, quote marks or indentation (what a copy button copies). */
	code: string;
}

const CODE_NODES = /^(FencedCode|CodeBlock)$/;

/** CommonMark tab stops are 4 columns apart. */
const TAB_WIDTH = 4;
const QUOTE_MARK = /^ {0,3}> ?/;

/** What a block's container puts before each of its lines: quote marks, then indentation. */
interface Container {
	quoteDepth: number;
	columns: number;
}

/** The container of a block whose first line has `prefix` before the block starts. */
function containerOf(prefix: string): Container {
	const quoteDepth = (prefix.match(/>/g) ?? []).length;
	const indent = prefix.replace(/^.*> ?/, '');
	let columns = 0;
	for (const ch of indent) columns += ch === '\t' ? TAB_WIDTH - (columns % TAB_WIDTH) : 1;
	return { quoteDepth, columns };
}

/**
 * `text` without its container's prefix. A tab that reaches past the indentation leaves its
 * remaining columns as spaces, as CommonMark reads it.
 */
function withoutContainer(text: string, { quoteDepth, columns }: Container): string {
	let rest = text;
	for (let depth = 0; depth < quoteDepth; depth++) rest = rest.replace(QUOTE_MARK, '');
	let column = 0;
	let i = 0;
	while (column < columns && i < rest.length) {
		if (rest[i] === ' ') {
			column++;
		} else if (rest[i] === '\t') {
			const end = column + TAB_WIDTH - (column % TAB_WIDTH);
			if (end > columns) return ' '.repeat(end - columns) + rest.slice(i + 1);
			column = end;
		} else {
			break;
		}
		i++;
	}
	return rest.slice(i);
}

/** The text of lines `first`..`last` (1-based, inclusive), without their container prefix. */
function linesText(state: EditorState, first: number, last: number, container: Container) {
	const lines: string[] = [];
	for (let n = first; n <= last; n++)
		lines.push(withoutContainer(state.doc.line(n).text, container));
	return lines.join('\n');
}

function readBlock(state: EditorState, node: SyntaxNode): CodeBlock {
	const firstLine = state.doc.lineAt(node.from);
	const lastLine = state.doc.lineAt(Math.max(node.from, node.to - 1));
	const container = containerOf(state.sliceDoc(firstLine.from, node.from));
	const lines = { from: firstLine.from, to: lastLine.to };
	const block = { from: node.from, to: node.to, lines };

	if (node.name === 'CodeBlock') {
		const code = linesText(state, firstLine.number, lastLine.number, container);
		return { ...block, open: null, close: null, language: '', code };
	}

	const [openMark, closeMark] = node.getChildren('CodeMark');
	const info = node.getChild('CodeInfo');
	const open = { from: openMark.from, to: info?.to ?? openMark.to };
	const close = closeMark ? { from: closeMark.from, to: closeMark.to } : null;
	const language = info ? state.sliceDoc(info.from, info.to).split(/\s/)[0] : '';
	const codeLast = close ? state.doc.lineAt(close.from).number - 1 : lastLine.number;
	const code = linesText(state, firstLine.number + 1, codeLast, container);
	return { ...block, open, close, language, code };
}

/** The fenced and indented code blocks overlapping `[from, to]`, in document order. */
export function codeBlocksIn(state: EditorState, from: number, to: number): CodeBlock[] {
	const blocks: CodeBlock[] = [];
	syntaxTree(state).iterate({
		from,
		to,
		enter: (node) => {
			if (!CODE_NODES.test(node.name)) return;
			blocks.push(readBlock(state, node.node));
			return false;
		}
	});
	return blocks;
}
