/**
 * `@the-sumeet/sveltedown/drawings`: an Excalidraw drawing editor for `loadDrawingEditor`.
 * It needs `react`, `react-dom` and `@excalidraw/excalidraw`; load it lazily, e.g.
 * `loadDrawingEditor={() => import('@the-sumeet/sveltedown/drawings')}`, so they are only
 * downloaded when a drawing is opened.
 */
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { Excalidraw, exportToSvg, getSceneVersion, loadFromBlob } from '@excalidraw/excalidraw';
import type { ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types';
import '@excalidraw/excalidraw/index.css';
import type { DrawingEditorHandle, DrawingEditorOptions } from '../cm/drawings/editor.js';

/** The scene in the drawing's SVG (Excalidraw embeds it when exporting with `exportEmbedScene`). */
const sceneOf = (svg: string) =>
	loadFromBlob(new Blob([svg], { type: 'image/svg+xml' }), null, null);

/** What changing the drawing changes: its elements (deleted ones too), images and background. */
function fingerprint(api: ExcalidrawImperativeAPI): string {
	const version = getSceneVersion(api.getSceneElementsIncludingDeleted());
	const files = Object.keys(api.getFiles()).sort().join();
	return `${version}|${files}|${api.getAppState().viewBackgroundColor}`;
}

/** How long to wait for Excalidraw to show the opened drawing: about a second. */
const MAX_LOAD_FRAMES = 60;
const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

/**
 * Excalidraw loads `initialData` after handing out its API. Waits (a frame at least) until it
 * has, so `isDirty` compares against the drawing as opened rather than an empty board.
 */
async function sceneLoaded(api: ExcalidrawImperativeAPI, elementCount: number) {
	await nextFrame();
	for (let frame = 1; frame < MAX_LOAD_FRAMES; frame++) {
		if (api.getSceneElementsIncludingDeleted().length >= elementCount) return;
		await nextFrame();
	}
}

/**
 * Gives a new drawing its background. Excalidraw applies the change a frame or so later, so
 * this waits for it: the drawing then counts as unchanged with it.
 */
async function setBackground(api: ExcalidrawImperativeAPI, color: string) {
	api.updateScene({ appState: { viewBackgroundColor: color } });
	for (let frame = 0; frame < MAX_LOAD_FRAMES; frame++) {
		if (api.getAppState().viewBackgroundColor === color) return;
		await nextFrame();
	}
}

/** Mounts Excalidraw in `container` (which needs a size), opened on the drawing in `svg`. */
export async function mountDrawingEditor(
	container: HTMLElement,
	{ svg, theme, background }: DrawingEditorOptions
): Promise<DrawingEditorHandle> {
	const scene = svg ? await sceneOf(svg) : null;
	const root = createRoot(container);
	const api = await new Promise<ExcalidrawImperativeAPI>((resolve) => {
		root.render(
			createElement(Excalidraw, {
				initialData: scene && { ...scene, scrollToContent: true },
				theme,
				// Tool shortcuts (r, o, t…) work right away, without clicking the canvas first.
				autoFocus: true,
				excalidrawAPI: resolve
			})
		);
	});
	await sceneLoaded(api, scene?.elements.length ?? 0);
	if (!scene && background) await setBackground(api, background);
	const opened = fingerprint(api);

	return {
		isEmpty: () => api.getSceneElements().length === 0,
		isDirty: () => fingerprint(api) !== opened,
		async exportSvg() {
			const svgElement = await exportToSvg({
				elements: api.getSceneElements(),
				appState: { ...api.getAppState(), exportEmbedScene: true, exportBackground: true },
				files: api.getFiles()
			});
			return svgElement.outerHTML;
		},
		destroy: () => root.unmount()
	};
}
