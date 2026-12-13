import { describe, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { userEvent } from 'vitest/browser';
import MarkdownEditor from './MarkdownEditor.svelte';
import { fileToDataUrl } from './index.js';

/** A 200×120 grey SVG, URL-encoded so it is a valid Markdown destination. */
const SVG =
	"data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20width='200'%20height='120'%3E%3Crect%20width='200'%20height='120'%20fill='%23ccc'/%3E%3C/svg%3E";

const UNDO = navigator.platform.startsWith('Mac') ? '{Meta>}z{/Meta}' : '{Control>}z{/Control}';

const content = (container: HTMLElement) => container.querySelector('.cm-content') as HTMLElement;
const image = (container: HTMLElement) =>
	container.querySelector<HTMLImageElement>('.cm-sd-image img');
const lineWithText = (container: HTMLElement, text: string) =>
	[...container.querySelectorAll<HTMLElement>('.cm-line')].find(
		(line) => line.textContent === text
	);

const loaded = (container: HTMLElement) =>
	expect.poll(() => (image(container)?.naturalHeight ?? 0) > 0).toBe(true);

/** Upload tests write relative srcs; don't let the test page request them. */
const loadNothing = () => null;

function pngFile(name: string): File {
	return new File([new Uint8Array([137, 80, 78, 71])], name, { type: 'image/png' });
}

function paste(target: HTMLElement, files: File[], data: Record<string, string> = {}) {
	const clipboardData = new DataTransfer();
	files.forEach((file) => clipboardData.items.add(file));
	Object.entries(data).forEach(([type, value]) => clipboardData.setData(type, value));
	target.dispatchEvent(
		new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true })
	);
}

