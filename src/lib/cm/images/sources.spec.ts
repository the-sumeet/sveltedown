import { afterEach, describe, expect, test, vi } from 'vitest';
import { createImageSources, MAX_CACHED_SOURCES } from './sources.js';

afterEach(() => vi.restoreAllMocks());

describe('createImageSources', () => {
	test('by default, passes safe sources through and blocks unsafe ones', async () => {
		const sources = createImageSources();

		expect(await sources.resolve('a.png')).toBe('a.png');
		expect(await sources.resolve('javascript:alert(1)')).toBeNull();
	});

	test('uses a custom resolver, sync or async, and trusts what it returns', async () => {
		const sources = createImageSources((src) =>
			src.endsWith('.png') ? `asset://notes/${src}` : Promise.resolve(`https://cdn/${src}`)
		);

		expect(await sources.resolve('a.png')).toBe('asset://notes/a.png');
		expect(await sources.resolve('b.jpg')).toBe('https://cdn/b.jpg');
	});

	test('resolves each src once and remembers the result', async () => {
		const resolver = vi.fn((src: string) => `/files/${src}`);
		const sources = createImageSources(resolver);

		expect(sources.settled('a.png')).toBeUndefined();
		await sources.resolve('a.png');
		await sources.resolve('a.png');

		expect(resolver).toHaveBeenCalledTimes(1);
		expect(sources.settled('a.png')).toBe('/files/a.png');
	});

	test('treats a resolver that throws or rejects as unavailable, and logs it', async () => {
		const log = vi.spyOn(console, 'error').mockImplementation(() => {});
		const sources = createImageSources((src) =>
			src === 'sync.png' ? fail() : Promise.reject(new Error('gone'))
		);

		expect(await sources.resolve('sync.png')).toBeNull();
		expect(await sources.resolve('async.png')).toBeNull();
		expect(log).toHaveBeenCalledTimes(2);
	});
});

test('tries a src again after its resolver failed', async () => {
	vi.spyOn(console, 'error').mockImplementation(() => {});
	const resolver = vi
		.fn<(src: string) => Promise<string>>()
		.mockRejectedValueOnce(new Error('timeout'))
		.mockResolvedValue('/files/a.png');
	const sources = createImageSources(resolver);

	expect(await sources.resolve('a.png')).toBeNull();
	expect(sources.settled('a.png')).toBeUndefined();
	expect(await sources.resolve('a.png')).toBe('/files/a.png');
});

test('forgets the oldest results beyond its limit', async () => {
	const sources = createImageSources((src) => src);

	for (let i = 0; i <= MAX_CACHED_SOURCES; i++) await sources.resolve(`${i}.png`);

	expect(sources.settled('0.png')).toBeUndefined();
	expect(sources.settled(`${MAX_CACHED_SOURCES}.png`)).toBe(`${MAX_CACHED_SOURCES}.png`);
});

test('an entry evicted while resolving is not remembered when it settles', async () => {
	let finishFirst: (url: string) => void = () => {};
	const sources = createImageSources((src) =>
		src === 'first.png' ? new Promise((resolve) => (finishFirst = resolve)) : src
	);
	const first = sources.resolve('first.png');
	await Promise.resolve();

	for (let i = 0; i < MAX_CACHED_SOURCES; i++) await sources.resolve(`${i}.png`);
	finishFirst('/first.png');
	await first;

	expect(sources.settled('first.png')).toBeUndefined();
});

function fail(): never {
	throw new Error('no such file');
}
