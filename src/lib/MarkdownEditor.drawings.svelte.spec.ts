import { afterEach, describe, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { userEvent } from 'vitest/browser';
import MarkdownEditor from './MarkdownEditor.svelte';
import type {
	DrawingEditorModule,
	DrawingEditorOptions,
	DrawingSaver,
	DrawingSession
} from './index.js';

afterEach(() => vi.restoreAllMocks());

const svgOf = (label: string) =>
	`<svg xmlns="http://www.w3.org/2000/svg" width="120" height="60"><text y="30">${label}</text></svg>`;
const STORED = svgOf('stored');
const DOC = 'Intro\n\n![d](sketch.excalidraw.svg)\n\nEnd';
/** Every src resolves to a data URL, so the test page requests nothing. */
const resolveImageUrl = () => `data:image/svg+xml,${encodeURIComponent(STORED)}`;

/** A stand-in for the Excalidraw module: tests "draw" by setting `dirty` and `empty`. */
function fakeEditor() {
	const mounted: { options: DrawingEditorOptions; dirty: boolean; empty: boolean }[] = [];
	const module: DrawingEditorModule = {
		mountDrawingEditor(container, options) {
			const board = { options, dirty: false, empty: !options.svg };
			mounted.push(board);
			// Like Excalidraw: a focused canvas that keeps its shortcuts (⌘S included) to itself.
			const canvas = document.createElement('textarea');
			canvas.addEventListener('keydown', (event) => event.stopPropagation());
			container.replaceChildren(`board: ${options.svg ? 'loaded' : 'new'}`, canvas);
			canvas.focus();
			return {
				isEmpty: () => board.empty,
				isDirty: () => board.dirty,
				exportSvg: async () => svgOf('edited'),
				destroy: () => container.replaceChildren()
			};
		}
	};
	const draw = () => Object.assign(mounted.at(-1)!, { dirty: true, empty: false });
	return { module, mounted, draw, load: vi.fn(async () => module) };
}

const overlay = () => document.querySelector<HTMLElement>('.sd-drawing-overlay');
const button = (name: string) =>
	[...(overlay()?.querySelectorAll('button') ?? [])].find((b) => b.textContent === name)!;
const editButton = (container: HTMLElement) =>
	container.querySelector<HTMLButtonElement>('.cm-sd-drawing-edit');

async function openFromEditButton(container: HTMLElement) {
	await expect.poll(() => editButton(container)).toBeTruthy();
	await userEvent.hover(container.querySelector('.cm-sd-drawing')!);
	await userEvent.click(editButton(container)!);
	await expect.poll(() => overlay()?.textContent).toContain('board:');
}

describe('drawings', () => {
	test('get an Edit button only when the app can load and save them', async () => {
		const fake = fakeEditor();
		const saveDrawing = vi.fn<DrawingSaver>(async () => {});
		const plain = await render(MarkdownEditor, { value: DOC, resolveImageUrl });
		const noSave = await render(MarkdownEditor, {
			value: DOC,
			resolveImageUrl,
			loadDrawingEditor: fake.load
		});
		const readonly = await render(MarkdownEditor, {
			value: DOC,
			resolveImageUrl,
			loadDrawingEditor: fake.load,
			saveDrawing,
			readonly: true
		});
		const editable = await render(MarkdownEditor, {
			value: `${DOC}\n\n![p](photo.svg)`,
			resolveImageUrl,
			loadDrawingEditor: fake.load,
			saveDrawing
		});

		await expect
			.poll(() => editable.container.querySelectorAll('.cm-sd-drawing-edit'))
			.toHaveLength(1);
		expect(editButton(plain.container)).toBeNull();
		expect(editButton(noSave.container)).toBeNull();
		expect(editButton(readonly.container)).toBeNull();
		expect(fake.load).not.toHaveBeenCalled();
	});

	test('open full screen with the stored drawing, and save it on Done', async () => {
		const fake = fakeEditor();
		const saveDrawing = vi.fn<DrawingSaver>(async () => {});
		const { container } = await render(MarkdownEditor, {
			value: DOC,
			resolveImageUrl,
			loadDrawingEditor: fake.load,
			saveDrawing
		});

		await openFromEditButton(container);
		expect(fake.mounted[0].options.svg).toBe(STORED);
		fake.draw();
		await userEvent.click(button('Done'));

		await expect.poll(() => overlay()).toBeNull();
		expect(saveDrawing).toHaveBeenCalledWith('sketch.excalidraw.svg', svgOf('edited'));
		await expect
			.poll(() => container.querySelector<HTMLImageElement>('.cm-sd-drawing img')?.src)
			.toMatch(/^blob:/);
	});

	test.each([
		['Done without changes', 'Done', false],
		['Discard after changes', 'Discard', true]
	])('do not save on %s', async (_, action, hasChanges) => {
		const fake = fakeEditor();
		const saveDrawing = vi.fn<DrawingSaver>(async () => {});
		const { container } = await render(MarkdownEditor, {
			value: DOC,
			resolveImageUrl,
			loadDrawingEditor: fake.load,
			saveDrawing
		});
		await openFromEditButton(container);
		if (hasChanges) fake.draw();

		await userEvent.click(button(action));

		await expect.poll(() => overlay()).toBeNull();
		expect(saveDrawing).not.toHaveBeenCalled();
	});

	test('stay open with a message when saving fails', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const fake = fakeEditor();
		const saveDrawing = vi.fn(async () => {
			throw new Error('disk full');
		});
		const { container } = await render(MarkdownEditor, {
			value: DOC,
			resolveImageUrl,
			loadDrawingEditor: fake.load,
			saveDrawing
		});
		await openFromEditButton(container);
		fake.draw();

		await userEvent.click(button('Done'));

		await expect
			.poll(() => overlay()?.querySelector('[role="alert"]')?.textContent)
			.toContain('disk full');
		await userEvent.click(button('Discard'));
	});

	test('save with Cmd/Ctrl-S', async () => {
		const fake = fakeEditor();
		const saveDrawing = vi.fn<DrawingSaver>(async () => {});
		const { container } = await render(MarkdownEditor, {
			value: DOC,
			resolveImageUrl,
			loadDrawingEditor: fake.load,
			saveDrawing
		});
		await openFromEditButton(container);
		fake.draw();

		await userEvent.keyboard('{ControlOrMeta>}s{/ControlOrMeta}');

		await expect.poll(() => saveDrawing.mock.calls.length).toBe(1);
	});
});

