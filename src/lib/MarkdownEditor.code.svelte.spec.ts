import { afterEach, describe, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { userEvent } from 'vitest/browser';
import MarkdownEditor from './MarkdownEditor.svelte';

afterEach(() => vi.restoreAllMocks());

const DOC = 'Intro\n\n```js\nconst greeting = "hi";\n```\n\nEnd';
const KEYWORD_COLOR = 'rgb(207, 34, 46)'; // --sd-code-keyword's default, #cf222e

const content = (container: HTMLElement) => container.querySelector('.cm-content') as HTMLElement;
const lineWithText = (container: HTMLElement, text: string) =>
	[...container.querySelectorAll<HTMLElement>('.cm-line')].find((line) =>
		line.textContent?.startsWith(text)
	);
const tokenWithText = (container: HTMLElement, text: string) =>
	[...container.querySelectorAll<HTMLElement>('.cm-line span')].find(
		(span) => span.textContent === text
	);

describe('code blocks', () => {
	test('highlight their language once it loads', async () => {
		const { container } = await render(MarkdownEditor, { value: DOC });

		await expect
			.poll(() => {
				const keyword = tokenWithText(container, 'const');
				return keyword && getComputedStyle(keyword).color;
			})
			.toBe(KEYWORD_COLOR);
		const string = tokenWithText(container, '"hi"')!;
		expect(getComputedStyle(string).color).not.toBe(KEYWORD_COLOR);
	});

	test('hide their fences behind a header naming the language', async () => {
		const { container } = await render(MarkdownEditor, { value: DOC });

		expect(content(container).textContent).not.toContain('```');
		expect(container.querySelector('.cm-sd-code-language')?.textContent).toBe('js');
		expect(container.querySelectorAll('.cm-sd-code-line')).toHaveLength(3);
	});

	test('reveal their fences when entered, without moving the code or what follows', async () => {
		const { container } = await render(MarkdownEditor, { value: DOC });
		// Rounded: a revealed fence's text and an empty row can differ by a sub-pixel.
		const topOf = (text: string) =>
			Math.round(lineWithText(container, text)!.getBoundingClientRect().top);
		const [codeTop, endTop] = [topOf('const'), topOf('End')];

		await userEvent.click(lineWithText(container, 'const')!);

		await expect.poll(() => lineWithText(container, '```js')).toBeDefined();
		expect([topOf('const'), topOf('End')]).toEqual([codeTop, endTop]);
	});

	test('copy their code from the header without moving the cursor', async () => {
		const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
		const { container } = await render(MarkdownEditor, { value: DOC });
		await userEvent.click(lineWithText(container, 'Intro')!);
		const copy = container.querySelector<HTMLButtonElement>('.cm-sd-code-copy')!;

		await userEvent.hover(copy);
		await userEvent.click(copy);

		expect(writeText).toHaveBeenCalledWith('const greeting = "hi";');
		await expect.poll(() => copy.textContent).toBe('Copied');
		await userEvent.keyboard('!');
		expect(lineWithText(container, 'Intro!')).toBeDefined();
	});

	test('put the cursor on the language when its label is clicked', async () => {
		const onchange = vi.fn();
		const { container } = await render(MarkdownEditor, { value: DOC, onchange });

		await userEvent.click(container.querySelector('.cm-sd-code-language')!);
		await userEvent.keyboard('x');

		expect(onchange).toHaveBeenLastCalledWith(DOC.replace('```js', '```jsx'));
	});

	test('close a new fence on Enter, leaving the cursor inside', async () => {
		const onchange = vi.fn();
		const { container } = await render(MarkdownEditor, { value: '', onchange });

		await userEvent.click(content(container));
		await userEvent.keyboard('```py{Enter}print(1)');

		expect(onchange).toHaveBeenLastCalledWith('```py\nprint(1)\n```');
	});
});

describe('inline code', () => {
	test('hides its backticks until the cursor touches it', async () => {
		const { container } = await render(MarkdownEditor, { value: 'Run `npm test` now' });

		expect(content(container).textContent).toBe('Run npm test now');
		expect(container.querySelector('.cm-sd-inline-code')?.textContent).toBe('npm test');

		await userEvent.click(container.querySelector('.cm-sd-inline-code')!);

		await expect.poll(() => content(container).textContent).toBe('Run `npm test` now');
	});
});