describe('images', () => {
	test('are styled by the theme: rounded by --sd-image-radius, spaced, and kept in the line', async () => {
		const { container } = await render(MarkdownEditor, { value: `![cat](${SVG})` });
		(container.querySelector('.cm-editor') as HTMLElement).style.setProperty(
			'--sd-image-radius',
			'9px'
		);

		await loaded(container);
		const style = getComputedStyle(image(container) as HTMLImageElement);

		expect([
			style.borderTopLeftRadius,
			style.paddingTop,
			style.display,
			style.maxWidth,
			style.animationName
		]).toEqual(['9px', '4px', 'block', '100%', 'cm-sd-fade-in']);
	});

	test('render with their alt text, title and Obsidian-style width, hiding the source', async () => {
		const { container } = await render(MarkdownEditor, { value: `![cat|120](${SVG} "A cat")` });

		await loaded(container);
		const img = image(container) as HTMLImageElement;
		expect([img.alt, img.title, img.getAttribute('width')]).toEqual(['cat', 'A cat', '120']);
		expect(content(container).textContent).not.toContain('![');
	});

	test('load through the app resolver, which may be async', async () => {
		const resolveImageUrl = vi.fn(async (src: string) => (src === 'cat.png' ? SVG : null));

		const { container } = await render(MarkdownEditor, {
			value: '![c](cat.png)',
			resolveImageUrl
		});

		await expect.poll(() => image(container)?.src).toBe(SVG);
		expect(resolveImageUrl).toHaveBeenCalledWith('cat.png');
	});

	test.each([
		['an unsafe src', 'javascript:alert(1)'],
		['an image that fails to load', 'data:image/png;base64,AAAA']
	])('show the alt text instead of %s', async (_, src) => {
		const { container } = await render(MarkdownEditor, { value: `![missing](${src})` });

		await expect
			.poll(() => container.querySelector('.cm-sd-image-broken')?.textContent)
			.toBe('missing');
		expect(image(container)).toBeNull();
	});

	test('clicking an image reveals its source and keeps the same image element', async () => {
		const { container } = await render(MarkdownEditor, { value: `![cat](${SVG})` });
		await loaded(container);
		const img = image(container) as HTMLImageElement;

		await userEvent.click(img);

		await expect.poll(() => content(container).textContent).toContain('![cat]');
		expect(image(container)).toBe(img);
	});

	test('clicking the line below a loaded image puts the cursor on that line', async () => {
		// Arrange: a short document, where CodeMirror would not otherwise re-measure
		const onchange = vi.fn();
		const { container } = await render(MarkdownEditor, {
			value: `![a](${SVG})\nbelow`,
			onchange
		});
		await loaded(container);

		// Act
		await userEvent.click(lineWithText(container, 'below') as HTMLElement);
		await userEvent.keyboard('x');

		// Assert
		const [first, second] = (onchange.mock.lastCall?.[0] as string).split('\n');
		expect(first).toBe(`![a](${SVG})`);
		expect(second).toContain('x');
	});

	describe('paste and drop', () => {
		test('a pasted image shows a placeholder, then the Markdown for the uploaded src', async () => {
			// Arrange
			let finish: (src: string) => void = () => {};
			const uploadImage = vi.fn(() => new Promise<string>((resolve) => (finish = resolve)));
			const onchange = vi.fn();
			const { container } = await render(MarkdownEditor, {
				value: '',
				uploadImage,
				resolveImageUrl: loadNothing,
				onchange
			});
			content(container).focus();

			// Act
			paste(content(container), [pngFile('my cat.png')]);

			// Assert
			expect(onchange).toHaveBeenLastCalledWith('![Uploading my cat.png…]()');
			await expect.poll(() => uploadImage.mock.calls.length).toBe(1);
			finish('img/my cat.png');
			await expect.poll(() => onchange.mock.lastCall?.[0]).toBe('![my cat](<img/my cat.png>)');
			expect(uploadImage).toHaveBeenCalledWith(expect.objectContaining({ name: 'my cat.png' }));
		});

		test('text copied from a spreadsheet pastes as text, not as its picture', async () => {
			// Arrange
			const uploadImage = vi.fn(async () => 'a.png');
			const onchange = vi.fn();
			const { container } = await render(MarkdownEditor, { value: '', uploadImage, onchange });
			content(container).focus();

			// Act
			paste(content(container), [pngFile('cells.png')], {
				'text/plain': '1\t2',
				'text/html': '<table><tr><td>1</td><td>2</td></tr></table>'
			});

			// Assert
			expect(onchange).toHaveBeenLastCalledWith('1\t2');
			expect(uploadImage).not.toHaveBeenCalled();
		});

		test('an image copied from a web page is uploaded', async () => {
			const uploadImage = vi.fn(async () => 'a.png');
			const { container } = await render(MarkdownEditor, {
				value: '',
				uploadImage,
				resolveImageUrl: loadNothing
			});
			content(container).focus();

			paste(content(container), [pngFile('a.png')], { 'text/html': '<img src="https://x/a.png">' });

			await expect.poll(() => uploadImage.mock.calls.length).toBe(1);
		});

		test('one undo removes an uploaded image', async () => {
			// Arrange
			const onchange = vi.fn();
			const { container } = await render(MarkdownEditor, {
				value: 'x',
				uploadImage: async () => 'a.png',
				resolveImageUrl: loadNothing,
				onchange
			});
			content(container).focus();
			await userEvent.keyboard('{End}');
			paste(content(container), [pngFile('a.png')]);
			await expect.poll(() => onchange.mock.lastCall?.[0]).toBe('x![a](a.png)');

			// Act
			await userEvent.keyboard(UNDO);

			// Assert
			expect(onchange).toHaveBeenLastCalledWith('x');
		});

		test('a failed upload removes its placeholder', async () => {
			vi.spyOn(console, 'error').mockImplementation(() => {});
			const onchange = vi.fn();
			const { container } = await render(MarkdownEditor, {
				value: 'x',
				uploadImage: () => Promise.reject(new Error('offline')),
				onchange
			});
			content(container).focus();

			paste(content(container), [pngFile('a.png')]);

			await expect.poll(() => onchange.mock.lastCall?.[0]).toBe('x');
			vi.restoreAllMocks();
		});

		test('a dropped image is uploaded and inserted where it was dropped', async () => {
			// Arrange
			const onchange = vi.fn();
			const { container } = await render(MarkdownEditor, {
				value: 'first\nsecond',
				uploadImage: async () => 'b.png',
				resolveImageUrl: loadNothing,
				onchange
			});
			const target = lineWithText(container, 'second') as HTMLElement;
			const { right, top, height } = target.getBoundingClientRect();
			const dataTransfer = new DataTransfer();
			dataTransfer.items.add(pngFile('b.png'));

			// Act
			target.dispatchEvent(
				new DragEvent('drop', {
					dataTransfer,
					clientX: right - 1,
					clientY: top + height / 2,
					bubbles: true,
					cancelable: true
				})
			);

			// Assert
			await expect.poll(() => onchange.mock.lastCall?.[0]).toBe('first\nsecond![b](b.png)');
		});

		test('fileToDataUrl turns a file into a base64 data URL for embedding', async () => {
			expect(await fileToDataUrl(pngFile('a.png'))).toBe('data:image/png;base64,iVBORw==');
		});

		test.each([
			['no uploader is given', { value: 'x' }],
			['the editor is read-only', { value: 'x', readonly: true }]
		])('nothing happens when %s', async (_, props) => {
			const uploadImage = vi.fn(async () => 'a.png');
			const onchange = vi.fn();
			const isUploading = 'readonly' in props;
			const { container } = await render(MarkdownEditor, {
				...props,
				...(isUploading ? { uploadImage } : {}),
				onchange
			});

			paste(content(container), [pngFile('a.png')]);
			await new Promise((resolve) => setTimeout(resolve, 50));

			expect(onchange).not.toHaveBeenCalled();
			expect(uploadImage).not.toHaveBeenCalled();
		});
	});
});
