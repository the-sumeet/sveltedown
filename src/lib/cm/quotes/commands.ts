import { syntaxTree } from '@codemirror/language';
import type { StateCommand } from '@codemirror/state';
import type { SyntaxNode } from '@lezer/common';
import { quoteLineAt } from './model.js';

/** Blocks whose lines are kept as written: Enter there belongs to them. */
const RAW_BLOCKS = /^(FencedCode|CodeBlock|HTMLBlock)$/;

/**
 * Enter on an empty quoted line (`> ` and nothing else) steps out one quote level, ending
 * the quote at the top level, as Obsidian and Typora do. A line right after quoted text would
 * join it (a lazy continuation), so the empty line becomes a separator: blank, or a bare `>`
 * one level out. Other Enters, including on list items inside quotes, are left to
 * lang-markdown, which continues the quote.
 */
export const exitQuote: StateCommand = ({ state, dispatch }) => {
	const { main } = state.selection;
	// One cursor only: with several, lang-markdown's Enter handles them all.
	if (state.readOnly || !main.empty || state.selection.ranges.length > 1) return false;
	const line = state.doc.lineAt(main.head);
	const quoteLine = quoteLineAt(state, line);
	const last = quoteLine?.slots.at(-1);
	if (!quoteLine || !last || quoteLine.prefix.to !== line.to || main.head !== line.to) return false;

	// Only from the quote's last line: a blank `>` line between quoted lines is where a new one goes.
	let quote: SyntaxNode | null = null;
	let node: SyntaxNode | null = syntaxTree(state).resolveInner(line.to, -1);
	for (; node; node = node.parent) {
		if (RAW_BLOCKS.test(node.name)) return false;
		if (!quote && node.name === 'Blockquote') quote = node;
	}
	if (!quote || quote.to > line.to) return false;

	const outer = state.sliceDoc(line.from, last.from);
	// A separator only after quoted text; a quote that is just this line simply goes.
	const isFirstLine = quote.from >= line.from;
	const insert = isFirstLine ? outer : `${outer.trimEnd()}\n${outer}`;
	dispatch(
		state.update({
			changes: { from: line.from, to: line.to, insert },
			selection: { anchor: line.from + insert.length },
			scrollIntoView: true,
			userEvent: 'delete'
		})
	);
	return true;
};
