import { afterEach, describe, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { convertToExcalidrawElements, exportToSvg, loadFromBlob } from '@excalidraw/excalidraw';
import { mountDrawingEditor } from './index.js';

// Fonts come from the package (served by Vite), not Excalidraw's CDN.
Object.assign(window, { EXCALIDRAW_ASSET_PATH: '/node_modules/@excalidraw/excalidraw/dist/prod/' });

const containers: HTMLElement[] = [];
afterEach(() => containers.splice(0).forEach((container) => container.remove()));

function newContainer() {
	const container = document.createElement('div');
	container.style.cssText = 'position: relative; width: 800px; height: 600px';
	document.body.append(container);
	containers.push(container);
	return container;
}

type Skeleton = Parameters<typeof convertToExcalidrawElements>[0];

/** The canvas colour saved in an exported drawing (in its embedded scene). */
async function savedBackground(svg: string) {
	const scene = await loadFromBlob(new Blob([svg], { type: 'image/svg+xml' }), null, null);
	return scene.appState.viewBackgroundColor;
}

/** A drawing of one rectangle (or `skeleton`), saved the way the editor saves drawings. */
async function rectangleSvg(
	skeleton: Skeleton = [{ type: 'rectangle', x: 0, y: 0, width: 120, height: 60 }]
) {
	const elements = convertToExcalidrawElements(skeleton);
	const svg = await exportToSvg({
		elements,
		appState: { exportEmbedScene: true, exportBackground: true, viewBackgroundColor: '#ffffff' },
		files: null
	});
	return svg.outerHTML;
}

describe('mountDrawingEditor (Excalidraw)', () => {
	test('opens a new drawing empty and unchanged', async () => {
		const handle = await mountDrawingEditor(newContainer(), { theme: 'light' });

		expect([handle.isEmpty(), handle.isDirty()]).toEqual([true, false]);
		handle.destroy();
	});

	test('gives a new drawing the background it is opened with, unchanged', async () => {
		const handle = await mountDrawingEditor(newContainer(), {
			theme: 'light',
			background: '#f5efe0'
		});

		expect(handle.isDirty()).toBe(false);
		expect(await savedBackground(await handle.exportSvg())).toBe('#f5efe0');
		handle.destroy();
	});

	test('keeps the background a saved drawing has, whatever background is given', async () => {
		const handle = await mountDrawingEditor(newContainer(), {
			svg: await rectangleSvg(),
			theme: 'light',
			background: '#f5efe0'
		});

		expect(await savedBackground(await handle.exportSvg())).toBe('#ffffff');
		handle.destroy();
	});

	test('opens a saved drawing with its elements, unchanged', async () => {
		const handle = await mountDrawingEditor(newContainer(), {
			svg: await rectangleSvg(),
			theme: 'light'
		});

		expect([handle.isEmpty(), handle.isDirty()]).toEqual([false, false]);
		handle.destroy();
	});

	test('opens a large drawing with text unchanged, even after its fonts load', async () => {
		const skeleton: Skeleton = Array.from({ length: 300 }, (_, i) => ({
			type: 'rectangle' as const,
			x: (i % 20) * 150,
			y: Math.floor(i / 20) * 100,
			width: 120,
			height: 60,
			label: { text: `Box ${i}` }
		}));
		const handle = await mountDrawingEditor(newContainer(), {
			svg: await rectangleSvg(skeleton),
			theme: 'light'
		});

		await document.fonts.ready;
		await new Promise((resolve) => setTimeout(resolve, 1000));

		expect(handle.isDirty()).toBe(false);
		handle.destroy();
	});

	test('exports SVG that opens again with the same drawing', async () => {
		const first = await mountDrawingEditor(newContainer(), {
			svg: await rectangleSvg(),
			theme: 'light'
		});
		const exported = await first.exportSvg();
		first.destroy();

		const second = await mountDrawingEditor(newContainer(), { svg: exported, theme: 'dark' });

		expect(exported).toMatch(/^<svg[\s\S]*payload-type:application\/vnd\.excalidraw\+json/);
		expect([second.isEmpty(), second.isDirty()]).toEqual([false, false]);
		second.destroy();
	});

	test('notices when the drawing changes', async () => {
		const container = newContainer();
		const handle = await mountDrawingEditor(container, {
			svg: await rectangleSvg(),
			theme: 'light'
		});

		await userEvent.click(container.querySelector('canvas.interactive')!);
		await userEvent.keyboard('{ControlOrMeta>}a{/ControlOrMeta}{Delete}');

		await expect.poll(() => [handle.isEmpty(), handle.isDirty()]).toEqual([true, true]);
		handle.destroy();
	});
});
