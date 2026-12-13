import { syntaxTree } from '@codemirror/language';
import type { EditorState, Range } from '@codemirror/state';
import type { SyntaxNode } from '@lezer/common';
import { Decoration, EditorView, type DecorationSet } from '@codemirror/view';
import { EntityWidget, HorizontalRuleWidget, RULE_CLASS } from './inlineWidgets.js';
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
	Strikethrough: 'StrikethroughMark',
	Highlight: 'HighlightMark',
	InlineCode: 'CodeMark'
};

const rule = Decoration.replace({ widget: new HorizontalRuleWidget() });

/** Each heading line's class, so apps can space and style heading lines by level. */
const headingLines = [1, 2, 3, 4, 5, 6].map((level) =>
	Decoration.line({ class: `cm-sd-heading cm-sd-h${level}` })
);

/** Inline code is tinted between its backticks, whether they show or not. */
export const INLINE_CODE_CLASS = 'cm-sd-inline-code';
const inlineCode = Decoration.mark({ class: INLINE_CODE_CLASS });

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
	[`.${INLINE_CODE_CLASS}`]: {
		padding: '0.1em 0.3em',
		borderRadius: '4px',
		backgroundColor: 'var(--sd-inline-code-bg, rgba(175, 184, 193, 0.2))',
		fontSize: '0.9em'
	},
	// Revealed syntax is muted, including what it contains (such as a link's URL).
	[`.${REVEALED_CLASS}, .${REVEALED_CLASS} *`]: { color: 'var(--sd-mark-color, #9ca3af)' },
	...fadeInOnMount(`.${REVEALED_CLASS}`),
	// Inline-block across the line, so the rule keeps the line's height and the caret beside it.
	[`.${RULE_CLASS}`]: {
		display: 'inline-block',
		width: '100%',
		height: '0',
		borderTop: '1px solid var(--sd-rule-color, #d0d7de)',
		verticalAlign: 'middle'
	}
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
				if (name === 'HorizontalRule') {
					if (!isRevealed(node.from, node.to)) decorations.push(rule.range(node.from, node.to));
					return false;
				}
				if (name === 'Entity') {
					if (!isRevealed(node.from, node.to)) {
						const widget = new EntityWidget(state.sliceDoc(node.from, node.to));
						decorations.push(Decoration.replace({ widget }).range(node.from, node.to));
					}
					return false;
				}
				let marks: Span[] = [];
				let isShown = false;
				if (name === 'Escape') {
					// The backslash; the escaped character stays as text.
					marks = [{ from: node.from, to: node.from + 1 }];
					isShown = isRevealed(node.from, node.to);
				} else if (HEADING.test(name)) {
					const line = state.doc.lineAt(node.from);
					decorations.push(headingLines[Number(name.slice(-1)) - 1].range(line.from));
					marks = headingMarks(state, node);
					isShown = isRevealed(line.from, line.to);
				} else if (name in INLINE_MARKS) {
					marks = node.getChildren(INLINE_MARKS[name]);
					isShown = isRevealed(node.from, node.to);
				}
				if (name === 'InlineCode' && marks.length === 2 && marks[0].to < marks[1].from) {
					decorations.push(inlineCode.range(marks[0].to, marks[1].from));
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
