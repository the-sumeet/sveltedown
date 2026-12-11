import { afterEach, describe, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { userEvent } from 'vitest/browser';
import MarkdownEditor from './MarkdownEditor.svelte';

const IS_MAC = navigator.platform.startsWith('Mac');

const content = (container: HTMLElement) => container.querySelector('.cm-content') as HTMLElement;
const linkText = (container: HTMLElement, text: string) =>
	[...container.querySelectorAll<HTMLElement>('.cm-sd-link')].find(
		(el) => el.textContent === text
	) as HTMLElement;

/** A ⌘-click on macOS, a Ctrl-click elsewhere. */
function openClick(target: Element) {
	target.dispatchEvent(
		new MouseEvent('mousedown', {
			bubbles: true,
			cancelable: true,
			button: 0,
			metaKey: IS_MAC,
			ctrlKey: !IS_MAC
		})
	);
}

afterEach(() => vi.restoreAllMocks());

describe('links', () => {
	test('show only their text, with a tooltip naming the target', async () => {
		const { container } = await render(MarkdownEditor, { value: 'go [docs](https://d.dev) now' });

		expect(content(container).textContent).toBe('go docs now');
		expect(linkText(container, 'docs').title).toMatch(/^https:\/\/d\.dev · /);
	});

	test('open through openLink on a ⌘/Ctrl-click, leaving the syntax hidden', async () => {
		const openLink = vi.fn();
		const { container } = await render(MarkdownEditor, {
			value: 'go [docs](https://d.dev) now',
			openLink
		});

		openClick(linkText(container, 'docs'));

		expect(openLink).toHaveBeenCalledWith('https://d.dev', 'url');
		expect(content(container).textContent).toBe('go docs now');
	});

	test('a plain click edits the link instead of opening it', async () => {
		const openLink = vi.fn();
		const { container } = await render(MarkdownEditor, {
			value: 'go [docs](https://d.dev) now',
			openLink
		});

		await userEvent.click(linkText(container, 'docs'));

		await expect.poll(() => content(container).textContent).toBe('go [docs](https://d.dev) now');
		expect(openLink).not.toHaveBeenCalled();
	});

	test('wiki links open as wiki targets', async () => {
		const openLink = vi.fn();
		const { container } = await render(MarkdownEditor, { value: 'see [[My Note|this]]', openLink });

		openClick(linkText(container, 'this'));

		expect(openLink).toHaveBeenCalledWith('My Note', 'wiki');
	});

	test('without openLink, safe URLs open in a new tab and unsafe ones do not open', async () => {
		const open = vi.spyOn(window, 'open').mockReturnValue(null);
		const { container } = await render(MarkdownEditor, {
			value: '[safe](https://d.dev) [unsafe](javascript:alert(1))'
		});

		openClick(linkText(container, 'safe'));
		openClick(linkText(container, 'unsafe'));

		expect(open).toHaveBeenCalledTimes(1);
		expect(open).toHaveBeenCalledWith('https://d.dev', '_blank', 'noopener,noreferrer');
	});

	test('links in rendered table cells open on a ⌘/Ctrl-click', async () => {
		const openLink = vi.fn();
		const { container } = await render(MarkdownEditor, {
			value: '| h |\n| - |\n| [a](https://t.dev) [[note]] |',
			openLink
		});
		const [url, wiki] = container.querySelectorAll('td a');

		openClick(url);
		openClick(wiki);

		expect(openLink.mock.calls).toEqual([
			['https://t.dev', 'url'],
			['note', 'wiki']
		]);
		expect(container.querySelector('table')).not.toBeNull();
	});

	test.each([
		['an image', 'see ![multi\nline](a.png) x'],
		['a link title', '[a](https://x.com\n"Title") b'],
		['a reference label', '[t][long\nref]\n\n[long ref]: https://r.com']
	])('render when %s spans a line break', async (_, value) => {
		const { container } = await render(MarkdownEditor, { value, resolveImageUrl: () => null });

		expect(content(container).textContent).not.toBe('');
	});

	test('a ⌘/Ctrl-click on a linked image opens the link', async () => {
		const openLink = vi.fn();
		const { container } = await render(MarkdownEditor, {
			value: '[![CI](badge.svg)](https://ci.dev)',
			resolveImageUrl: () => null,
			openLink
		});

		openClick(container.querySelector('.cm-sd-image') as HTMLElement);

		expect(openLink).toHaveBeenCalledWith('https://ci.dev', 'url');
	});

	test('pasting a URL over selected text links it', async () => {
		// Arrange
		const onchange = vi.fn();
		const { container } = await render(MarkdownEditor, { value: 'read the docs', onchange });
		content(container).focus();
		await userEvent.keyboard('{End}{Shift>}{ArrowLeft}{ArrowLeft}{ArrowLeft}{ArrowLeft}{/Shift}');
		const clipboardData = new DataTransfer();
		clipboardData.setData('text/plain', 'https://d.dev');

		// Act
		content(container).dispatchEvent(
			new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true })
		);

		// Assert
		expect(onchange).toHaveBeenLastCalledWith('read the [docs](https://d.dev)');
	});

	test('links show a pointer while ⌘/Ctrl is held', async () => {
		const { container } = await render(MarkdownEditor, { value: '[docs](https://d.dev)' });
		const link = linkText(container, 'docs');
		const move = (isHeld: boolean) =>
			link.dispatchEvent(
				new MouseEvent('mousemove', {
					bubbles: true,
					metaKey: isHeld && IS_MAC,
					ctrlKey: isHeld && !IS_MAC
				})
			);

		move(true);
		const heldCursor = getComputedStyle(link).cursor;
		move(false);

		expect(heldCursor).toBe('pointer');
		expect(getComputedStyle(link).cursor).not.toBe('pointer');
	});
});
