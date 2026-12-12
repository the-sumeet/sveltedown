import type { EditorState, Range } from '@codemirror/state';
import { Decoration, type DecorationSet } from '@codemirror/view';
import { hidden, revealed } from '../livePreview.js';
import { listLines } from '../lists/model.js';
import { mathRenderer } from '../math/decorations.js';
import { mathBlocks } from '../math/model.js';
import { mermaidRenderer } from '../mermaid/decorations.js';
import { mermaidBlocks } from '../mermaid/model.js';
import { previewPlugin } from '../previewPlugin.js';
import { touches } from '../selection.js';
import { codeBlocksIn, type CodeBlock, type Span } from './model.js';
import { HeaderWidget } from './widgets.js';

export const LINE_CLASS = 'cm-sd-code-line';
export const FIRST_CLASS = 'cm-sd-code-first';
export const LAST_CLASS = 'cm-sd-code-last';

const lineClasses = (isFirst: boolean, isLast: boolean) =>
	[LINE_CLASS, isFirst && FIRST_CLASS, isLast && LAST_CLASS].filter(Boolean).join(' ');

/** Box classes for the block's lines within `range`, so huge blocks cost only what shows. */
function boxLines(state: EditorState, block: CodeBlock, range: Span): Range<Decoration>[] {
	const first = state.doc.lineAt(block.lines.from).number;
	const last = state.doc.lineAt(block.lines.to).number;
	const from = Math.max(first, state.doc.lineAt(range.from).number);
	const to = Math.min(last, state.doc.lineAt(range.to).number);
	const lines: Range<Decoration>[] = [];
	for (let n = from; n <= to; n++) {
		const attributes = { class: lineClasses(n === first, n === last) };
		lines.push(Decoration.line({ attributes }).range(state.doc.line(n).from));
	}
	return lines;
}

/** The fences: hidden behind a header outside the block, revealed (muted) inside it. */
function fences(block: CodeBlock, isShown: boolean, state: EditorState): Range<Decoration>[] {
	const fenceSpans = [block.open, block.close].filter((span): span is Span => !!span);
	if (isShown) return fenceSpans.map(({ from, to }) => revealed.range(from, to));

	const decorations = fenceSpans.flatMap(({ from, to }) => hidden(from, to));
	if (block.open) {
		const widget = new HeaderWidget(block.language, block.code);
		const lineStart = state.doc.lineAt(block.open.from).from;
		decorations.push(Decoration.widget({ widget, side: -1 }).range(lineStart));
	}
	return decorations;
}

/** A fence opened on a list item's own line (`- ```py`): the line belongs to the list. */
const opensOnItemLine = (state: EditorState, block: CodeBlock) =>
	!!block.open && !!listLines(state, block.lines.from, block.lines.from)[0]?.item;

/** Where diagrams and ```math fences render (see the mermaid and math extensions), when they do. */
function diagramStarts(state: EditorState): Set<number> {
	const starts = new Set<number>();
	if (state.facet(mermaidRenderer))
		mermaidBlocks(state).forEach((diagram) => starts.add(diagram.from));
	if (state.facet(mathRenderer)) mathBlocks(state).forEach((block) => starts.add(block.from));
	return starts;
}

/**
 * Code blocks within `ranges` are drawn as a box. A fenced block's fences hide behind a header
 * (language and copy button) unless the focused selection is in it. The fence lines stay, so
 * revealing them moves nothing.
 */
export function buildCodeDecorations(
	state: EditorState,
	ranges: readonly Span[],
	isFocused: boolean
): DecorationSet {
	const decorations: Range<Decoration>[] = [];
	const seen = new Set<number>();
	const diagrams = diagramStarts(state);
	for (const range of ranges) {
		for (const block of codeBlocksIn(state, range.from, range.to)) {
			const isShown = isFocused && touches(state, block.from, block.to);
			// A rendered diagram replaces its fence; anything here would sit outside it.
			if ((diagrams.has(block.from) && !isShown) || opensOnItemLine(state, block)) continue;
			decorations.push(...boxLines(state, block, range));
			if (seen.has(block.from)) continue;
			seen.add(block.from);
			decorations.push(...fences(block, isShown, state));
		}
	}
	return Decoration.set(decorations, true);
}

export const codePreview = previewPlugin((view) =>
	buildCodeDecorations(view.state, view.visibleRanges, view.hasFocus)
);
