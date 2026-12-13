/**
 * The contract between the editor and a drawing editor module, such as
 * `@the-sumeet/sveltedown/drawings` (Excalidraw). Only these types are imported here, so the
 * editor never depends on React or Excalidraw itself.
 */

export interface DrawingEditorOptions {
	/** The drawing's SVG, with its scene embedded. Absent for a new drawing. */
	svg?: string;
	theme: 'light' | 'dark';
	/**
	 * The canvas colour for a new drawing (any CSS colour Excalidraw's picker understands, e.g.
	 * `#f5efe0`). It is saved with the drawing. A saved drawing keeps its own.
	 */
	background?: string;
}

/** A drawing editor mounted in a container. */
export interface DrawingEditorHandle {
	/** Whether the drawing has no elements. */
	isEmpty(): boolean;
	/** Whether the drawing changed since it was opened. */
	isDirty(): boolean;
	/** The drawing as SVG, with its scene embedded so it can be opened again. */
	exportSvg(): Promise<string>;
	destroy(): void;
}

export interface DrawingEditorModule {
	mountDrawingEditor(
		container: HTMLElement,
		options: DrawingEditorOptions
	): DrawingEditorHandle | Promise<DrawingEditorHandle>;
}

/** Loads the drawing editor, e.g. `() => import('@the-sumeet/sveltedown/drawings')`. */
export type DrawingEditorLoader = () => Promise<DrawingEditorModule>;

/** Writes a drawing's SVG to where its src points (resolved by your `resolveImageUrl`). */
export type DrawingSaver = (src: string, svg: string) => Promise<void>;
