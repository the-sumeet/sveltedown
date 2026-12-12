import { describe, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { userEvent } from 'vitest/browser';
import MarkdownEditor from './MarkdownEditor.svelte';

const content = (container: HTMLElement) => container.querySelector('.cm-content') as HTMLElement;
const lines = (container: HTMLElement) => [...container.querySelectorAll<HTMLElement>('.cm-line')];
const lineWith = (container: HTMLElement, text: string) =>
	lines(container).find((line) => line.textContent?.includes(text)) as HTMLElement;

/** The x position of the first character of `text` inside `element`, measured with a Range. */
function textX(element: HTMLElement, text: string): number {
	const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
	for (let node = walker.nextNode(); node; node = walker.nextNode()) {
		const index = node.textContent?.indexOf(text) ?? -1;
		if (index < 0) continue;
		const range = document.createRange();
		range.setStart(node, index);
		range.setEnd(node, index + 1);
		const rect = range.getClientRects()[0];
		if (rect) return rect.left;
	}
	throw new Error(`"${text}" not found`);
}

describe('quotes', () => {
	test('render with their `>` marks hidden and a bar per level', async () => {
		const { container } = await render(MarkdownEditor, { value: 'top\n\n> one\n> > two' });

		expect(lineWith(container, 'one').textContent).toBe('one');
		expect(lineWith(container, 'two').textContent).toBe('two');
		expect(textX(lineWith(container, 'two'), 'two')).toBeGreaterThan(
			textX(lineWith(container, 'one'), 'one')
		);
		expect(getComputedStyle(lineWith(container, 'two')).backgroundImage).toContain('gradient');
	});

	test.each([
		['a quote', 'top\n\n> quoted', 'quoted'],
		['a nested quote', 'top\n\n> > nested', 'nested']
	])('revealing the marks of %s does not move its text', async (_label, value, text) => {
		const { container } = await render(MarkdownEditor, { value });
		const before = textX(lineWith(container, text), text);

		await userEvent.click(lineWith(container, text));
		await userEvent.keyboard('{End}');

		await expect.poll(() => lineWith(container, text).textContent).toContain('>');
		expect(textX(lineWith(container, text), text)).toBeCloseTo(before, 0);
	});

	test('Enter continues a quote, and Enter on an empty quote line ends it', async () => {
		const onchange = vi.fn();
		const { container } = await render(MarkdownEditor, { value: '> a', onchange });
		content(container).focus();

		await userEvent.keyboard('{End}{Enter}b{Enter}{Enter}after');

		expect(onchange).toHaveBeenLastCalledWith('> a\n> b\n\nafter');
	});

	test('Backspace at the start of quoted text removes its `>`', async () => {
		const onchange = vi.fn();
		const { container } = await render(MarkdownEditor, { value: 'top\n\n> text', onchange });
		await userEvent.click(lineWith(container, 'text'));
		await userEvent.keyboard('{End}{ArrowLeft}{ArrowLeft}{ArrowLeft}{ArrowLeft}{Backspace}');

		expect(onchange).toHaveBeenLastCalledWith('top\n\ntext');
	});

	test('keep code blocks and headings inside them rendered', async () => {
		const { container } = await render(MarkdownEditor, {
			value: 'top\n\n> # Title\n>\n> ```js\n> const a = 1;\n> ```'
		});

		/** The size of the text itself (headings are sized by their highlight span). */
		const fontSize = (line: HTMLElement, text: string) => {
			const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
			for (let node = walker.nextNode(); node; node = walker.nextNode()) {
				if (node.textContent?.includes(text))
					return parseFloat(getComputedStyle(node.parentElement!).fontSize);
			}
			throw new Error(`"${text}" not found`);
		};

		expect(container.querySelector('.cm-sd-quote-line.cm-sd-code-line')).toBeTruthy();
		expect(lineWith(container, 'Title').textContent).toBe('Title');
		expect(fontSize(lineWith(container, 'Title'), 'Title')).toBeGreaterThan(
			fontSize(lineWith(container, 'top'), 'top')
		);
	});
});

describe('callouts', () => {
	test('render GitHub alerts with an icon and their type as the title', async () => {
		const { container } = await render(MarkdownEditor, {
			value: 'top\n\n> [!WARNING]\n> Careful.'
		});

		const title = container.querySelector('.cm-sd-callout-title') as HTMLElement;
		expect(title.classList).toContain('cm-sd-callout-warning');
		expect(title.querySelector('.cm-sd-callout-icon svg')).toBeTruthy();
		expect(title.textContent).toBe('Warning');
	});

	test.each([
		['the type as title', '> [!WARNING]\n> Careful.', 'Warning'],
		['a custom title', '> [!example] A custom title\n> Body.', 'A custom title']
	])('centre their icon on the title text, with %s', async (_label, quote, title) => {
		const { container } = await render(MarkdownEditor, { value: `top\n\n${quote}` });
		const line = container.querySelector('.cm-sd-callout-title') as HTMLElement;
		const icon = line.querySelector('.cm-sd-callout-icon svg')!.getBoundingClientRect();
		const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
		let text: DOMRect | undefined;
		for (let node = walker.nextNode(); node && !text; node = walker.nextNode()) {
			if (!node.textContent?.includes(title)) continue;
			const range = document.createRange();
			range.selectNodeContents(node);
			text = range.getBoundingClientRect();
		}

		expect(Math.abs(icon.top + icon.height / 2 - (text!.top + text!.height / 2))).toBeLessThan(1.5);
	});

	test('draw a rounded box with its bar flush at the left edge', async () => {
		const { container } = await render(MarkdownEditor, {
			value: 'top\n\n> [!warning] Working theory\n> Every problem can be solved.'
		});
		const title = container.querySelector<HTMLElement>('.cm-sd-callout-title')!;
		const last = container.querySelector<HTMLElement>('.cm-sd-callout-last')!;
		const style = (el: HTMLElement) => getComputedStyle(el);

		const corners = [
			style(title).borderTopLeftRadius,
			style(title).borderTopRightRadius,
			style(last).borderBottomLeftRadius,
			style(last).borderBottomRightRadius
		];
		expect(corners.every((radius) => parseFloat(radius) > 0)).toBe(true);
		expect(style(title).backgroundPosition).toBe('0px 0px');
		expect(parseFloat(style(title).borderTopWidth)).toBeGreaterThan(0);
		// The title is in the text colour; only the icon carries the callout's colour.
		const label = title.querySelector<HTMLElement>('.cm-sd-callout-title-text')!;
		const icon = title.querySelector<HTMLElement>('.cm-sd-callout-icon svg')!;
		expect(style(label).color).not.toBe(style(icon).color);
	});

	test('draw plain quote bars flush at the left edge', async () => {
		const { container } = await render(MarkdownEditor, { value: 'top\n\n> quoted' });

		expect(
			getComputedStyle(container.querySelector<HTMLElement>('.cm-sd-quote-line')!)
				.backgroundPosition
		).toBe('0px 0px');
	});

	test('show a custom title as editable text', async () => {
		const { container } = await render(MarkdownEditor, {
			value: 'top\n\n> [!tip] Remember this\n> Body.'
		});

		expect((container.querySelector('.cm-sd-callout-title') as HTMLElement).textContent).toBe(
			'Remember this'
		);
	});

	test('fold and unfold from the chevron without changing the note', async () => {
		const onchange = vi.fn();
		const value = 'top\n\n> [!faq]- Why?\n> Because.\n\nafter';
		const { container } = await render(MarkdownEditor, { value, onchange });
		const fold = () => container.querySelector<HTMLButtonElement>('.cm-sd-callout-fold')!;
		expect(lineWith(container, 'Because')).toBeUndefined();

		await userEvent.click(fold());
		await expect.poll(() => lineWith(container, 'Because')).toBeTruthy();
		expect(fold().getAttribute('aria-expanded')).toBe('true');
		await userEvent.click(fold());

		await expect.poll(() => lineWith(container, 'Because')).toBeUndefined();
		expect(onchange).not.toHaveBeenCalled();
	});

	test('open when the cursor arrows into the body, so nothing is typed out of sight', async () => {
		const value = 'top\n\n> [!faq]- Why?\n> Because.\n\nafter';
		const { container } = await render(MarkdownEditor, { value });
		await userEvent.click(lineWith(container, 'top'));

		await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}x');

		await expect.poll(() => lineWith(container, 'Because')).toBeTruthy();
		expect(lineWith(container, 'x')).toBeTruthy();
	});
});
