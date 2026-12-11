import type { EditorState, Range } from '@codemirror/state';
import { Decoration, type DecorationSet } from '@codemirror/view';
import { hidden, revealed } from '../livePreview.js';
import { previewPlugin } from '../previewPlugin.js';
import { touches } from '../selection.js';
import { isBodyHidden } from './fold.js';
import { calloutsIn, quoteLines, type Callout, type Span } from './model.js';
import { CalloutIconWidget, FoldWidget } from './widgets.js';

export const LINE_CLASS = 'cm-sd-quote-line';
export const REVEALED_LINE_CLASS = 'cm-sd-quote-revealed';
export const MARK_CLASS = 'cm-sd-quote-mark';
export const CALLOUT_CLASS = 'cm-sd-callout';
export const TITLE_LINE_CLASS = 'cm-sd-callout-title';
export const LAST_LINE_CLASS = 'cm-sd-callout-last';
export const MARKER_CLASS = 'cm-sd-callout-marker';
export const TITLE_TEXT_CLASS = 'cm-sd-callout-title-text';

const quoteMark = Decoration.mark({ class: MARK_CLASS });
const calloutMarker = Decoration.mark({ class: MARKER_CLASS });
const titleText = Decoration.mark({ class: TITLE_TEXT_CLASS });

interface CalloutLine {
	callout: Callout;
	isTitle: boolean;
	isLast: boolean;
}

/** The callout each line belongs to; a callout nested in another wins its own lines. */
function calloutLines(state: EditorState, callouts: readonly Callout[]): Map<number, CalloutLine> {
	const lines = new Map<number, CalloutLine>();
	for (const callout of callouts) {
		const first = state.doc.lineAt(callout.titleLine.from).number;
		// Folded, the box ends at its title.
		const end =
			callout.body && !isBodyHidden(state, callout) ? callout.body.to : callout.titleLine.to;
		const last = state.doc.lineAt(end).number;
		for (let n = first; n <= last; n++) {
			lines.set(state.doc.line(n).from, { callout, isTitle: n === first, isLast: n === last });
		}
	}
	return lines;
}

/** A callout's title line: an icon for `[!type]` (the raw marker while revealed), the title, a fold toggle. */
function titleDecorations(
	state: EditorState,
	callout: Callout,
	isRevealed: boolean
): Range<Decoration>[] {
	const { marker, titleLine, title } = callout;
	const spaces = /^[ \t]*/.exec(state.sliceDoc(marker.to, titleLine.to))?.[0].length ?? 0;
	const titleStart = marker.to + spaces;
	const decorations: Range<Decoration>[] = [];

	if (isRevealed) {
		decorations.push(
			calloutMarker.range(marker.from, marker.to),
			revealed.range(marker.from, marker.to)
		);
	} else {
		const widget = new CalloutIconWidget(callout.kind, title ? null : callout.label);
		decorations.push(
			Decoration.replace({ widget }).range(marker.from, title ? titleStart : titleLine.to)
		);
	}
	if (title) decorations.push(titleText.range(titleStart, titleStart + title.length));
	// Only with a body to fold; the chevron shows what's on screen.
	if (callout.fold && callout.body) {
		const widget = new FoldWidget(callout.start, isBodyHidden(state, callout));
		decorations.push(Decoration.widget({ widget, side: 1 }).range(titleLine.to));
	}
	return decorations;
}

/**
 * Quote lines are indented by depth, with a bar per level drawn by the line. `>` marks are
 * hidden, and revealed (in fixed slots over their bars, so nothing moves) while the cursor is
 * on the line. Callouts tint their lines and show an icon and title for `[!type]`.
 */
export function buildQuoteDecorations(
	state: EditorState,
	ranges: readonly Span[],
	isFocused: boolean
): DecorationSet {
	const decorations: Range<Decoration>[] = [];
	for (const { from, to } of ranges) {
		const callouts = calloutLines(state, calloutsIn(state, from, to));
		for (const line of quoteLines(state, from, to)) {
			const docLine = state.doc.lineAt(line.from);
			const isRevealed = isFocused && touches(state, docLine.from, docLine.to);
			const callout = callouts.get(line.from);

			const classes = [LINE_CLASS];
			if (isRevealed) classes.push(REVEALED_LINE_CLASS);
			if (callout) {
				classes.push(CALLOUT_CLASS, `${CALLOUT_CLASS}-${callout.callout.kind}`);
				if (callout.isTitle) classes.push(TITLE_LINE_CLASS);
				if (callout.isLast) classes.push(LAST_LINE_CLASS);
			}
			decorations.push(
				Decoration.line({
					class: classes.join(' '),
					attributes: {
						style: `--sd-quote-depth: ${line.depth}; --sd-quote-marks: ${line.slots.length}`
					}
				}).range(line.from)
			);

			if (isRevealed) {
				for (const slot of line.slots) {
					decorations.push(quoteMark.range(slot.from, slot.to), revealed.range(slot.from, slot.to));
				}
			} else if (line.prefix.from < line.prefix.to) {
				decorations.push(...hidden(line.prefix.from, line.prefix.to));
			}
			if (callout?.isTitle)
				decorations.push(...titleDecorations(state, callout.callout, isRevealed));
		}
	}
	return Decoration.set(decorations, true);
}

export const quotePreview = previewPlugin((view) =>
	buildQuoteDecorations(view.state, view.visibleRanges, view.hasFocus)
);
