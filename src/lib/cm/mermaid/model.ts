import { syntaxTree } from '@codemirror/language';
import type { EditorState } from '@codemirror/state';

export interface Span {
	from: number;
	to: number;
}

export interface MermaidBlock extends Span {
	/** The diagram source between the fences. */
	code: Span;
	source: string;
}

const MERMAID_INFO = /^mermaid(\s|$)/i;

/**
 * Closed, top-level fenced code blocks whose language is `mermaid` (GitHub's convention).
 * Fences in quotes and lists keep their prefixes in the source, so they stay code. So does an
 * unclosed fence, which would otherwise swallow the rest of the note while it's being typed.
 */
export function mermaidBlocks(state: EditorState): MermaidBlock[] {
	const blocks: MermaidBlock[] = [];
	for (let node = syntaxTree(state).topNode.firstChild; node; node = node.nextSibling) {
		if (node.name !== 'FencedCode') continue;
		const info = node.getChild('CodeInfo');
		if (!info || !MERMAID_INFO.test(state.sliceDoc(info.from, info.to))) continue;
		if (node.getChildren('CodeMark').length < 2) continue;

		const text = node.getChild('CodeText');
		const afterOpening = Math.min(state.doc.lineAt(node.from).to + 1, node.to);
		const code = text ? { from: text.from, to: text.to } : { from: afterOpening, to: afterOpening };
		blocks.push({ from: node.from, to: node.to, code, source: state.sliceDoc(code.from, code.to) });
	}
	return blocks;
}
