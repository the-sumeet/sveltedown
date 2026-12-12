import { afterEach, describe, expect, test, vi } from 'vitest';
import { createMathRenderer, MAX_CACHED_FORMULAS, type KatexApi } from './renderer.js';

afterEach(() => vi.restoreAllMocks());

function fakeKatex() {
	const api = {
		renderToString: vi.fn((tex: string, options?: { displayMode?: boolean }) => {
			if (tex.includes('\\bad')) throw new Error(`Undefined control sequence: \\bad`);
			return `<span class="katex${options?.displayMode ? '-display' : ''}">${tex}</span>`;
		})
	} satisfies KatexApi;
	return { api, load: vi.fn(async () => ({ default: api })) };
}

describe('createMathRenderer', () => {
	test('is pending until KaTeX loads, then renders synchronously', async () => {
		const { load } = fakeKatex();
		const renderer = createMathRenderer(load);

		expect(renderer.render('x', false)).toBeNull();
		expect(await renderer.load()).toBe(true);

		expect(renderer.render('x', false)).toEqual({ html: '<span class="katex">x</span>' });
		expect(renderer.render('x', true)).toEqual({ html: '<span class="katex-display">x</span>' });
		expect(load).toHaveBeenCalledTimes(1);
	});

	test('renders safely: no trusted commands, errors thrown to be shown', async () => {
		const { api, load } = fakeKatex();
		const renderer = createMathRenderer(load);
		await renderer.load();

		renderer.render('x', true);

		expect(api.renderToString).toHaveBeenCalledWith(
			'x',
			expect.objectContaining({ displayMode: true, throwOnError: true, trust: false })
		);
	});

	test('turns a KaTeX error into a message', async () => {
		const { load } = fakeKatex();
		const renderer = createMathRenderer(load);
		await renderer.load();

		expect(renderer.render('\\bad', false)).toEqual({ error: 'Undefined control sequence: \\bad' });
	});

	test('remembers each formula, forgetting the oldest beyond its limit', async () => {
		const { api, load } = fakeKatex();
		const renderer = createMathRenderer(load);
		await renderer.load();

		renderer.render('x', false);
		renderer.render('x', false);
		expect(api.renderToString).toHaveBeenCalledTimes(1);

		for (let i = 0; i < MAX_CACHED_FORMULAS; i++) renderer.render(`y${i}`, false);
		renderer.render('x', false);
		expect(api.renderToString).toHaveBeenCalledTimes(MAX_CACHED_FORMULAS + 2);
	});

	test('tries loading again after a failure', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const { api } = fakeKatex();
		const load = vi
			.fn()
			.mockRejectedValueOnce(new Error('offline'))
			.mockResolvedValue({ default: api });
		const renderer = createMathRenderer(load);

		expect(await renderer.load()).toBe(false);
		expect(await renderer.load()).toBe(true);
		expect(renderer.render('x', false)).toEqual({ html: '<span class="katex">x</span>' });
	});
});
