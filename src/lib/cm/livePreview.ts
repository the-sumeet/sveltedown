import { syntaxTree } from '@codemirror/language';
import type { EditorState, Range } from '@codemirror/state';
import type { SyntaxNode } from '@lezer/common';
import { Decoration, EditorView, type DecorationSet } from '@codemirror/view';
import { fadeInOnMount } from './motion.js';
import { previewPlugin } from './previewPlugin.js';
import { touches } from './selection.js';

interface Span {
	from: number;
	to: number;
}

const HEADING = /^ATXHeading[1-6]$/;

/** Inline node name -> the name of its mark children. */
const INLINE_MARKS: Record<string, string> = {
	StrongEmphasis: 'EmphasisMark',
	Emphasis: 'EmphasisMark',
	Strikethrough: 'StrikethroughMark'
};

/**
 * A hidden mark is replaced (so the cursor and vertical motion treat it as one atomic
 * position) and also wrapped in a mark span. CodeMirror renders the replacement's
 * widget-buffer images inside that span, and hiding the span keeps the images out of
 * layout: browsers treat images as line-break opportunities, so a comma could otherwise
 * wrap away from the bold word before it.
 */
const HIDDEN_CLASS = 'cm-sd-hidden';
const replaced = Decoration.replace({});
const wrapped = Decoration.mark({ class: HIDDEN_CLASS, inclusive: true });

/**
 * Whether `[from, to)` is on one line. Plugin decorations may not replace line breaks, so
 * syntax that spans lines (a multi-line link title, say) stays visible.
 */
export const isOnOneLine = (state: EditorState, from: number, to: number) =>
	state.doc.lineAt(from).to >= to;

/** The decorations that hide `[from, to)`. Shared with other previews, e.g. links. */
export const hidden = (from: number, to: number): Range<Decoration>[] => [
	wrapped.range(from, to),
	replaced.range(from, to)
];

/** Revealed marks fade in rather than pop. Shared with other previews, e.g. image sources. */
const REVEALED_CLASS = 'cm-sd-revealed';
export const revealed = Decoration.mark({ class: REVEALED_CLASS });

const livePreviewTheme = EditorView.theme({
	[`.${HIDDEN_CLASS}`]: { display: 'none' },
	// Revealed syntax is muted, including what it contains (such as a link's URL).
	[`.${REVEALED_CLASS}, .${REVEALED_CLASS} *`]: { color: 'var(--sd-mark-color, #9ca3af)' },
	...fadeInOnMount(`.${REVEALED_CLASS}`)
});

const isSpace = (ch: string) => ch === ' ' || ch === '\t';

/**
 * The opening `# ` (with its spaces) and any closing ` ##` of an ATX heading.
 * Empty headings keep their marks so the line doesn't render blank.
 */
function headingMarks(state: EditorState, heading: SyntaxNode): Span[] {
	const [open, close] = heading.getChildren('HeaderMark');
	const line = state.doc.lineAt(heading.from);

	let contentFrom = open.to;
	while (contentFrom < line.to && isSpace(state.sliceDoc(contentFrom, contentFrom + 1))) {
		contentFrom++;
	}
	let contentTo = close ? close.from : heading.to;
	while (contentTo > contentFrom && isSpace(state.sliceDoc(contentTo - 1, contentTo))) {
		contentTo--;
	}
	if (contentFrom >= contentTo) return [];

	const marks = [{ from: open.from, to: contentFrom }];
	if (close) marks.push({ from: contentTo, to: close.to });
	return marks;
}

/**
 * Syntax-mark decorations within `ranges`: marks of the elements the selection touches are
 * revealed, all others hidden. Unfocused, everything is hidden.
 */
export function buildDecorations(
	state: EditorState,
	ranges: readonly Span[],
	isFocused: boolean
): DecorationSet {
	const decorations: Range<Decoration>[] = [];
	const isRevealed = (from: number, to: number) => isFocused && touches(state, from, to);
	const hide = ({ from, to }: Span) => decorations.push(...hidden(from, to));
	const reveal = ({ from, to }: Span) => decorations.push(revealed.range(from, to));

	for (const { from, to } of ranges) {
		syntaxTree(state).iterate({
			from,
			to,
			enter: ({ name, node }) => {
				// Top-level tables render their cells themselves and show raw Markdown when touched,
				// so their marks are left alone. Nested tables stay as text and are treated like it.
				if (name === 'Table' && node.parent?.name === 'Document') return false;
				let marks: Span[] = [];
				let isShown = false;
				if (HEADING.test(name)) {
					const line = state.doc.lineAt(node.from);
					marks = headingMarks(state, node);
					isShown = isRevealed(line.from, line.to);
				} else if (name in INLINE_MARKS) {
					marks = node.getChildren(INLINE_MARKS[name]);
					isShown = isRevealed(node.from, node.to);
				}
				marks.forEach(isShown ? reveal : hide);
			}
		});
	}
	return Decoration.set(decorations, true);
}

const livePreviewPlugin = previewPlugin((view) =>
	buildDecorations(view.state, view.visibleRanges, view.hasFocus)
);

/** Hides Markdown syntax marks unless the cursor is on the element they belong to. */
export const livePreview = [livePreviewPlugin, livePreviewTheme];
