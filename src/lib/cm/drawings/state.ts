import { Facet, StateEffect, StateField } from '@codemirror/state';

/** Opens a drawing in the drawing editor. */
export type DrawingOpener = (src: string) => void;

/** How this editor opens drawings, or null when the app hasn't set up drawing editing. */
export const drawingEditing = Facet.define<DrawingOpener, DrawingOpener | null>({
	combine: (openers) => openers[0] ?? null
});

/** A drawing was saved and can be shown from `url` (the app's resolver may still be stale). */
export const drawingSaved = StateEffect.define<{ src: string; url: string }>();

/** Saved drawings' URLs by src, shown instead of resolving the src again. */
export const drawingOverrides = StateField.define<ReadonlyMap<string, string>>({
	create: () => new Map(),
	update(overrides, tr) {
		const saved = tr.effects.filter((effect) => effect.is(drawingSaved));
		if (saved.length === 0) return overrides;
		const next = new Map(overrides);
		for (const { value } of saved) next.set(value.src, value.url);
		return next;
	}
});