describe('drawings, at the edges', () => {
	test('keep showing a saved drawing after the document is replaced from outside', async () => {
		const fake = fakeEditor();
		const { container, rerender } = await render(MarkdownEditor, {
			value: DOC,
			resolveImageUrl,
			loadDrawingEditor: fake.load,
			saveDrawing: vi.fn(async () => {})
		});
		await openFromEditButton(container);
		fake.draw();
		await userEvent.click(button('Done'));
		await expect.poll(() => overlay()).toBeNull();

		await rerender({ value: `${DOC}\n\nMore` });

		await expect
			.poll(() => container.querySelector<HTMLImageElement>('.cm-sd-drawing img')?.src)
			.toMatch(/^blob:/);
	});

	test('ignore a new drawing while one is open, so it is saved where it came from', async () => {
		const fake = fakeEditor();
		const saveDrawing = vi.fn<DrawingSaver>(async () => {});
		const { container, component } = await render(MarkdownEditor, {
			value: DOC,
			resolveImageUrl,
			loadDrawingEditor: fake.load,
			saveDrawing
		});
		await openFromEditButton(container);

		await component.insertDrawing();
		fake.draw();
		await userEvent.click(button('Done'));

		await expect.poll(() => overlay()).toBeNull();
		expect(saveDrawing.mock.calls.map(([src]) => src)).toEqual(['sketch.excalidraw.svg']);
	});

	test('keep the Edit button on a drawing that fails to load', async () => {
		const { container } = await render(MarkdownEditor, {
			value: DOC,
			resolveImageUrl: () => 'data:image/png,broken',
			loadDrawingEditor: fakeEditor().load,
			saveDrawing: vi.fn(async () => {})
		});

		await expect.poll(() => container.querySelector('.cm-sd-image-broken')).toBeTruthy();
		expect(editButton(container)).toBeTruthy();
	});

	test('refuse to save once the editor turns read-only', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const fake = fakeEditor();
		const saveDrawing = vi.fn<DrawingSaver>(async () => {});
		const onchange = vi.fn();
		const { component, rerender } = await render(MarkdownEditor, {
			value: 'Intro',
			onchange,
			loadDrawingEditor: fake.load,
			saveDrawing
		});
		await component.insertDrawing();
		await expect.poll(() => overlay()?.textContent).toContain('board: new');
		fake.draw();

		await rerender({ readonly: true });
		await userEvent.click(button('Done'));

		await expect
			.poll(() => overlay()?.querySelector('[role="alert"]')?.textContent)
			.toContain('read-only');
		expect(saveDrawing).not.toHaveBeenCalled();
		expect(onchange).not.toHaveBeenCalled();
		await userEvent.click(button('Discard'));
	});

	test('keep the document out of reach while a drawing is open', async () => {
		const { container } = await render(MarkdownEditor, {
			value: DOC,
			resolveImageUrl,
			loadDrawingEditor: fakeEditor().load,
			saveDrawing: vi.fn(async () => {})
		});
		const editor = container.querySelector<HTMLElement>('.sveltedown')!;

		await openFromEditButton(container);
		const whileOpen = editor.inert;
		await userEvent.click(button('Discard'));

		expect([whileOpen, editor.inert]).toEqual([true, false]);
	});
});

