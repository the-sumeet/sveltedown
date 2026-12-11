import type { EditorState, Range } from '@codemirror/state';
import { Decoration, type DecorationSet } from '@codemirror/view';
import { hidden, revealed } from '../livePreview.js';
import { previewPlugin } from '../previewPlugin.js';
import { touches } from '../selection.js';
import { listLines, type ListLine, type Span } from './model.js';
import { BulletWidget, CheckboxWidget, MARKER_CLASS, type TaskToggle } from './widgets.js';

export const LINE_CLASS = 'cm-sd-list-line';
export const CONTINUATION_CLASS = 'cm-sd-list-continuation';
export const NUMBER_CLASS = 'cm-sd-list-number';
export const DONE_CLASS = 'cm-sd-task-done';

const markerMark = Decoration.mark({ class: MARKER_CLASS });
const numberMark = Decoration.mark({ class: `${MARKER_CLASS} ${NUMBER_CLASS}` });
const doneMark = Decoration.mark({ class: DONE_CLASS });

/** The checkbox's toggle is wired up by `lists`; decorations built alone don't toggle. */
const noToggle: TaskToggle = () => {};

/**
 * A marker is revealed while the cursor is on it, but not when it is right after it, at the
 * start of the item's text: there the bullet stays, so typing an item never flips it.
 */
const isOnMarker = (state: EditorState, { from, to }: Span) => touches(state, from, to - 1);

function lineDecoration(line: ListLine): Range<Decoration> {
	const className = line.item ? LINE_CLASS : `${LINE_CLASS} ${CONTINUATION_CLASS}`;
	return Decoration.line({
		class: className,
		attributes: { style: `--sd-list-depth: ${line.depth}` }
	}).range(line.from);
}

function itemDecorations(
	state: EditorState,
	line: ListLine,
	isFocused: boolean,
	toggle: TaskToggle
): Range<Decoration>[] {
	const { item, depth } = line;
	if (!item) return [];
	const { mark, ordered, task } = item;
	const decorations: Range<Decoration>[] = [];

	// Ordered markers always show (the number is content); bullet tasks show only a checkbox.
	const prefix = ordered || !task ? mark : { from: mark.from, to: task.marker.to };
	if (ordered) decorations.push(numberMark.range(mark.from, mark.to));
	const replaced = task ? (ordered ? task.marker : prefix) : ordered ? null : mark;

	if (replaced) {
		if (isFocused && isOnMarker(state, replaced)) {
			if (!ordered) decorations.push(markerMark.range(replaced.from, replaced.to));
			decorations.push(revealed.range(replaced.from, replaced.to));
		} else {
			const widget = task
				? new CheckboxWidget(task.checked, !ordered, toggle)
				: new BulletWidget(depth);
			decorations.push(Decoration.replace({ widget }).range(replaced.from, replaced.to));
		}
	}
	if (task?.checked && task.text.from < task.text.to) {
		decorations.push(doneMark.range(task.text.from, task.text.to));
	}
	return decorations;
}

/**
 * List lines hang at their text: indentation is drawn by the line (with guides), bullets
 * become glyphs and tasks checkboxes. Markers reveal while the cursor is on them.
 */
export function buildListDecorations(
	state: EditorState,
	ranges: readonly Span[],
	isFocused: boolean,
	toggle: TaskToggle = noToggle
): DecorationSet {
	const decorations: Range<Decoration>[] = [];
	for (const { from, to } of ranges) {
		for (const line of listLines(state, from, to)) {
			decorations.push(lineDecoration(line));
			if (line.indent.from < line.indent.to) {
				decorations.push(...hidden(line.indent.from, line.indent.to));
			}
			decorations.push(...itemDecorations(state, line, isFocused, toggle));
		}
	}
	return Decoration.set(decorations, true);
}

export const listPreview = (toggle: TaskToggle) =>
	previewPlugin((view) =>
		buildListDecorations(view.state, view.visibleRanges, view.hasFocus, toggle)
	);
