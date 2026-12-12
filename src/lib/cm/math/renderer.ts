/** The part of KaTeX the editor uses. */
export interface KatexApi {
	renderToString(tex: string, options?: Record<string, unknown>): string;
}

/** Loads KaTeX, e.g. `() => import('katex')`. */
export type KatexLoader = () => Promise<{ default: KatexApi }>;

export type MathResult = { html: string } | { error: string };

export interface MathRenderer {
	/** The formula as KaTeX HTML, or its error; null until KaTeX has loaded (which this starts). */
	render(tex: string, display: boolean): MathResult | null;
	/** Loads KaTeX if needed; false if it couldn't be (the next call tries again). */
	load(): Promise<boolean>;
}

export const MAX_CACHED_FORMULAS = 500;

/**
 * KaTeX output is plain HTML and CSS. `trust: false` refuses `\href`, `\url`, `\includegraphics`
 * and the like, so what it returns is safe to insert.
 */
const OPTIONS = { throwOnError: true, trust: false, strict: 'ignore', output: 'htmlAndMathml' };

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Renders TeX with KaTeX (loaded on first use), caching each formula. */
export function createMathRenderer(load: KatexLoader): MathRenderer {
	let katex: KatexApi | null = null;
	let loading: Promise<boolean> | null = null;
	const cache = new Map<string, MathResult>();

	const loadOnce = () =>
		(loading ??= load().then(
			({ default: api }) => {
				katex = api;
				return true;
			},
			(error: unknown) => {
				console.error('sveltedown: could not load KaTeX', error);
				loading = null; // Try again next time.
				return false;
			}
		));

	return {
		render(tex, display) {
			if (!katex) {
				void loadOnce();
				return null;
			}
			const key = `${display ? 'D' : 'I'}${tex}`;
			const cached = cache.get(key);
			if (cached) return cached;
			let result: MathResult;
			try {
				result = { html: katex.renderToString(tex, { ...OPTIONS, displayMode: display }) };
			} catch (error) {
				result = { error: message(error) };
			}
			cache.set(key, result);
			if (cache.size > MAX_CACHED_FORMULAS) cache.delete(cache.keys().next().value!);
			return result;
		},
		load: loadOnce
	};
}