describe('insertDrawing', () => {
	test('gives each new drawing its own default src', async () => {
		const fake = fakeEditor();
		const saveDrawing = vi.fn<DrawingSaver>(async () => {});
		const { component } = await render(MarkdownEditor, {
			value: 'Intro',
			loadDrawingEditor: fake.load,
			saveDrawing
		});

		for (let i = 0; i < 2; i++) {
			await component.insertDrawing();
			await expect.poll(() => overlay()?.textContent).toContain('board: new');
			fake.draw();
			await userEvent.click(button('Done'));
			await expect.poll(() => overlay()).toBeNull();
		}

		const [first, second] = saveDrawing.mock.calls.map(([src]) => src);
		expect(second).not.toBe(first);
	});

	test('saves a new drawing and inserts it at the cursor', async () => {
		const fake = fakeEditor();
		const saveDrawing = vi.fn<DrawingSaver>(async () => {});
		const onchange = vi.fn();
		const { component } = await render(MarkdownEditor, {
			value: 'Intro',
			onchange,
			loadDrawingEditor: fake.load,
			saveDrawing,
			newDrawingSrc: () => 'attachments/new.excalidraw.svg'
		});

		await component.insertDrawing();
		await expect.poll(() => overlay()?.textContent).toContain('board: new');
		fake.draw();
		await userEvent.click(button('Done'));

		await expect.poll(() => overlay()).toBeNull();
		expect(saveDrawing).toHaveBeenCalledWith('attachments/new.excalidraw.svg', svgOf('edited'));
		expect(onchange).toHaveBeenLastCalledWith(
			'Intro\n\n![Drawing](attachments/new.excalidraw.svg)'
		);
	});

	test('inserts nothing when the new drawing is left empty', async () => {
		const fake = fakeEditor();
		const saveDrawing = vi.fn<DrawingSaver>(async () => {});
		const onchange = vi.fn();
		const { component } = await render(MarkdownEditor, {
			value: 'Intro',
			onchange,
			loadDrawingEditor: fake.load,
			saveDrawing
		});

		await component.insertDrawing();
		await expect.poll(() => overlay()?.textContent).toContain('board: new');
		await userEvent.click(button('Done'));

		await expect.poll(() => overlay()).toBeNull();
		expect(saveDrawing).not.toHaveBeenCalled();
		expect(onchange).not.toHaveBeenCalled();
	});
});

