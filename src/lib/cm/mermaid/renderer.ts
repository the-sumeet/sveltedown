/**
 * The part of Mermaid the editor uses. Structural, so the library has no type (or runtime)
 * dependency on Mermaid: apps that don't render diagrams don't need it installed.
 */
export interface MermaidApi {
	initialize(config: { startOnLoad: false; securityLevel: 'strict'; theme: 'default' }): void;
	parse(text: string): Promise<unknown>;
	render(id: string, text: string): Promise<{ svg: string }>;
}

/** Loads Mermaid, e.g. `() => import('mermaid')`. Called once, when the first diagram shows. */
export type MermaidLoader = () => Promise<{ default: MermaidApi }>;

export type Diagram = { svg: string } | { error: string };

export interface MermaidRenderer {
	/** The diagram for `source`, rendered once and then remembered. */
	render(source: string): Promise<Diagram>;
	/** The remembered diagram, or undefined if `source` hasn't been rendered yet. */
	settled(source: string): Diagram | undefined;
}

/** How many rendered diagrams are remembered; the oldest are forgotten first. */
export const MAX_CACHED_DIAGRAMS = 200;

const LOAD_ERROR: Diagram = { error: 'Could not load Mermaid' };

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

let lastId = 0;

/** Mermaid leaves its scratch element behind when a render fails. */
function removeLeftovers(id: string) {
	if (typeof document === 'undefined') return;
	document.getElementById(id)?.remove();
	document.getElementById(`d${id}`)?.remove();
}

/**
 * Renders Mermaid diagrams one at a time (Mermaid isn't re-entrant), caching each result by
 * source so re-rendering, revealing or scrolling to a diagram never renders it again.
 */
export function createRenderer(load: MermaidLoader): MermaidRenderer {
	let mermaid: Promise<MermaidApi | null> | null = null;
	/** Whether the last load failed: the next diagram asked for tries again. */
	let hasLoadFailed = false;
	let queue: Promise<unknown> = Promise.resolve();
	const pending = new Map<string, Promise<Diagram>>();
	const settled = new Map<string, Diagram>();

	// Never rejects (nor does `draw`), so one failure can't stall the render queue.
	const loadOnce = () =>
		(mermaid ??= (async () => {
			try {
				const { default: api } = await load();
				// Set explicitly so an upgrade can't loosen it; a diagram's %%{init}%% can't either.
				api.initialize({ startOnLoad: false, securityLevel: 'strict', theme: 'default' });
				return api;
			} catch (error) {
				console.error('sveltedown: could not load Mermaid', error);
				hasLoadFailed = true;
				return null;
			}
		})());

	const draw = async (source: string): Promise<Diagram> => {
		const api = await loadOnce();
		if (!api) return LOAD_ERROR;
		const id = `sd-mermaid-${++lastId}`;
		try {
			await api.parse(source);
			return { svg: (await api.render(id, source)).svg };
		} catch (error) {
			removeLeftovers(id);
			return { error: message(error) };
		}
	};

	const forgetOldest = () => {
		const [oldest] = pending.keys();
		pending.delete(oldest);
		settled.delete(oldest);
	};

	return {
		render(source) {
			if (hasLoadFailed) {
				hasLoadFailed = false;
				mermaid = null;
			}
			const cached = pending.get(source);
			if (cached) return cached;
			const result = queue.then(() => draw(source));
			queue = result;
			pending.set(source, result);
			if (pending.size > MAX_CACHED_DIAGRAMS) forgetOldest();
			void result.then((diagram) => {
				if (pending.get(source) !== result) return;
				// A failed load isn't the diagram's fault: render it again next time.
				if (diagram === LOAD_ERROR) pending.delete(source);
				else settled.set(source, diagram);
			});
			return result;
		},
		settled: (source) => settled.get(source)
	};
}
