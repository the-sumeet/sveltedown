import { syntaxTree } from '@codemirror/language';
import type { EditorState, Range } from '@codemirror/state';
import { Decoration, type DecorationSet } from '@codemirror/view';
import { isDrawingSrc } from '../drawings/model.js';
import { drawingEditing, drawingOverrides } from '../drawings/state.js';
import { isOnOneLine, revealed } from '../livePreview.js';
import { previewPlugin } from '../previewPlugin.js';
import { touches } from '../selection.js';
import type { ImageSources } from './sources.js';
import { readImage } from './syntax.js';
import { ImageWidget, type DrawingInfo } from './widget.js';

interface Span {
	from: number;
	to: number;
}

const hiddenSource = Decoration.replace({});

/**
 * Each image renders right after its source. The source is hidden unless the focused
 * selection touches it; the image stays either way, so revealing it never moves or reloads it.
 */
export function buildImageDecorations(
	state: EditorState,
	ranges: readonly Span[],
	isFocused: boolean,
	sources: ImageSources
): DecorationSet {
	const decorations: Range<Decoration>[] = [];
	const open = state.readOnly ? null : state.facet(drawingEditing);
	const overrides = state.field(drawingOverrides, false);
	const drawingInfo = (src: string): DrawingInfo | null =>
		isDrawingSrc(src) ? { open, override: overrides?.get(src) ?? null } : null;
	for (const { from, to } of ranges) {
		syntaxTree(state).iterate({
			from,
			to,
			enter: ({ name, node }) => {
				// Top-level tables render their own cells.
				if (name === 'Table' && node.parent?.name === 'Document') return false;
				if (name !== 'Image') return;
				const image = readImage(state, node);
				if (!image) return;

				const isRevealed = isFocused && touches(state, image.from, image.to);
				if (isRevealed) decorations.push(revealed.range(image.from, image.to));
				else if (isOnOneLine(state, image.from, image.to)) {
					decorations.push(hiddenSource.range(image.from, image.to));
				}
				// While its source is being edited, an image shows only if its src is already
				// resolved, so the partial URLs typed along the way are never requested.
				const drawing = drawingInfo(image.src);
				if (isRevealed && !drawing?.override && sources.settled(image.src) === undefined) return;
				const widget = new ImageWidget(image, sources, drawing);
				decorations.push(Decoration.widget({ widget, side: 1 }).range(image.to));
			}
		});
	}
	return Decoration.set(decorations, true);
}

export const imagePreview = (sources: ImageSources) =>
	previewPlugin((view) =>
		buildImageDecorations(view.state, view.visibleRanges, view.hasFocus, sources)
	);