describe('hostDrawing (the app shows the drawing editor)', () => {
	/** Records the sessions the app is handed, and mounts each in a container of its own. */
	function host() {
		const sessions: DrawingSession[] = [];
		const closed = vi.fn();
		const hostDrawing = vi.fn((session: DrawingSession) => {
			sessions.push(session);
			const container = document.createElement('div');
			document.body.append(container);
			const unmount = session.mount(container);
			return () => {
				closed();
				unmount?.();
				container.remove();
			};
		});
		return { sessions, closed, hostDrawing, last: () => sessions.at(-1)! };
	}

	test('hands the app a session instead of showing the overlay', async () => {
		const fake = fakeEditor();
		const app = host();
		const { container } = await render(MarkdownEditor, {
			value: DOC,
			resolveImageUrl,
			loadDrawingEditor: fake.load,
			saveDrawing: vi.fn<DrawingSaver>(async () => {}),
			hostDrawing: app.hostDrawing
		});
		await expect.poll(() => editButton(container)).toBeTruthy();
		await userEvent.hover(container.querySelector('.cm-sd-drawing')!);
		await userEvent.click(editButton(container)!);

		await expect.poll(() => app.last()?.status).toBe('ready');
		expect(overlay()).toBeNull();
		expect([app.last().title, app.last().isNew]).toEqual(['sketch.excalidraw.svg', false]);
		expect(fake.mounted.at(-1)!.options.svg).toBe(STORED);
	});

	test('saves through the session on done(), then closes it', async () => {
		const fake = fakeEditor();
		const app = host();
		const saveDrawing = vi.fn<DrawingSaver>(async () => {});
		const { component } = await render(MarkdownEditor, {
			value: 'x',
			loadDrawingEditor: fake.load,
			saveDrawing,
			hostDrawing: app.hostDrawing
		});
		void component.insertDrawing();
		await expect.poll(() => app.last()?.status).toBe('ready');
		fake.draw();

		await app.last().done();

		expect(saveDrawing).toHaveBeenCalledOnce();
		expect(app.closed).toHaveBeenCalledOnce();
	});

	test('discard() closes without saving; a failed save stays open with its error', async () => {
		const fake = fakeEditor();
		const app = host();
		const saveDrawing = vi.fn<DrawingSaver>(async () => {
			throw new Error('disk full');
		});
		const { component } = await render(MarkdownEditor, {
			value: 'x',
			loadDrawingEditor: fake.load,
			saveDrawing,
			hostDrawing: app.hostDrawing
		});
		void component.insertDrawing();
		await expect.poll(() => app.last()?.status).toBe('ready');
		fake.draw();

		await app.last().done();
		expect([app.closed.mock.calls.length, app.last().status]).toEqual([0, 'ready']);
		expect(app.last().error).toContain('disk full');

		app.last().discard();
		await expect.poll(() => app.closed.mock.calls.length).toBe(1);
	});

	test('handleKeydown saves on Cmd/Ctrl-S', async () => {
		const fake = fakeEditor();
		const app = host();
		const saveDrawing = vi.fn<DrawingSaver>(async () => {});
		const { component } = await render(MarkdownEditor, {
			value: 'x',
			loadDrawingEditor: fake.load,
			saveDrawing,
			hostDrawing: app.hostDrawing
		});
		void component.insertDrawing();
		await expect.poll(() => app.last()?.status).toBe('ready');
		fake.draw();

		const event = new KeyboardEvent('keydown', { key: 's', metaKey: true, cancelable: true });
		app.last().handleKeydown(event);

		expect(event.defaultPrevented).toBe(true);
		await expect.poll(() => saveDrawing.mock.calls.length).toBe(1);
	});
});
