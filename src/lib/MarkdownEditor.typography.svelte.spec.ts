import { describe, expect, test } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { userEvent } from 'vitest/browser';
import MarkdownEditor from './MarkdownEditor.svelte';

const lineWith = (container: HTMLElement, text: string) =>
	[...container.querySelectorAll<HTMLElement>('.cm-line')].find(
		(line) => line.textContent === text
	)!;
/** The computed style of the element holding `text` (headings are sized by their highlight span). */
function textStyle(line: HTMLElement, text: string) {
	const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
	for (let node = walker.nextNode(); node; node = walker.nextNode()) {
		if (node.textContent?.includes(text)) return getComputedStyle(node.parentElement!);
	}
	throw new Error(`"${text}" not found`);
}

const DOC = 'top\n\n# Title\n\nbody text';

describe('typography variables', () => {
	test('style headings, text, caret and selection', async () => {
		const { container } = await render(MarkdownEditor, { value: DOC });
		const editor = container.querySelector<HTMLElement>('.sveltedown')!;
		Object.entries({
			'--sd-h1-size': '30px',
			'--sd-heading-color': 'rgb(1, 2, 3)',
			'--sd-heading-space': '12px',
			'--sd-text-color': 'rgb(4, 5, 6)',
			'--sd-caret-color': 'rgb(7, 8, 9)',
			'--sd-caret-width': '3px',
			'--sd-selection-bg': 'rgb(10, 11, 12)'
		}).forEach(([name, value]) => editor.style.setProperty(name, value));

		const title = lineWith(container, 'Title');
		expect(textStyle(title, 'Title').fontSize).toBe('30px');
		expect(textStyle(title, 'Title').color).toBe('rgb(1, 2, 3)');
		expect(getComputedStyle(title).paddingTop).toBe('12px');
		expect(textStyle(lineWith(container, 'body text'), 'body').color).toBe('rgb(4, 5, 6)');

		await userEvent.click(lineWith(container, 'body text'));
		const cursor = container.querySelector<HTMLElement>('.cm-cursor')!;
		expect(getComputedStyle(cursor).borderLeftColor).toBe('rgb(7, 8, 9)');
		expect(getComputedStyle(cursor).borderLeftWidth).toBe('3px');

		await userEvent.keyboard('{Shift>}{ArrowLeft}{ArrowLeft}{/Shift}');
		await expect
			.poll(() => {
				const selection = container.querySelector<HTMLElement>('.cm-selectionBackground');
				return selection && getComputedStyle(selection).backgroundColor;
			})
			.toBe('rgb(10, 11, 12)');
	});

	test('keep today’s look when unset', async () => {
		const { container } = await render(MarkdownEditor, { value: DOC });
		const title = lineWith(container, 'Title');
		const body = parseFloat(textStyle(lineWith(container, 'body text'), 'body').fontSize);

		expect(parseFloat(textStyle(title, 'Title').fontSize)).toBeCloseTo(body * 2, 0);
		expect(getComputedStyle(title).paddingTop).toBe('0px');
	});
});
