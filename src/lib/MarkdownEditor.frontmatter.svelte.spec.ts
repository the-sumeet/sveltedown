import { describe, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { userEvent } from 'vitest/browser';
import MarkdownEditor from './MarkdownEditor.svelte';

const DOC = '---\ntitle: My note #draft\ntags:\n  - ideas\n  - dotmd\n---\n# Body\n\ntext';
const panel = (container: HTMLElement) => container.querySelector<HTMLElement>('.cm-sd-properties');
const lines = (container: HTMLElement) => [...container.querySelectorAll<HTMLElement>('.cm-line')];

describe('front matter', () => {
	test('shows as a panel of properties, with list values as chips and no tag pills', async () => {
		const { container } = await render(MarkdownEditor, { value: DOC });
		const rows = [...panel(container)!.querySelectorAll('dl > div')].map((row) => [
			row.querySelector('dt')?.textContent,
			[...row.querySelectorAll('dd > span')].map((part) => part.textContent)
		]);

		expect(rows).toEqual([
			['title', ['My note #draft']],
			['tags', ['ideas', 'dotmd']]
		]);
		expect(container.querySelector('.cm-sd-tag')).toBeNull();
	});

	test('clicking a property shows the raw YAML with the cursor on its line', async () => {
		const onchange = vi.fn();
		const { container } = await render(MarkdownEditor, { value: DOC, onchange });

		await userEvent.click(panel(container)!.querySelector('dt')!);
		await userEvent.keyboard('!');

		expect(panel(container)).toBeNull();
		expect(onchange).toHaveBeenLastCalledWith(DOC.replace('#draft', '#draft!'));
	});

	test('arrowing up from the first line enters it', async () => {
		const { container } = await render(MarkdownEditor, { value: DOC });
		await userEvent.click(lines(container).find((line) => line.textContent === 'Body')!);

		await userEvent.keyboard('{ArrowUp}');

		await expect.poll(() => panel(container)).toBeNull();
		expect(lines(container).some((line) => line.textContent === '---')).toBe(true);
	});

	test('folds to one line from its header without changing the note', async () => {
		const onchange = vi.fn();
		const { container } = await render(MarkdownEditor, { value: DOC, onchange });
		const header = () =>
			panel(container)!.querySelector<HTMLButtonElement>('.cm-sd-properties-header')!;

		await userEvent.click(header());

		await expect.poll(() => header().getAttribute('aria-expanded')).toBe('false');
		expect(panel(container)!.querySelector('dl')).toBeNull();
		expect(header().textContent).toBe('Properties2');
		expect(onchange).not.toHaveBeenCalled();
	});
});
