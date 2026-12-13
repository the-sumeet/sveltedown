import { describe, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { userEvent } from 'vitest/browser';
import 'katex/dist/katex.min.css';
import MarkdownEditor from './MarkdownEditor.svelte';

const loadKatex = () => import('katex');
const lines = (container: HTMLElement) => [...container.querySelectorAll<HTMLElement>('.cm-line')];
const lineWith = (container: HTMLElement, text: string) =>
	lines(container).find((line) => line.textContent?.includes(text));

describe('math', () => {
	test('renders inline math with KaTeX, and shows its source when clicked', async () => {
		const { container } = await render(MarkdownEditor, {
			value: 'top\n\nso $x^2$ here',
			loadKatex
		});

		await expect.poll(() => container.querySelector('.cm-sd-math .katex')).toBeTruthy();
		await userEvent.click(container.querySelector<HTMLElement>('.cm-sd-math')!);

		await expect.poll(() => lineWith(container, 'here')?.textContent).toBe('so $x^2$ here');
	});

	test('renders $$ blocks and ```math fences as display math', async () => {
		const { container } = await render(MarkdownEditor, {
			value: 'top\n\n$$\n\\frac{a}{b}\n$$\n\n```math\n\\sqrt{2}\n```',
			loadKatex
		});

		await expect
			.poll(() => container.querySelectorAll('.cm-sd-math-display .katex-display'))
			.toHaveLength(2);
		expect(container.querySelector('.cm-sd-code-header')).toBeNull();
	});

	test('shows an empty block as a placeholder, which opens its source when clicked', async () => {
		const { container } = await render(MarkdownEditor, { value: 'top\n\n$$\n\n$$', loadKatex });
		const empty = () => container.querySelector<HTMLElement>('.cm-sd-math-empty');
		await expect.poll(() => empty()?.textContent).toBe('Empty math block');

		await userEvent.click(empty()!);

		await expect.poll(() => lineWith(container, '$$')).toBeTruthy();
		expect(empty()).toBeNull();
	});

	test('shows a live preview below a block being edited', async () => {
		const { container } = await render(MarkdownEditor, { value: 'top\n\n$$\nx\n$$', loadKatex });
		await expect.poll(() => container.querySelector('.cm-sd-math-display')).toBeTruthy();

		await userEvent.click(lineWith(container, 'top')!);
		await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}{End}^2');

		await expect
			.poll(
				() =>
					container.querySelector('.cm-sd-math-display[data-mode="preview"] .katex')?.textContent
			)
			.toContain('x2');
		expect(lineWith(container, 'x^2')).toBeTruthy();
	});

	test('marks invalid TeX instead of rendering it', async () => {
		const { container } = await render(MarkdownEditor, {
			value: 'top\n\nbad $\\notacommand$ here',
			loadKatex
		});

		const invalid = await expect
			.poll(() => container.querySelector<HTMLElement>('.cm-sd-math-invalid'))
			.toBeTruthy();
		void invalid;
		const element = container.querySelector<HTMLElement>('.cm-sd-math-invalid')!;
		expect(element.textContent).toBe('$\\notacommand$');
		expect(element.title).toMatch(/Undefined control sequence/);
	});

	test('renders math in table cells', async () => {
		const { container } = await render(MarkdownEditor, {
			value: 'top\n\n| f |\n| - |\n| $e^x$ |',
			loadKatex
		});

		await expect.poll(() => container.querySelector('.cm-sd-table td .katex')).toBeTruthy();
	});

	test('stays as source without loadKatex, with nothing inside read as Markdown', async () => {
		const { container } = await render(MarkdownEditor, { value: 'top\n\nso $a_b_c$ here' });

		expect(container.querySelector('.katex')).toBeNull();
		expect(lineWith(container, 'here')?.textContent).toBe('so $a_b_c$ here');
		expect(container.querySelector('.cm-sd-math-source')?.textContent).toBe('a_b_c');
	});

	test('Enter after a new $$ closes the block', async () => {
		const onchange = vi.fn();
		const { container } = await render(MarkdownEditor, { value: '', onchange, loadKatex });
		(container.querySelector('.cm-content') as HTMLElement).focus();

		await userEvent.keyboard('$$');
		await userEvent.keyboard('{Enter}x');

		expect(onchange).toHaveBeenLastCalledWith('$$\nx\n$$');
	});

	test('opens a one-line $$ block for editing when clicked', async () => {
		const { container } = await render(MarkdownEditor, {
			value: 'top\n\n$$ e=mc^2 $$\n\nnext',
			loadKatex
		});
		await expect.poll(() => container.querySelector('.cm-sd-math-display .katex')).toBeTruthy();

		await userEvent.click(container.querySelector<HTMLElement>('.cm-sd-math-display .katex')!);

		await expect.poll(() => lineWith(container, 'e=mc^2')?.textContent).toBe('$$ e=mc^2 $$');
	});

	test('shows table math as plain source without loadKatex', async () => {
		const { container } = await render(MarkdownEditor, { value: 'top\n\n| f |\n| - |\n| $x$ |' });

		expect(container.querySelector('.cm-sd-table td')?.textContent).toBe('$x$');
		expect(container.querySelector('.cm-sd-math-invalid')).toBeNull();
	});

	test('does not break on inline math across a line break', async () => {
		const { container } = await render(MarkdownEditor, {
			value: 'top\n\nLet $a +\nb$ be',
			loadKatex
		});

		expect(lineWith(container, 'Let')?.textContent).toBe('Let $a +');
	});
});
