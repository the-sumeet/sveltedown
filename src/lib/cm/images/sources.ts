import { safeImageSrc } from './syntax.js';

/** Maps a Markdown image src to a URL an `<img>` can load; null means don't load it. */
export type ImageResolver = (src: string) => string | null | Promise<string | null>;

export interface ImageSources {
	/** The loadable URL for `src`, resolved once and then remembered. */
	resolve(src: string): Promise<string | null>;
	/** The remembered result, or undefined if `src` hasn't finished resolving. */
	settled(src: string): string | null | undefined;
}

/** How many resolved sources are remembered; the oldest are forgotten first. */
export const MAX_CACHED_SOURCES = 200;

/**
 * Resolves image sources through the app's resolver, caching each result so re-rendering
 * or revealing an image never resolves it again. Without a resolver only safe sources load;
 * a custom resolver is trusted, so it can return app schemes such as `asset://`.
 */
export function createImageSources(resolver: ImageResolver = safeImageSrc): ImageSources {
	const pending = new Map<string, Promise<string | null>>();
	const settled = new Map<string, string | null>();

	const forgetOldest = () => {
		const [oldest] = pending.keys();
		pending.delete(oldest);
		settled.delete(oldest);
	};

	/**
	 * Resolves `src`; a failure is not remembered, so the next render tries again. Results
	 * are only recorded while this run is still the cached one (it may have been evicted).
	 */
	const run = async (src: string, isCurrent: () => boolean): Promise<string | null> => {
		try {
			// Always asynchronous, so even a resolver that throws right away settles later.
			const url = await Promise.resolve().then(() => resolver(src));
			if (isCurrent()) settled.set(src, url);
			return url;
		} catch (error) {
			console.error(`sveltedown: could not resolve image "${src}"`, error);
			if (isCurrent()) pending.delete(src);
			return null;
		}
	};

	return {
		resolve(src) {
			const cached = pending.get(src);
			if (cached) return cached;
			const result: Promise<string | null> = run(src, () => pending.get(src) === result);
			pending.set(src, result);
			if (pending.size > MAX_CACHED_SOURCES) forgetOldest();
			return result;
		},
		settled: (src) => settled.get(src)
	};
}
