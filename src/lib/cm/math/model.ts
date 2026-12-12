import { syntaxTree } from '@codemirror/language';
import type { EditorState } from '@codemirror/state';

export interface MathBlock {
	from: number;
	to: number;
	tex: string;
}

const MATH_INFO = /^math(\s|$)/i;

/**
 * Closed, top-level display math: `$$…$$` blocks and ```math fences (GitHub's form). Unclosed
 * ones stay source while being typed, rather than swallowing the rest of the note.
 */
export function mathBlocks(state: EditorState): MathBlock[] {
	const blocks: MathBlock[] = [];
	for (let node = syntaxTree(state).topNode.firstChild; node; node = node.nextSibling) {
		if (node.name === 'BlockMath') {
			const [open, close] = node.getChildren('BlockMathMark');
			if (!close) continue;
			blocks.push({
				from: node.from,
				to: node.to,
				tex: state.sliceDoc(open.to, close.from).trim()
			});
		} else if (node.name === 'FencedCode') {
			const info = node.getChild('CodeInfo');
			if (!info || !MATH_INFO.test(state.sliceDoc(info.from, info.to))) continue;
			if (node.getChildren('CodeMark').length < 2) continue;
			const text = node.getChild('CodeText');
			blocks.push({
				from: node.from,
				to: node.to,
				tex: text ? state.sliceDoc(text.from, text.to).trim() : ''
			});
		}
	}
	return blocks;
}
