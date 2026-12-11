import { describe, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { userEvent } from 'vitest/browser';
import MarkdownEditor from './MarkdownEditor.svelte';

const content = (container: HTMLElement) => container.querySelector('.cm-content') as HTMLElement;
const lines = (container: HTMLElement) => [...container.querySelectorAll<HTMLElement>('.cm-line')];

/** The x position of the first character of `text` inside `element`, measured with a Range. */
function textX(element: HTMLElement, text: string, occurrence: 'first' | 'last' = 'first'): number {
	const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
	for (let node = walker.nextNode(); node; node = walker.nextNode()) {
		const index = node.textContent?.indexOf(text) ?? -1;
		if (index < 0) continue;
		const range = document.createRange();
		range.setStart(node, index);
		range.setEnd(node, index + 1);
		const rects = [...range.getClientRects()];
		const rect = occurrence === 'first' ? rects[0] : rects.at(-1);
		if (rect) return rect.left;
	}
	throw new Error(`"${text}" not found`);
}

describe('lists', () => {
	test('bullets render as glyphs by depth, with the markers hidden', async () => {
		const { container } = await render(MarkdownEditor, { value: '- a\n  - b\n    - c' });

		expect(lines(container).map((line) => line.textContent)).toEqual(['•a', '◦b', '▪c']);
	});

	test('nested items show an indentation guide per level', async () => {
		const { container } = await render(MarkdownEditor, { value: '- a\n  - b' });
		const [top, nested] = lines(container);

		expect(getComputedStyle(top).backgroundImage).toContain('gradient');
		expect(parseFloat(getComputedStyle(top).backgroundSize)).toBe(0);
		expect(parseFloat(getComputedStyle(nested).backgroundSize)).toBeGreaterThan(0);
	});

	test('a wrapped item lines up its later rows with its text, not its bullet', async () => {
		// Arrange: a narrow editor so the item wraps
		const words = Array.from({ length: 40 }, (_, i) => `w${i}`).join(' ');
		const { container } = await render(MarkdownEditor, { value: `- ${words}` });
		(container.querySelector('.cm-editor') as HTMLElement).style.width = '240px';
		await new Promise((resolve) => requestAnimationFrame(resolve));
		const [line] = lines(container);
		const text = [...line.childNodes].find((node) => node.textContent?.startsWith('w0')) as Node;
		const range = document.createRange();
		range.selectNodeContents(text);

		// Act: one rect per row the text wraps onto
		const rows = [...range.getClientRects()];

		// Assert
		expect(rows.length).toBeGreaterThan(1);
		rows.forEach((row) => expect(row.left).toBeCloseTo(rows[0].left, 0));
		expect(rows[0].left).toBeGreaterThan(textX(line, '•') + 4);
	});

	test('clicking a checkbox toggles the task without moving the cursor', async () => {
		// Arrange
		const onchange = vi.fn();
		const { container } = await render(MarkdownEditor, {
			value: 'top\n\n- [ ] task',
			onchange
		});
		const checkbox = container.querySelector('input[type="checkbox"]') as HTMLInputElement;

		// Act
		await userEvent.click(checkbox);

		// Assert
		expect(onchange).toHaveBeenLastCalledWith('top\n\n- [x] task');
		await expect
			.poll(() => (container.querySelector('input[type="checkbox"]') as HTMLInputElement).checked)
			.toBe(true);
		expect(container.querySelector('.cm-sd-task-done')?.textContent).toBe('task');
	});

	test('Tab and Shift-Tab move an item with its children', async () => {
		// Arrange
		const onchange = vi.fn();
		const { container } = await render(MarkdownEditor, {
			value: '- a\n- b\n  - c',
			onchange
		});
		await userEvent.click(lines(container)[1]);
		await userEvent.keyboard('{End}');

		// Act + Assert
		await userEvent.keyboard('{Tab}');
		expect(onchange).toHaveBeenLastCalledWith('- a\n  - b\n    - c');
		await userEvent.keyboard('{Shift>}{Tab}{/Shift}');
		expect(onchange).toHaveBeenLastCalledWith('- a\n- b\n  - c');
	});

	test('Enter continues a list, and Enter on an empty item ends it', async () => {
		const onchange = vi.fn();
		const { container } = await render(MarkdownEditor, { value: '- a', onchange });
		content(container).focus();

		await userEvent.keyboard('{End}{Enter}b{Enter}{Enter}after');

		expect(onchange).toHaveBeenLastCalledWith('- a\n- b\n\nafter');
	});

	test('revealing a bullet does not move the item text', async () => {
		const { container } = await render(MarkdownEditor, { value: 'top\n\n- item' });
		const before = textX(lines(container)[2], 'item');

		await userEvent.click(lines(container)[2]);
		await userEvent.keyboard('{Home}');

		await expect.poll(() => lines(container)[2].textContent).toBe('- item');
		expect(textX(lines(container)[2], 'item')).toBeCloseTo(before, 0);
	});
});
