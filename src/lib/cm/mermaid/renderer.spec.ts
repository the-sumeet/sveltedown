import { afterEach, describe, expect, test, vi } from 'vitest';
import {
	createRenderer,
	MAX_CACHED_DIAGRAMS,
	type MermaidApi,
	type MermaidLoader
} from './renderer.js';

afterEach(() => vi.restoreAllMocks());

/** A fake Mermaid: `bad` sources fail to parse; renders resolve when `release` is called. */
function fakeMermaid(options: { isManual?: boolean } = {}) {
	const pending: (() => void)[] = [];
	let active = 0;
	let maxActive = 0;
	const api = {
		initialize: vi.fn(),
		parse: vi.fn(async (text: string) => {
			if (text.includes('bad')) throw new Error(`Parse error on ${text}`);
			return {};
		}),
		render: vi.fn(async (id: string, text: string) => {
			active++;
			maxActive = Math.max(maxActive, active);
			if (options.isManual) await new Promise<void>((resolve) => pending.push(resolve));
			active--;
			return { svg: `<svg id="${id}">${text}</svg>` };
		})
	} satisfies MermaidApi;
	return { api, release: () => pending.shift()?.(), maxActive: () => maxActive };
}

describe('createRenderer', () => {
	test('loads Mermaid once and initialises it with strict security', async () => {
		const { api } = fakeMermaid();
		const load = vi.fn(async () => ({ default: api }));
		const renderer = createRenderer(load);

		await Promise.all([renderer.render('graph A'), renderer.render('graph B')]);

		expect(load).toHaveBeenCalledTimes(1);
		expect(api.initialize).toHaveBeenCalledTimes(1);
		expect(api.initialize).toHaveBeenCalledWith(
			expect.objectContaining({ startOnLoad: false, securityLevel: 'strict' })
		);
	});

	test('renders a diagram to SVG and remembers it by source', async () => {
		const { api } = fakeMermaid();
		const renderer = createRenderer(async () => ({ default: api }));

		expect(renderer.settled('graph A')).toBeUndefined();
		const result = await renderer.render('graph A');
		await renderer.render('graph A');

		expect(result).toEqual({ svg: expect.stringContaining('graph A') });
		expect(renderer.settled('graph A')).toBe(result);
		expect(api.render).toHaveBeenCalledTimes(1);
	});

	test('turns a syntax error into a message instead of rendering', async () => {
		const { api } = fakeMermaid();
		const renderer = createRenderer(async () => ({ default: api }));

		expect(await renderer.render('bad graph')).toEqual({ error: 'Parse error on bad graph' });
		expect(api.render).not.toHaveBeenCalled();
	});

	test('renders one diagram at a time, since Mermaid is not re-entrant', async () => {
		const fake = fakeMermaid({ isManual: true });
		const renderer = createRenderer(async () => ({ default: fake.api }));

		const both = Promise.all([renderer.render('graph A'), renderer.render('graph B')]);
		await vi.waitFor(() => expect(fake.api.render).toHaveBeenCalledTimes(1));
		fake.release();
		await vi.waitFor(() => expect(fake.api.render).toHaveBeenCalledTimes(2));
		fake.release();
		await both;

		expect(fake.maxActive()).toBe(1);
	});

	test('gives each render a fresh element id', async () => {
		const { api } = fakeMermaid();
		const renderer = createRenderer(async () => ({ default: api }));

		await renderer.render('graph A');
		await renderer.render('graph B');

		const [[first], [second]] = api.render.mock.calls;
		expect(first).not.toBe(second);
	});

	test('reports a failure to load Mermaid on every waiting diagram, and logs it once', async () => {
		const log = vi.spyOn(console, 'error').mockImplementation(() => {});
		const renderer = createRenderer(() => Promise.reject(new Error('offline')));

		const diagrams = await Promise.all([renderer.render('graph A'), renderer.render('graph B')]);

		expect(diagrams).toEqual([
			{ error: 'Could not load Mermaid' },
			{ error: 'Could not load Mermaid' }
		]);
		expect(log).toHaveBeenCalledTimes(1);
	});

	test('tries loading Mermaid again after a failure, without remembering the failure', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const { api } = fakeMermaid();
		const load = vi
			.fn<MermaidLoader>()
			.mockRejectedValueOnce(new Error('offline'))
			.mockResolvedValue({ default: api });
		const renderer = createRenderer(load);
		await renderer.render('graph A');

		const retried = await renderer.render('graph A');

		expect(retried).toEqual({ svg: expect.stringContaining('graph A') });
		expect(load).toHaveBeenCalledTimes(2);
	});

	test.each([
		[
			'throws synchronously',
			() => {
				throw new Error('no loader');
			}
		],
		[
			'gives a module whose initialize throws',
			async () => ({
				default: {
					...fakeMermaid().api,
					initialize: () => {
						throw new Error('bad config');
					}
				}
			})
		]
	])(
		'reports a loader that %s as an error, and keeps rendering later diagrams',
		async (_, load) => {
			vi.spyOn(console, 'error').mockImplementation(() => {});
			const renderer = createRenderer(load as MermaidLoader);

			const first = await renderer.render('graph A');
			const second = await renderer.render('graph B');

			expect([first, second]).toEqual([
				{ error: 'Could not load Mermaid' },
				{ error: 'Could not load Mermaid' }
			]);
		}
	);

	test('keeps rendering after Mermaid itself fails unexpectedly', async () => {
		const { api } = fakeMermaid();
		api.parse.mockImplementationOnce(() => {
			throw 'not an error object';
		});
		const renderer = createRenderer(async () => ({ default: api }));

		expect(await renderer.render('graph A')).toEqual({ error: 'not an error object' });
		expect(await renderer.render('graph B')).toEqual({ svg: expect.stringContaining('graph B') });
	});

	test('forgets the oldest diagrams beyond its limit', async () => {
		const { api } = fakeMermaid();
		const renderer = createRenderer(async () => ({ default: api }));

		for (let i = 0; i <= MAX_CACHED_DIAGRAMS; i++) await renderer.render(`graph ${i}`);

		expect(renderer.settled('graph 0')).toBeUndefined();
		expect(renderer.settled(`graph ${MAX_CACHED_DIAGRAMS}`)).toBeDefined();
	});
});
