import { describe, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { userEvent } from 'vitest/browser';
import MarkdownEditor from './MarkdownEditor.svelte';

const lines = (container: HTMLElement) => [...container.querySelectorAll<HTMLElement>('.cm-line')];
const lineWith = (container: HTMLElement, text: string) =>
	lines(container).find((line) => line.textContent?.includes(text));

describe('horizontal rules', () => {
	test('draw a line across the text column, revealed as text under the cursor', async () => {
		const { container } = await render(MarkdownEditor, { value: 'above\n\n---\n\nbelow' });
		const rule = container.querySelector<HTMLElement>('.cm-sd-rule')!;
		const line = rule.closest<HTMLElement>('.cm-line')!;

		expect(rule.getBoundingClientRect().width).toBeGreaterThan(
			line.getBoundingClientRect().width * 0.8
		);
		await userEvent.click(line);
		await expect.poll(() => lineWith(container, '---')).toBeTruthy();
	});
});

describe('escapes and entities', () => {
	test('show escaped characters and entities as text', async () => {
		const { container } = await render(MarkdownEditor, {
			value: 'top\n\n\\*plain\\* Tom &amp; Jerry &copy;'
		});

		expect(lineWith(container, 'plain')?.textContent).toBe('*plain* Tom & Jerry ©');
	});
});

describe('formatting shortcuts', () => {
	test.each([
		['{ControlOrMeta>}b{/ControlOrMeta}', '**word**'],
		['{ControlOrMeta>}i{/ControlOrMeta}', '*word*'],
		['{ControlOrMeta>}{Shift>}x{/Shift}{/ControlOrMeta}', '~~word~~'],
		['{ControlOrMeta>}e{/ControlOrMeta}', '`word`'],
		['{ControlOrMeta>}k{/ControlOrMeta}', '[word]()']
	])('%s formats the selection', async (keys, expected) => {
		const onchange = vi.fn();
		const { container } = await render(MarkdownEditor, { value: 'word', onchange });
		await userEvent.click(lines(container)[0]);
		await userEvent.keyboard('{ControlOrMeta>}a{/ControlOrMeta}');

		await userEvent.keyboard(keys);

		expect(onchange).toHaveBeenLastCalledWith(expected);
	});
});
