import { syntaxTree } from '@codemirror/language';
import type { EditorState, Range } from '@codemirror/state';
import {
	Decoration,
	EditorView,
	ViewPlugin,
	type DecorationSet,
	type ViewUpdate
} from '@codemirror/view';

interface Span {
	from: number;
	to: number;
}

/** The part of a syntax node this module needs. */
interface MarkedNode extends Span {
	getChildren(type: string): Span[];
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

/** Revealed marks fade in rather than pop. */
const REVEALED_CLASS = 'cm-sd-revealed';
const revealed = Decoration.mark({ class: REVEALED_CLASS });

const REVEAL_DURATION = '120ms';

const livePreviewTheme = EditorView.theme({
	[`.${HIDDEN_CLASS}`]: { display: 'none' },
	[`.${REVEALED_CLASS}`]: { animation: `cm-sd-reveal ${REVEAL_DURATION} ease-out` },
	'@keyframes cm-sd-reveal': { from: { opacity: '0' } },
	'@media (prefers-reduced-motion: reduce)': { [`.${REVEALED_CLASS}`]: { animation: 'none' } }
});

const isSpace = (ch: string) => ch === ' ' || ch === '\t';

/** True when any selection range overlaps or touches [from, to]. */
export function touches(state: EditorState, from: number, to: number): boolean {
	return state.selection.ranges.some((range) => range.from <= to && range.to >= from);
}

/**
 * The opening `# ` (with its spaces) and any closing ` ##` of an ATX heading.
 * Empty headings keep their marks so the line doesn't render blank.
 */
function headingMarks(state: EditorState, heading: MarkedNode): Span[] {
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
	const hide = ({ from, to }: Span) =>
		decorations.push(wrapped.range(from, to), replaced.range(from, to));
	const reveal = ({ from, to }: Span) => decorations.push(revealed.range(from, to));

	for (const { from, to } of ranges) {
		syntaxTree(state).iterate({
			from,
			to,
			enter: ({ name, node }) => {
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

const buildForView = (view: EditorView) =>
	buildDecorations(view.state, view.visibleRanges, view.hasFocus);

const livePreviewPlugin = ViewPlugin.fromClass(
	class {
		decorations: DecorationSet;

		constructor(view: EditorView) {
			this.decorations = buildForView(view);
		}

		update(update: ViewUpdate) {
			if (
				update.docChanged ||
				update.viewportChanged ||
				update.selectionSet ||
				update.focusChanged ||
				syntaxTree(update.startState) !== syntaxTree(update.state)
			) {
				this.decorations = buildForView(update.view);
			}
		}
	},
	{ decorations: (plugin) => plugin.decorations }
);

/** Hides Markdown syntax marks unless the cursor is on the element they belong to. */
export const livePreview = [livePreviewPlugin, livePreviewTheme];
