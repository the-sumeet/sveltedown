import { describe, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { userEvent } from 'vitest/browser';
import { flushSync } from 'svelte';
import MarkdownEditor from './MarkdownEditor.svelte';

const content = (container: HTMLElement) => container.querySelector('.cm-content') as HTMLElement;

describe('MarkdownEditor', () => {
	test('renders the initial value', async () => {
		const { container } = await render(MarkdownEditor, { value: 'Hello world' });

		expect(content(container).textContent).toBe('Hello world');
	});

	test('typing fires onchange with the new document', async () => {
		// Arrange
		const onchange = vi.fn();
		const { container } = await render(MarkdownEditor, { value: '', onchange });

		// Act
		content(container).focus();
		await userEvent.keyboard('abc');

		// Assert
		expect(onchange).toHaveBeenLastCalledWith('abc');
	});

	test('the cursor at the start of a line is not clipped by the scroller', async () => {
		// Arrange
		const { container } = await render(MarkdownEditor, { value: 'abc' });
		content(container).focus();

		// Act
		await userEvent.keyboard('{Home}');
		await new Promise((resolve) => requestAnimationFrame(resolve));

		// Assert
		const cursor = container.querySelector('.cm-cursor') as HTMLElement;
		const scroller = container.querySelector('.cm-scroller') as HTMLElement;
		expect(cursor.getBoundingClientRect().left).toBeGreaterThanOrEqual(
			scroller.getBoundingClientRect().left
		);
	});

	test('an external value change replaces the document', async () => {
		// Arrange
		const { container, rerender } = await render(MarkdownEditor, { value: 'one' });

		// Act
		await rerender({ value: 'two' });
		flushSync();

		// Assert
		expect(content(container).textContent).toBe('two');
	});

	test('an external value change does not fire onchange', async () => {
		const onchange = vi.fn();
		const { rerender } = await render(MarkdownEditor, { value: 'one', onchange });

		await rerender({ value: 'two' });
		flushSync();

		expect(onchange).not.toHaveBeenCalled();
	});

	test('readonly makes the content non-editable', async () => {
		const { container, rerender } = await render(MarkdownEditor, { value: 'x', readonly: true });
		expect(content(container).getAttribute('contenteditable')).toBe('false');

		await rerender({ readonly: false });
		flushSync();

		expect(content(container).getAttribute('contenteditable')).toBe('true');
	});

	test('live preview hides syntax marks until the cursor touches an element', async () => {
		// Arrange
		const { container } = await render(MarkdownEditor, { value: '# Title\n\n**bold**' });
		const lines = [...container.querySelectorAll<HTMLElement>('.cm-line')];
		const visible = () => lines.map((line) => line.innerText.trim()).join('|');
		expect(visible()).toBe('Title||bold');

		// Act
		await userEvent.click(lines[2]);
		await new Promise((resolve) => requestAnimationFrame(resolve));

		// Assert
		expect(visible()).toBe('Title||**bold**');

		// Act: move focus out of the editor
		(document.activeElement as HTMLElement).blur();

		// Assert: everything renders again
		await expect.poll(visible).toBe('Title||bold');
	});

	test('hidden marks leave no images in layout, so text after them wraps normally', async () => {
		// Images (CodeMirror's widget buffers) are line-break opportunities, even before a comma.
		const { container } = await render(MarkdownEditor, { value: '# Title\n\n**bold**, next' });

		const laidOut = [...container.querySelectorAll('.cm-line img')].filter(
			(img) => img.getClientRects().length > 0
		);

		expect(laidOut).toEqual([]);
	});

	test('headings render larger than body text', async () => {
		const { container } = await render(MarkdownEditor, { value: '# Title\n\nbody' });
		const [heading, , body] = container.querySelectorAll<HTMLElement>('.cm-line');

		const title = [...heading.querySelectorAll('span')].find((s) => s.textContent === 'Title');
		const fontSize = (el: Element) => parseFloat(getComputedStyle(el).fontSize);

		expect(fontSize(title as Element)).toBeGreaterThan(fontSize(body));
	});

	test('clicking revealed heading marks puts the cursor in the marks', async () => {
		// Arrange: reveal the heading's marks
		const onchange = vi.fn();
		const { container } = await render(MarkdownEditor, { value: '### Title\n\nbody', onchange });
		await userEvent.click(container.querySelectorAll('.cm-line')[2]);
		await userEvent.keyboard('{ArrowUp}{ArrowUp}');
		await expect.poll(() => container.querySelector('.cm-sd-revealed')).not.toBeNull();

		// Act: click the left edge of the marks, then add a level
		const marks = container.querySelector('.cm-sd-revealed') as HTMLElement;
		await userEvent.click(marks, { position: { x: 1, y: marks.offsetHeight / 2 } });
		await userEvent.keyboard('#');

		// Assert
		expect(onchange).toHaveBeenLastCalledWith('#### Title\n\nbody');
	});

	test('typing inside a revealed element keeps its mark elements, so the fade-in does not replay', async () => {
		// Arrange
		const { container } = await render(MarkdownEditor, { value: '**bold** end' });
		await userEvent.click(
			[...container.querySelectorAll('span')].find((s) => s.textContent === 'bold') as Element
		);
		const before = [...container.querySelectorAll('.cm-sd-revealed')];
		expect(before).toHaveLength(2);

		// Act
		await userEvent.keyboard('x');

		// Assert
		expect([...container.querySelectorAll('.cm-sd-revealed')]).toEqual(before);
		expect(before.every((el) => el.isConnected)).toBe(true);
	});

	test('the caret glides between positions', async () => {
		const { container } = await render(MarkdownEditor, { value: 'abc' });
		content(container).focus();
		await userEvent.keyboard('{End}');

		await expect.poll(() => container.querySelector('.cm-cursor')).not.toBeNull();

		const cursor = container.querySelector('.cm-cursor') as Element;
		expect(getComputedStyle(cursor).transitionProperty).toContain('left');
	});

	test('unmounting destroys the editor', async () => {
		const { container, unmount } = await render(MarkdownEditor, { value: 'x' });
		expect(container.querySelector('.cm-editor')).not.toBeNull();

		await unmount();

		expect(container.querySelector('.cm-editor')).toBeNull();
	});
});
